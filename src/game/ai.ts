import {
  CRYSTAL_NEXT,
  CRYSTALS,
  type Crystal,
  type CrystalPool,
  type GameAction,
  type GameState,
  type GolemCard,
  type MerchantCard,
  type PlayerState,
} from './types';
import { addPools, canAfford, emptyPool, poolValue, subPools, totalCrystals } from './cards';
import {
  CARAVAN_LIMIT,
  COPPER_VP,
  SILVER_VP,
  getMaxTradeRepeats,
  getSlotBonusCoin,
} from './engine';

/** Distance metric: how close a caravan is to affording a target golem cost */
function distanceToGolem(caravan: CrystalPool, golem: GolemCard): number {
  let missingVal = 0;
  let missingCount = 0;
  for (const c of CRYSTALS) {
    const diff = Math.max(0, golem.cost[c] - caravan[c]);
    missingCount += diff;
    missingVal += diff * (c === 'yellow' ? 1 : c === 'green' ? 2 : c === 'blue' ? 3 : 4);
  }
  return missingVal + missingCount * 0.35;
}

function bestGolemProgressScore(
  caravan: CrystalPool,
  state: GameState,
): number {
  let best = -Infinity;
  state.golemDisplay.forEach((g, idx) => {
    const coin = getSlotBonusCoin(state, idx);
    const coinBonus = coin === 'copper' ? COPPER_VP : coin === 'silver' ? SILVER_VP : 0;
    const targetVal = g.points + coinBonus;
    const dist = distanceToGolem(caravan, g);
    const s = targetVal * 0.85 - dist * 1.45 + (dist === 0 ? 12 : 0);
    if (s > best) best = s;
  });
  return best === -Infinity ? 0 : best;
}

/** Pick cheapest crystal(s) to pay when skipping market cards */
export function pickCheapestPayments(
  caravan: CrystalPool,
  count: number,
  avoidCost?: CrystalPool,
): Crystal[] | null {
  if (totalCrystals(caravan) < count) return null;
  const working = { ...caravan };
  const result: Crystal[] = [];

  for (let i = 0; i < count; i++) {
    // Prefer surplus lowest-tier crystals first
    let chosen: Crystal | null = null;
    if (avoidCost) {
      for (const c of CRYSTALS) {
        if (working[c] > avoidCost[c]) {
          chosen = c;
          break;
        }
      }
    }
    if (!chosen) {
      for (const c of CRYSTALS) {
        if (working[c] > 0) {
          chosen = c;
          break;
        }
      }
    }
    if (!chosen) return null;
    working[chosen] -= 1;
    result.push(chosen);
  }
  return result;
}

/** Pick excess crystals to discard when over CARAVAN_LIMIT */
export function pickExcessDiscard(caravan: CrystalPool): CrystalPool {
  const drop = emptyPool();
  const working = { ...caravan };
  let excess = totalCrystals(working) - CARAVAN_LIMIT;
  while (excess > 0) {
    // Yellow gives 0 VP at game end, always drop yellow first!
    for (const c of CRYSTALS) {
      if (working[c] > 0) {
        working[c] -= 1;
        drop[c] += 1;
        excess -= 1;
        break;
      }
    }
  }
  return drop;
}

/** Greedily choose best upgrade steps for a given caravan & displayed golems */
function chooseBestUpgradeSteps(
  caravan: CrystalPool,
  maxSteps: number,
  state: GameState,
): Crystal[] {
  const steps: Crystal[] = [];
  const working = { ...caravan };

  for (let i = 0; i < maxSteps; i++) {
    let bestCrystal: Crystal | null = null;
    let bestGain = -Infinity;

    for (const c of ['yellow', 'green', 'blue'] as Crystal[]) {
      if (working[c] < 1) continue;
      const next = CRYSTAL_NEXT[c]!;
      const test = { ...working, [c]: working[c] - 1, [next]: working[next] + 1 };
      const score = bestGolemProgressScore(test, state) + poolValue(test) * 0.25;
      if (score > bestGain) {
        bestGain = score;
        bestCrystal = c;
      }
    }
    if (!bestCrystal) break;
    working[bestCrystal] -= 1;
    working[CRYSTAL_NEXT[bestCrystal]!] += 1;
    steps.push(bestCrystal);
  }
  return steps;
}

function evaluateMerchantCardValue(card: MerchantCard): number {
  if (card.kind === 'produce' && card.gain) {
    return poolValue(card.gain) * 1.45 + totalCrystals(card.gain) * 0.35;
  }
  if (card.kind === 'upgrade' && card.upgradeSteps) {
    return card.upgradeSteps * 2.15;
  }
  if (card.kind === 'trade' && card.from && card.to) {
    const net = poolValue(card.to) - poolValue(card.from);
    const outBonus = poolValue(card.to) * 0.25;
    const isSplitter = totalCrystals(card.to) > totalCrystals(card.from);
    return Math.max(0.8, net * 1.7 + outBonus + (isSplitter ? 1.1 : 0));
  }
  return 1;
}

interface Candidate {
  action: GameAction;
  score: number;
}

export function chooseBotAction(state: GameState, player: PlayerState): GameAction {
  if (state.phase === 'discarding') {
    return {
      type: 'DISCARD_EXCESS',
      playerId: player.id,
      crystals: pickExcessDiscard(player.caravan),
    };
  }

  const diff = player.botDifficulty;
  const candidates: Candidate[] = [];
  const golemsRemaining = state.targetGolemCount - player.claimedGolems.length;
  const endGameUrgency = golemsRemaining <= 2 || state.finalRoundTriggered ? 1.35 : 1;

  // 1) Evaluate Claim Golem options (race priority!)
  state.golemDisplay.forEach((golem, golemIndex) => {
    if (!canAfford(player.caravan, golem.cost)) return;
    const coin = getSlotBonusCoin(state, golemIndex);
    const coinBonus = coin === 'copper' ? COPPER_VP : coin === 'silver' ? SILVER_VP : 0;
    const finishesGame = golemsRemaining <= 1;
    const score =
      (golem.points + coinBonus) * 1.65 * endGameUrgency +
      (finishesGame ? 32 : 16) +
      coinBonus * 1.25;
    candidates.push({
      action: { type: 'CLAIM_GOLEM', playerId: player.id, golemIndex },
      score,
    });
  });

  const baseProgress = bestGolemProgressScore(player.caravan, state);
  const baseVal = poolValue(player.caravan);
  const nearestGolem = [...state.golemDisplay].sort(
    (a, b) => distanceToGolem(player.caravan, a) - distanceToGolem(player.caravan, b),
  )[0];

  // 2) Evaluate Play card options
  for (const card of player.hand) {
    if (card.kind === 'produce' && card.gain) {
      const next = addPools(player.caravan, card.gain);
      const overflow = Math.max(0, totalCrystals(next) - CARAVAN_LIMIT);
      const progGain = bestGolemProgressScore(next, state) - baseProgress;
      const valGain = poolValue(next) - baseVal - overflow * 1.1;
      const score = progGain * 1.2 + valGain * 1.15 + 1.5;
      candidates.push({
        action: { type: 'PLAY_PRODUCE', playerId: player.id, cardId: card.id },
        score,
      });
    } else if (card.kind === 'upgrade' && card.upgradeSteps) {
      const steps = chooseBestUpgradeSteps(player.caravan, card.upgradeSteps, state);
      if (steps.length === 0) continue;
      let next = { ...player.caravan };
      for (const c of steps) {
        next[c] -= 1;
        next[CRYSTAL_NEXT[c]!] += 1;
      }
      const progGain = bestGolemProgressScore(next, state) - baseProgress;
      const score = progGain * 1.25 + steps.length * 1.35 + 1.0;
      candidates.push({
        action: { type: 'PLAY_UPGRADE', playerId: player.id, cardId: card.id, steps },
        score,
      });
    } else if (card.kind === 'trade' && card.from && card.to) {
      const maxTimes = getMaxTradeRepeats(player.caravan, card);
      for (let t = 1; t <= Math.min(maxTimes, 4); t++) {
        const next = addPools(subPools(player.caravan, card.from, t), card.to, t);
        const overflow = Math.max(0, totalCrystals(next) - CARAVAN_LIMIT);
        const progGain = bestGolemProgressScore(next, state) - baseProgress;
        const valGain = poolValue(next) - baseVal - overflow * 1.25;
        const score = progGain * 1.25 + valGain * 1.2 + 0.8;
        if (score > 0) {
          candidates.push({
            action: { type: 'PLAY_TRADE', playerId: player.id, cardId: card.id, times: t },
            score,
          });
        }
      }
    }
  }

  // 3) Evaluate Acquire market card options (keep tight 5-6 card engines)
  const deckSize = player.hand.length + player.discard.length;
  const earlyGameBonus = deckSize < 4 ? 3.0 : deckSize === 4 ? 1.1 : -1.5;
  const wantMoreCards = !state.finalRoundTriggered && deckSize < 6;

  if (wantMoreCards) {
    state.market.forEach((slot, marketIndex) => {
      if (totalCrystals(player.caravan) < marketIndex) return;
      const payments = pickCheapestPayments(player.caravan, marketIndex, nearestGolem?.cost);
      if (!payments) return;
      const payValue = payments.reduce(
        (s, c) => s + (c === 'yellow' ? 1 : c === 'green' ? 2 : c === 'blue' ? 3 : 4),
        0,
      );
      const bonusVal = poolValue(slot.crystals) * 1.25 + totalCrystals(slot.crystals) * 0.4;
      const cardPower = evaluateMerchantCardValue(slot.card);
      const score =
        cardPower + bonusVal + earlyGameBonus - payValue * 1.45 - (marketIndex > 2 ? 1.6 : 0);
      candidates.push({
        action: { type: 'ACQUIRE_MERCHANT', playerId: player.id, marketIndex, payments },
        score,
      });
    });
  }

  // 4) Evaluate Rest option
  if (player.discard.length > 0) {
    const restUrgency =
      player.hand.length === 0 ? 10 : player.discard.length >= 3 && player.hand.length <= 1 ? 5.2 : 1.2;
    candidates.push({
      action: { type: 'REST', playerId: player.id },
      score: restUrgency,
    });
  }

  // Fallback
  if (candidates.length === 0) {
    if (player.discard.length > 0) {
      return { type: 'REST', playerId: player.id };
    }
    return { type: 'ACQUIRE_MERCHANT', playerId: player.id, marketIndex: 0, payments: [] };
  }

  candidates.sort((a, b) => b.score - a.score);

  if (diff === 'easy') {
    const topK = Math.min(candidates.length, 4);
    const pick = Math.floor(Math.random() * topK);
    return candidates[pick].action;
  }
  if (diff === 'normal') {
    // Mostly picks best or 2nd best
    if (candidates.length > 1 && Math.random() < 0.22 && candidates[0].score - candidates[1].score < 4) {
      return candidates[1].action;
    }
    return candidates[0].action;
  }
  // Hard: always optimal heuristic move
  return candidates[0].action;
}
