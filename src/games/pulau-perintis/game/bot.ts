import { pipsForToken, totalResources } from './board';
import {
  canAfford,
  canPlaceCity,
  canPlaceRoad,
  canPlaceSettlement,
  getPlayerTradeRate,
  getTotalVP,
} from './engine';
import {
  BUILDING_COSTS,
  RESOURCES,
  type CatanAction,
  type CatanState,
  type PlayerState,
  type ResourceType,
} from './types';

function scoreVertex(state: CatanState, vertexId: number): number {
  const v = state.vertices[vertexId];
  let score = 0;
  const seen = new Set<string>();
  for (const hid of v.hexIds) {
    const h = state.hexes[hid];
    if (h.terrain === 'desert') continue;
    score += pipsForToken(h.token) * 10;
    if (!seen.has(h.terrain)) {
      seen.add(h.terrain);
      score += 6; // diversity bonus!
    }
    if (h.terrain === 'wood' || h.terrain === 'brick') score += 3;
    if (h.terrain === 'wheat') score += 3;
  }
  if (v.harborKind === 'any') score += 4;
  else if (v.harborKind) score += 6;
  return score;
}

export function chooseBotDiscard(player: PlayerState, need: number): Partial<Record<ResourceType, number>> {
  const cards: Partial<Record<ResourceType, number>> = {};
  const pool = { ...player.resources };
  for (let i = 0; i < need; i++) {
    // Discard most abundant resource first
    let best: ResourceType = 'wood';
    let bestCnt = -1;
    for (const r of RESOURCES) {
      if (pool[r] > bestCnt) {
        bestCnt = pool[r];
        best = r;
      }
    }
    if (bestCnt <= 0) break;
    pool[best] -= 1;
    cards[best] = (cards[best] ?? 0) + 1;
  }
  return cards;
}

export function evaluateBotTrade(state: CatanState, bot: PlayerState): boolean {
  const offer = state.activeTrade;
  if (!offer || !canAfford(bot, offer.want)) return false;
  if (bot.botDifficulty === 'easy') return Math.random() < 0.35;

  // Compute simple value: gaining scarce needed resource > giving abundant surplus
  let gainVal = 0;
  let giveVal = 0;
  for (const r of RESOURCES) {
    const g = offer.give[r] ?? 0; // bot receives
    const w = offer.want[r] ?? 0; // bot gives
    if (g > 0) gainVal += g * (bot.resources[r] === 0 ? 1.45 : 1.0);
    if (w > 0) giveVal += w * (bot.resources[r] <= 1 ? 1.4 : 0.9);
  }
  return gainVal >= giveVal * (bot.botDifficulty === 'hard' ? 1.05 : 0.95);
}

export function computeBotAction(state: CatanState, botId: string): CatanAction | null {
  const bot = state.players.find((p) => p.id === botId);
  if (!bot) return null;

  // Discard check
  if (state.phase === 'discard' && (state.pendingDiscards[botId] ?? 0) > 0) {
    return { type: 'DISCARD', playerId: botId, cards: chooseBotDiscard(bot, state.pendingDiscards[botId]) };
  }

  // Trade response check
  if (state.activeTrade && state.activeTrade.fromId !== botId && state.activeTrade.responses[botId] === 'pending') {
    return { type: 'RESPOND_TRADE', playerId: botId, accept: evaluateBotTrade(state, bot) };
  }

  if (state.players[state.activeIdx].id !== botId) return null;

  if (state.phase === 'setup1' || state.phase === 'setup2') {
    if (state.setupNeedRoadFrom !== null) {
      const validEdges = state.edges.filter((e) => canPlaceRoad(state, botId, e.id));
      if (validEdges.length > 0) {
        // Point road toward open higher-value vertex
        const best = validEdges.sort((a, b) => {
          const oa = a.v1 === state.setupNeedRoadFrom ? a.v2 : a.v1;
          const ob = b.v1 === state.setupNeedRoadFrom ? b.v2 : b.v1;
          return scoreVertex(state, ob) - scoreVertex(state, oa);
        })[0];
        return { type: 'PLACE_ROAD', playerId: botId, edgeId: best.id };
      }
      return null;
    }
    const validVerts = state.vertices.filter((v) => canPlaceSettlement(state, botId, v.id));
    if (validVerts.length === 0) return null;
    const ranked = validVerts
      .map((v) => ({ id: v.id, score: scoreVertex(state, v.id) + (bot.botDifficulty === 'easy' ? Math.random() * 22 : Math.random() * 5) }))
      .sort((a, b) => b.score - a.score);
    return { type: 'PLACE_SETTLEMENT', playerId: botId, vertexId: ranked[0].id };
  }

  if (state.phase === 'roll') {
    // Hard/Normal bot plays Knight before rolling if robbed on a juicy hex
    if (!state.devPlayedThisTurn) {
      const robbedOwn = state.hexes[state.robberHexId].vertexIds.some((vid) => state.vertices[vid].building?.ownerId === botId);
      const knight = bot.devCards.find((c) => c.type === 'knight' && c.boughtTurn < state.turnNumber);
      if (robbedOwn && knight) return { type: 'PLAY_DEV', playerId: botId, cardId: knight.id };
    }
    return { type: 'ROLL_DICE', playerId: botId };
  }

  if (state.phase === 'robber') {
    let bestHex = (state.robberHexId + 1) % state.hexes.length;
    let bestScore = -999;
    for (const h of state.hexes) {
      if (h.id === state.robberHexId || h.terrain === 'desert') continue;
      let sc = pipsForToken(h.token) * 3;
      let hitsSelf = false;
      for (const vid of h.vertexIds) {
        const b = state.vertices[vid].building;
        if (!b) continue;
        if (b.ownerId === botId) hitsSelf = true;
        else {
          const vp = getTotalVP(state, b.ownerId);
          sc += (b.kind === 'city' ? 14 : 8) + vp;
        }
      }
      if (hitsSelf) sc -= 40;
      if (sc > bestScore) {
        bestScore = sc;
        bestHex = h.id;
      }
    }
    return { type: 'MOVE_ROBBER', playerId: botId, hexId: bestHex };
  }

  if (state.phase === 'steal') {
    const sorted = [...state.stealCandidates].sort((a, b) => getTotalVP(state, b) - getTotalVP(state, a));
    return { type: 'STEAL', playerId: botId, targetId: sorted[0] };
  }

  if (state.phase === 'road_building') {
    const validEdges = state.edges.filter((e) => canPlaceRoad(state, botId, e.id));
    if (validEdges.length > 0) return { type: 'PLACE_ROAD', playerId: botId, edgeId: validEdges[0].id };
    return { type: 'END_TURN', playerId: botId };
  }

  if (state.phase === 'main') {
    // Cancel stale trade if someone accepted
    if (state.activeTrade && state.activeTrade.fromId === botId) {
      const accepted = Object.entries(state.activeTrade.responses).find(([, st]) => st === 'accepted');
      if (accepted) return { type: 'ACCEPT_TRADE_PARTNER', playerId: botId, partnerId: accepted[0] };
      return { type: 'CANCEL_TRADE', playerId: botId };
    }

    // 1. Upgrade City
    const cityVerts = state.vertices.filter((v) => canPlaceCity(state, botId, v.id));
    if (cityVerts.length > 0) {
      cityVerts.sort((a, b) => scoreVertex(state, b.id) - scoreVertex(state, a.id));
      return { type: 'PLACE_CITY', playerId: botId, vertexId: cityVerts[0].id };
    }

    // 2. Build Settlement
    const settleVerts = state.vertices.filter((v) => canPlaceSettlement(state, botId, v.id));
    if (settleVerts.length > 0) {
      settleVerts.sort((a, b) => scoreVertex(state, b.id) - scoreVertex(state, a.id));
      return { type: 'PLACE_SETTLEMENT', playerId: botId, vertexId: settleVerts[0].id };
    }

    // 3. Play useful Dev cards
    if (!state.devPlayedThisTurn) {
      const usable = bot.devCards.filter((c) => c.type !== 'vp' && c.boughtTurn < state.turnNumber);
      const yop = usable.find((c) => c.type === 'year_of_plenty');
      if (yop) return { type: 'PLAY_DEV', playerId: botId, cardId: yop.id, resource: 'wheat', resource2: 'ore' };
      const mono = usable.find((c) => c.type === 'monopoly');
      if (mono && totalResources(bot.resources) <= 8) {
        return { type: 'PLAY_DEV', playerId: botId, cardId: mono.id, resource: 'ore' };
      }
      const rb = usable.find((c) => c.type === 'road_building');
      if (rb && state.edges.some((e) => canPlaceRoad(state, botId, e.id))) {
        return { type: 'PLAY_DEV', playerId: botId, cardId: rb.id };
      }
      const kn = usable.find((c) => c.type === 'knight');
      if (kn && bot.knightsPlayed < 4) return { type: 'PLAY_DEV', playerId: botId, cardId: kn.id };
    }

    // 4. Buy Dev Card
    if (state.devDeck.length > 0 && canAfford(bot, BUILDING_COSTS.dev) && Math.random() < 0.72) {
      return { type: 'BUY_DEV', playerId: botId };
    }

    // 5. Build Road (expand toward open settlement spot)
    const roadEdges = state.edges.filter((e) => canPlaceRoad(state, botId, e.id));
    if (roadEdges.length > 0 && (bot.roadsPlaced < 10 || totalResources(bot.resources) >= 5)) {
      const picked = roadEdges[Math.floor(Math.random() * roadEdges.length)];
      return { type: 'PLACE_ROAD', playerId: botId, edgeId: picked.id };
    }

    // 6. Smart Bank/Harbor trade if sitting on surplus
    for (const give of RESOURCES) {
      const rate = getPlayerTradeRate(state, botId, give);
      if (bot.resources[give] >= rate + (rate === 2 ? 0 : 1)) {
        const needy = [...RESOURCES].sort((a, b) => bot.resources[a] - bot.resources[b])[0];
        if (needy !== give) return { type: 'BANK_TRADE', playerId: botId, give, receive: needy };
      }
    }

    return { type: 'END_TURN', playerId: botId };
  }

  return null;
}
