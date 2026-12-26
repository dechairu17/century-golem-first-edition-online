import {
  CRYSTAL_LABEL,
  CRYSTAL_NEXT,
  CRYSTALS,
  type ActionEvent,
  type Crystal,
  type CrystalPool,
  type GameAction,
  type GameState,
  type GolemCard,
  type LogEntry,
  type MerchantCard,
  type PlayerConfig,
  type PlayerState,
  type ScoreBreakdown,
} from './types';
import {
  addPools,
  canAfford,
  createGolemDeck,
  createMerchantDeck,
  createStarterCards,
  emptyPool,
  makePool,
  shuffle,
  subPools,
  totalCrystals,
} from './cards';

export const CARAVAN_LIMIT = 10;
export const MARKET_SIZE = 6;
export const GOLEM_DISPLAY_SIZE = 5;
export const COPPER_VP = 3;
export const SILVER_VP = 1;

export function getSlotBonusCoin(
  state: Pick<GameState, 'copperSupply' | 'silverSupply'>,
  golemIndex: number,
): 'copper' | 'silver' | null {
  if (state.copperSupply > 0) {
    if (golemIndex === 0) return 'copper';
    if (golemIndex === 1 && state.silverSupply > 0) return 'silver';
    return null;
  }
  if (state.silverSupply > 0 && golemIndex === 0) {
    return 'silver';
  }
  return null;
}

export function getStartingCaravan(seatIndex: number): CrystalPool {
  if (seatIndex === 0) return makePool({ yellow: 3 });
  if (seatIndex === 1 || seatIndex === 2) return makePool({ yellow: 4 });
  return makePool({ yellow: 3, green: 1 });
}

export function getMaxTradeRepeats(caravan: CrystalPool, card: MerchantCard): number {
  if (card.kind !== 'trade' || !card.from) return 0;
  let max = Infinity;
  for (const c of CRYSTALS) {
    const need = card.from[c] ?? 0;
    if (need > 0) {
      max = Math.min(max, Math.floor(caravan[c] / need));
    }
  }
  if (!Number.isFinite(max)) return 0;
  return Math.max(0, Math.min(max, 12));
}

export function formatPoolShort(pool: Partial<CrystalPool>): string {
  const parts: string[] = [];
  for (const c of CRYSTALS) {
    const n = pool[c] ?? 0;
    if (n > 0) parts.push(`${n} ${CRYSTAL_LABEL[c]}`);
  }
  return parts.length > 0 ? parts.join(', ') : '—';
}

export function cloneState(state: GameState): GameState {
  return structuredClone(state);
}

export function computeScores(state: GameState): ScoreBreakdown[] {
  const list: ScoreBreakdown[] = state.players.map((p) => {
    const golemPoints = p.claimedGolems.reduce((s, g) => s + g.points, 0);
    const copperPoints = p.copperCoins * COPPER_VP;
    const silverPoints = p.silverCoins * SILVER_VP;
    const crystalPoints = p.caravan.green + p.caravan.blue + p.caravan.pink;
    return {
      playerId: p.id,
      name: p.name,
      avatarColor: p.avatarColor,
      isBot: p.isBot,
      seatIndex: p.seatIndex,
      golemPoints,
      copperPoints,
      silverPoints,
      crystalPoints,
      total: golemPoints + copperPoints + silverPoints + crystalPoints,
      golemCount: p.claimedGolems.length,
      rank: 0,
    };
  });

  // Tie-breaker: higher seatIndex (took turn later in turn order) wins
  list.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    return b.seatIndex - a.seatIndex;
  });

  list.forEach((s, idx) => {
    s.rank = idx + 1;
  });

  return list;
}

export function liveScore(player: PlayerState): number {
  const golemPoints = player.claimedGolems.reduce((s, g) => s + g.points, 0);
  const coins = player.copperCoins * COPPER_VP + player.silverCoins * SILVER_VP;
  const crystalBonus = player.caravan.green + player.caravan.blue + player.caravan.pink;
  return golemPoints + coins + crystalBonus;
}

export function createInitialState(configs: PlayerConfig[], gameId = `game-${Date.now()}`): GameState {
  if (configs.length < 2 || configs.length > 5) {
    throw new Error('Permainan membutuhkan 2 hingga 5 pemain.');
  }

  const merchantDeck = shuffle(createMerchantDeck());
  const golemDeck = shuffle(createGolemDeck());

  const market = merchantDeck.splice(0, MARKET_SIZE).map((card) => ({
    card,
    crystals: emptyPool(),
  }));
  const golemDisplay = golemDeck.splice(0, GOLEM_DISPLAY_SIZE);

  const targetGolemCount = configs.length <= 3 ? 6 : 5;
  const coinCount = configs.length * 2;

  const players: PlayerState[] = configs.map((cfg, seatIndex) => ({
    id: cfg.id,
    name: cfg.name,
    seatIndex,
    isBot: cfg.isBot,
    botDifficulty: cfg.botDifficulty ?? 'normal',
    avatarColor: cfg.avatarColor,
    caravan: getStartingCaravan(seatIndex),
    hand: createStarterCards(cfg.id),
    discard: [],
    claimedGolems: [],
    copperCoins: 0,
    silverCoins: 0,
    connected: true,
  }));

  const state: GameState = {
    id: gameId,
    phase: 'playing',
    round: 1,
    turnNumber: 1,
    activePlayerIndex: 0,
    targetGolemCount,
    finalRoundTriggered: false,
    finalRoundTriggeredBy: null,
    merchantDeck,
    market,
    golemDeck,
    golemDisplay,
    copperSupply: coinCount,
    silverSupply: coinCount,
    players,
    log: [
      {
        id: 1,
        turn: 1,
        playerId: 'system',
        playerName: 'Sistem',
        playerColor: '#e2b857',
        text: `Permainan dimulai! ${configs.length} pemain — kumpulkan ${targetGolemCount} kartu Golem untuk memicu putaran terakhir.`,
        kind: 'system',
      },
    ],
    scores: null,
    winnerId: null,
    lastActionId: 1,
    lastEvent: null,
    lastHighlight: null,
  };

  return state;
}

function pushLog(
  state: GameState,
  player: PlayerState | null,
  text: string,
  kind: LogEntry['kind'],
) {
  state.lastActionId += 1;
  state.log.unshift({
    id: state.lastActionId,
    turn: state.turnNumber,
    playerId: player?.id ?? 'system',
    playerName: player?.name ?? 'Sistem',
    playerColor: player?.avatarColor ?? '#e2b857',
    text,
    kind,
  });
  if (state.log.length > 60) {
    state.log.length = 60;
  }
}

function setLastEvent(
  state: GameState,
  player: PlayerState,
  event: Omit<ActionEvent, 'id' | 'turn' | 'playerId' | 'playerName' | 'playerColor' | 'isBot'>,
) {
  state.lastEvent = {
    id: state.lastActionId,
    turn: state.turnNumber,
    playerId: player.id,
    playerName: player.name,
    playerColor: player.avatarColor,
    isBot: player.isBot,
    ...event,
  };
}

function advanceTurn(state: GameState) {
  state.turnNumber += 1;
  if (state.activePlayerIndex === state.players.length - 1) {
    if (state.finalRoundTriggered) {
      state.phase = 'finished';
      state.scores = computeScores(state);
      state.winnerId = state.scores[0]?.playerId ?? null;
      const winner = state.scores[0];
      if (winner) {
        pushLog(
          state,
          null,
          `Permainan selesai! ${winner.name} menang dengan ${winner.total} poin!`,
          'end',
        );
      }
      return;
    }
    state.round += 1;
    state.activePlayerIndex = 0;
  } else {
    state.activePlayerIndex += 1;
  }
  state.phase = 'playing';
}

function finishPlayerAction(state: GameState, player: PlayerState) {
  if (totalCrystals(player.caravan) > CARAVAN_LIMIT) {
    state.phase = 'discarding';
    return;
  }
  advanceTurn(state);
}

export function applyUpgradeSteps(
  caravan: CrystalPool,
  steps: Crystal[],
): { ok: true; next: CrystalPool } | { ok: false; reason: string } {
  const next = { ...caravan };
  for (const crystal of steps) {
    if (next[crystal] < 1) {
      return { ok: false, reason: `Tidak cukup kristal ${CRYSTAL_LABEL[crystal]} untuk di-upgrade.` };
    }
    const target = CRYSTAL_NEXT[crystal];
    if (!target) {
      return { ok: false, reason: 'Kristal Pink sudah tingkat tertinggi.' };
    }
    next[crystal] -= 1;
    next[target] += 1;
  }
  return { ok: true, next };
}

export function applyAction(
  prev: GameState,
  action: GameAction,
): { ok: true; state: GameState } | { ok: false; reason: string } {
  if (prev.phase === 'finished') {
    return { ok: false, reason: 'Permainan sudah berakhir.' };
  }

  const state = cloneState(prev);
  const active = state.players[state.activePlayerIndex];
  if (!active || active.id !== action.playerId) {
    return { ok: false, reason: 'Bukan giliranmu saat ini.' };
  }

  if (state.phase === 'discarding' && action.type !== 'DISCARD_EXCESS') {
    return { ok: false, reason: 'Buang kelebihan kristal terlebih dahulu (maks 10).' };
  }
  if (state.phase === 'playing' && action.type === 'DISCARD_EXCESS') {
    return { ok: false, reason: 'Tidak ada kelebihan kristal untuk dibuang.' };
  }

  switch (action.type) {
    case 'PLAY_PRODUCE': {
      const idx = active.hand.findIndex((c) => c.id === action.cardId);
      if (idx === -1) return { ok: false, reason: 'Kartu tidak ditemukan di tangan.' };
      const card = active.hand[idx];
      if (card.kind !== 'produce' || !card.gain) {
        return { ok: false, reason: 'Kartu ini bukan kartu penghasil kristal.' };
      }
      active.hand.splice(idx, 1);
      active.discard.push(card);
      active.caravan = addPools(active.caravan, card.gain);
      state.lastHighlight = { type: 'player', playerId: active.id, label: `+${formatPoolShort(card.gain)}` };
      pushLog(state, active, `memainkan "${card.name}" (+${formatPoolShort(card.gain)}).`, 'play');
      setLastEvent(state, active, {
        kind: 'produce',
        badge: 'Hasilkan Kristal',
        cardName: card.name,
        gain: { ...card.gain },
      });
      finishPlayerAction(state, active);
      return { ok: true, state };
    }

    case 'PLAY_UPGRADE': {
      const idx = active.hand.findIndex((c) => c.id === action.cardId);
      if (idx === -1) return { ok: false, reason: 'Kartu tidak ditemukan di tangan.' };
      const card = active.hand[idx];
      if (card.kind !== 'upgrade' || !card.upgradeSteps) {
        return { ok: false, reason: 'Kartu ini bukan kartu upgrade.' };
      }
      if (action.steps.length > card.upgradeSteps) {
        return { ok: false, reason: `Maksimal ${card.upgradeSteps} langkah upgrade.` };
      }
      const res = applyUpgradeSteps(active.caravan, action.steps);
      if (!res.ok) return res;
      active.hand.splice(idx, 1);
      active.discard.push(card);
      active.caravan = res.next;
      const desc =
        action.steps.length > 0
          ? `upgrade ${action.steps.length}× (${action.steps.map((c) => `${CRYSTAL_LABEL[c]}→${CRYSTAL_LABEL[CRYSTAL_NEXT[c]!]}`).join(', ')})`
          : 'tanpa upgrade';
      state.lastHighlight = { type: 'player', playerId: active.id, label: `↑${action.steps.length}` };
      pushLog(state, active, `memainkan "${card.name}" — ${desc}.`, 'play');
      setLastEvent(state, active, {
        kind: 'upgrade',
        badge: 'Upgrade Kristal',
        cardName: card.name,
        steps: [...action.steps],
      });
      finishPlayerAction(state, active);
      return { ok: true, state };
    }

    case 'PLAY_TRADE': {
      const idx = active.hand.findIndex((c) => c.id === action.cardId);
      if (idx === -1) return { ok: false, reason: 'Kartu tidak ditemukan di tangan.' };
      const card = active.hand[idx];
      if (card.kind !== 'trade' || !card.from || !card.to) {
        return { ok: false, reason: 'Kartu ini bukan kartu tukar.' };
      }
      const maxTimes = getMaxTradeRepeats(active.caravan, card);
      if (action.times < 1 || action.times > maxTimes) {
        return { ok: false, reason: 'Kristal tidak mencukupi untuk jumlah penukaran tersebut.' };
      }
      active.hand.splice(idx, 1);
      active.discard.push(card);
      active.caravan = addPools(subPools(active.caravan, card.from, action.times), card.to, action.times);
      state.lastHighlight = { type: 'player', playerId: active.id, label: `⇄${action.times}×` };
      pushLog(
        state,
        active,
        `menukar "${card.name}" (${action.times}×): ${formatPoolShort(card.from)} → ${formatPoolShort(card.to)}.`,
        'play',
      );
      setLastEvent(state, active, {
        kind: 'trade',
        badge: action.times > 1 ? `Tukar ${action.times}×` : 'Tukar Kristal',
        cardName: card.name,
        cost: { ...card.from },
        gain: { ...card.to },
        times: action.times,
      });
      finishPlayerAction(state, active);
      return { ok: true, state };
    }

    case 'ACQUIRE_MERCHANT': {
      const { marketIndex, payments } = action;
      if (marketIndex < 0 || marketIndex >= state.market.length) {
        return { ok: false, reason: 'Kartu pasar tidak valid.' };
      }
      if (payments.length !== marketIndex) {
        return { ok: false, reason: `Harus membayar ${marketIndex} kristal untuk melewati kartu.` };
      }
      const costPool = emptyPool();
      for (const c of payments) costPool[c] += 1;
      if (!canAfford(active.caravan, costPool)) {
        return { ok: false, reason: 'Kristal di karavan tidak cukup untuk membayar kartu pasar.' };
      }
      active.caravan = subPools(active.caravan, costPool);
      for (let i = 0; i < marketIndex; i++) {
        state.market[i].crystals[payments[i]] += 1;
      }
      const [slot] = state.market.splice(marketIndex, 1);
      const bonusTotal = totalCrystals(slot.crystals);
      if (bonusTotal > 0) {
        active.caravan = addPools(active.caravan, slot.crystals);
      }
      active.hand.push(slot.card);
      if (state.merchantDeck.length > 0) {
        state.market.push({
          card: state.merchantDeck.shift()!,
          crystals: emptyPool(),
        });
      }
      const bonusText = bonusTotal > 0 ? ` + bonus ${formatPoolShort(slot.crystals)}` : '';
      const payText = marketIndex > 0 ? ` (bayar ${formatPoolShort(costPool)})` : ' (gratis)';
      state.lastHighlight = { type: 'market', index: marketIndex, label: slot.card.name };
      pushLog(state, active, `mengambil kartu "${slot.card.name}"${payText}${bonusText}.`, 'acquire');
      setLastEvent(state, active, {
        kind: 'acquire',
        badge: 'Ambil Kartu Pasar',
        cardName: slot.card.name,
        cost: marketIndex > 0 ? { ...costPool } : undefined,
        bonus: bonusTotal > 0 ? { ...slot.crystals } : undefined,
      });
      finishPlayerAction(state, active);
      return { ok: true, state };
    }

    case 'REST': {
      if (active.discard.length === 0) {
        return { ok: false, reason: 'Belum ada kartu terpakai untuk ditarik kembali.' };
      }
      const count = active.discard.length;
      active.hand.push(...active.discard);
      active.discard = [];
      state.lastHighlight = { type: 'player', playerId: active.id, label: 'Istirahat' };
      pushLog(state, active, `beristirahat & menarik ${count} kartu kembali ke tangan.`, 'rest');
      setLastEvent(state, active, {
        kind: 'rest',
        badge: 'Istirahat',
        restCount: count,
      });
      finishPlayerAction(state, active);
      return { ok: true, state };
    }

    case 'CLAIM_GOLEM': {
      const { golemIndex } = action;
      if (golemIndex < 0 || golemIndex >= state.golemDisplay.length) {
        return { ok: false, reason: 'Kartu Golem tidak valid.' };
      }
      const golem: GolemCard = state.golemDisplay[golemIndex];
      if (!canAfford(active.caravan, golem.cost)) {
        return { ok: false, reason: 'Kristal tidak cukup untuk mengklaim Golem ini.' };
      }
      const coin = getSlotBonusCoin(state, golemIndex);
      active.caravan = subPools(active.caravan, golem.cost);
      active.claimedGolems.push(golem);

      let coinText = '';
      if (coin === 'copper') {
        active.copperCoins += 1;
        state.copperSupply -= 1;
        coinText = ' + Koin Tembaga (+3★)';
      } else if (coin === 'silver') {
        active.silverCoins += 1;
        state.silverSupply -= 1;
        coinText = ' + Koin Perak (+1★)';
      }

      state.golemDisplay.splice(golemIndex, 1);
      if (state.golemDeck.length > 0) {
        state.golemDisplay.push(state.golemDeck.shift()!);
      }

      state.lastHighlight = { type: 'golem', index: golemIndex, label: `+${golem.points}★` };
      pushLog(
        state,
        active,
        `mengklaim Golem "${golem.name}" (${golem.points}★)${coinText}!`,
        'claim',
      );

      let triggeredFinal = false;
      if (active.claimedGolems.length >= state.targetGolemCount && !state.finalRoundTriggered) {
        state.finalRoundTriggered = true;
        state.finalRoundTriggeredBy = active.id;
        triggeredFinal = true;
        pushLog(
          state,
          null,
          `${active.name} mencapai ${state.targetGolemCount} Golem! Putaran terakhir dimulai!`,
          'system',
        );
      }

      setLastEvent(state, active, {
        kind: 'claim',
        badge: 'Klaim Golem!',
        cardName: golem.name,
        golemArt: golem.art,
        golemPoints: golem.points,
        cost: { ...golem.cost },
        coin,
        triggersFinalRound: triggeredFinal,
      });

      finishPlayerAction(state, active);
      return { ok: true, state };
    }

    case 'DISCARD_EXCESS': {
      const current = totalCrystals(active.caravan);
      const excess = current - CARAVAN_LIMIT;
      if (excess <= 0) {
        advanceTurn(state);
        return { ok: true, state };
      }
      const dropTotal = totalCrystals(action.crystals);
      if (dropTotal !== excess) {
        return { ok: false, reason: `Harus membuang tepat ${excess} kristal.` };
      }
      if (!canAfford(active.caravan, action.crystals)) {
        return { ok: false, reason: 'Pilihan kristal yang dibuang tidak sesuai isi karavan.' };
      }
      active.caravan = subPools(active.caravan, action.crystals);
      pushLog(state, active, `membuang kelebihan ${formatPoolShort(action.crystals)} (batas 10).`, 'discard');
      setLastEvent(state, active, {
        kind: 'discard',
        badge: 'Buang Kelebihan',
        cost: { ...action.crystals },
      });
      advanceTurn(state);
      return { ok: true, state };
    }
  }
}

export function getUpgradableCrystals(caravan: CrystalPool): Crystal[] {
  const list: Crystal[] = [];
  for (const c of ['yellow', 'green', 'blue'] as Crystal[]) {
    for (let i = 0; i < caravan[c]; i++) list.push(c);
  }
  return list;
}
