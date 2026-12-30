import { generateBoard, mulberry32, shuffle, totalResources } from './board';
import {
  BUILDING_COSTS,
  DEV_META,
  MAX_PIECES,
  PLAYER_COLORS,
  RESOURCES,
  RESOURCE_META,
  type BotDifficulty,
  type CatanAction,
  type CatanState,
  type DevCardType,
  type PlayerState,
  type ResourceType,
} from './types';

export interface PlayerSeed {
  id: string;
  name: string;
  color?: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
}

export function cloneState(state: CatanState): CatanState {
  return JSON.parse(JSON.stringify(state)) as CatanState;
}

export function createInitialState(playerSeeds: PlayerSeed[], seed = Math.floor(Math.random() * 999999)): CatanState {
  const rng = mulberry32(seed + 17);
  const { hexes, vertices, edges, harbors, robberHexId } = generateBoard(seed);

  const players: PlayerState[] = playerSeeds.slice(0, 4).map((s, i) => ({
    id: s.id,
    name: s.name,
    color: s.color ?? PLAYER_COLORS[i % PLAYER_COLORS.length],
    isBot: s.isBot,
    botDifficulty: s.botDifficulty ?? 'normal',
    resources: { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 },
    devCards: [],
    knightsPlayed: 0,
    roadsPlaced: 0,
    settlementsPlaced: 0,
    citiesPlaced: 0,
    connected: true,
  }));

  // Classic 25-card Dev Deck
  const devDeck: DevCardType[] = shuffle(
    [
      ...Array<DevCardType>(14).fill('knight'),
      ...Array<DevCardType>(5).fill('vp'),
      ...Array<DevCardType>(2).fill('road_building'),
      ...Array<DevCardType>(2).fill('year_of_plenty'),
      ...Array<DevCardType>(2).fill('monopoly'),
    ],
    rng,
  );

  // Snake draft order: e.g. 4p => [0,1,2,3,3,2,1,0]
  const forward = players.map((_, i) => i);
  const setupOrder = [...forward, ...[...forward].reverse()];

  return {
    seed,
    turnNumber: 1,
    activeIdx: setupOrder[0],
    setupOrder,
    setupStep: 0,
    setupNeedRoadFrom: null,
    phase: 'setup1',
    dice: null,
    hexes,
    vertices,
    edges,
    harbors,
    robberHexId,
    players,
    devDeck,
    devPlayedThisTurn: false,
    roadBuildingLeft: 0,
    pendingDiscards: {},
    stealCandidates: [],
    activeTrade: null,
    longestRoadHolder: null,
    longestRoadLen: 0,
    largestArmyHolder: null,
    largestArmyCount: 0,
    winnerId: null,
    actionSeq: 1,
    lastAction: {
      id: 1,
      actor: players[0].name,
      color: players[0].color,
      icon: '🏝️',
      text: `${players[0].name} menempatkan Pemukiman pertama!`,
    },
    log: [`Permainan Pulau Perintis dimulai (${players.length} pemain)!`],
  };
}

function pushAction(s: CatanState, player: PlayerState | null, icon: string, text: string) {
  s.actionSeq += 1;
  s.lastAction = {
    id: s.actionSeq,
    actor: player?.name ?? 'Pulau',
    color: player?.color ?? '#0284c7',
    icon,
    text,
  };
  s.log.unshift(`${icon} ${text}`);
  if (s.log.length > 26) s.log.pop();
}

export function canAfford(p: PlayerState, cost: Partial<Record<ResourceType, number>>): boolean {
  for (const r of RESOURCES) {
    if (p.resources[r] < (cost[r] ?? 0)) return false;
  }
  return true;
}

function payCost(p: PlayerState, cost: Partial<Record<ResourceType, number>>) {
  for (const r of RESOURCES) p.resources[r] -= cost[r] ?? 0;
}

export function getPlayerTradeRate(state: CatanState, playerId: string, resource: ResourceType): number {
  let rate = 4;
  for (const v of state.vertices) {
    if (v.building?.ownerId !== playerId || !v.harborKind) continue;
    if (v.harborKind === resource) return 2;
    if (v.harborKind === 'any') rate = Math.min(rate, 3);
  }
  return rate;
}

export function getPublicVP(state: CatanState, playerId: string): number {
  const p = state.players.find((x) => x.id === playerId);
  if (!p) return 0;
  let vp = p.settlementsPlaced + p.citiesPlaced * 2;
  if (state.longestRoadHolder === playerId) vp += 2;
  if (state.largestArmyHolder === playerId) vp += 2;
  return vp;
}

export function getTotalVP(state: CatanState, playerId: string): number {
  const p = state.players.find((x) => x.id === playerId);
  if (!p) return 0;
  return getPublicVP(state, playerId) + p.devCards.filter((c) => c.type === 'vp').length;
}

export function canPlaceSettlement(state: CatanState, playerId: string, vertexId: number): boolean {
  const v = state.vertices[vertexId];
  const p = state.players.find((x) => x.id === playerId);
  if (!v || !p || v.building !== null) return false;
  if (p.settlementsPlaced >= MAX_PIECES.settlements) return false;
  // Distance rule: no adjacent vertex can hold any building
  for (const adj of v.adjVertexIds) {
    if (state.vertices[adj].building !== null) return false;
  }
  if (state.phase === 'setup1' || state.phase === 'setup2') {
    return state.setupNeedRoadFrom === null;
  }
  if (state.phase !== 'main' || !canAfford(p, BUILDING_COSTS.settlement)) return false;
  // Must connect to one of own roads
  return v.edgeIds.some((eid) => state.edges[eid].ownerId === playerId);
}

export function canPlaceRoad(state: CatanState, playerId: string, edgeId: number): boolean {
  const e = state.edges[edgeId];
  const p = state.players.find((x) => x.id === playerId);
  if (!e || !p || e.ownerId !== null) return false;
  if (p.roadsPlaced >= MAX_PIECES.roads) return false;

  if (state.phase === 'setup1' || state.phase === 'setup2') {
    if (state.setupNeedRoadFrom === null) return false;
    return e.v1 === state.setupNeedRoadFrom || e.v2 === state.setupNeedRoadFrom;
  }
  const freeRoad = state.phase === 'road_building' && state.roadBuildingLeft > 0;
  if (!freeRoad && (state.phase !== 'main' || !canAfford(p, BUILDING_COSTS.road))) return false;

  // Must touch own building or own road (not blocked through an enemy building!)
  for (const vid of [e.v1, e.v2]) {
    const v = state.vertices[vid];
    if (v.building?.ownerId === playerId) return true;
    if (v.building === null && v.edgeIds.some((oe) => oe !== edgeId && state.edges[oe].ownerId === playerId)) {
      return true;
    }
  }
  return false;
}

export function canPlaceCity(state: CatanState, playerId: string, vertexId: number): boolean {
  const v = state.vertices[vertexId];
  const p = state.players.find((x) => x.id === playerId);
  if (!v || !p || state.phase !== 'main') return false;
  if (p.citiesPlaced >= MAX_PIECES.cities) return false;
  if (v.building?.ownerId !== playerId || v.building.kind !== 'settlement') return false;
  return canAfford(p, BUILDING_COSTS.city);
}

/** Exact DFS longest continuous road length for a player, broken by opponent buildings. */
export function computeLongestRoad(state: CatanState, playerId: string): number {
  const playerEdges = state.edges.filter((e) => e.ownerId === playerId);
  if (playerEdges.length === 0) return 0;

  let best = 0;
  const dfs = (curV: number, used: Set<number>, len: number) => {
    if (len > best) best = len;
    const v = state.vertices[curV];
    // Opponent settlement/city splits a road network!
    if (len > 0 && v.building && v.building.ownerId !== playerId) return;
    for (const eid of v.edgeIds) {
      if (used.has(eid)) continue;
      const edge = state.edges[eid];
      if (edge.ownerId !== playerId) continue;
      const nextV = edge.v1 === curV ? edge.v2 : edge.v1;
      used.add(eid);
      dfs(nextV, used, len + 1);
      used.delete(eid);
    }
  };

  const verts = new Set<number>();
  for (const e of playerEdges) {
    verts.add(e.v1);
    verts.add(e.v2);
  }
  for (const vid of verts) dfs(vid, new Set(), 0);
  return best;
}

export function recomputeAwardsAndVictory(state: CatanState) {
  // Longest Road (min 5; beats strictly > current holder's length)
  let topRoadPlayer: string | null = state.longestRoadHolder;
  let topRoadLen = state.longestRoadHolder ? computeLongestRoad(state, state.longestRoadHolder) : 4;
  if (topRoadLen < 5) {
    topRoadPlayer = null;
    topRoadLen = 4;
  }
  for (const p of state.players) {
    const l = computeLongestRoad(state, p.id);
    if (l >= 5 && l > topRoadLen) {
      topRoadLen = l;
      topRoadPlayer = p.id;
    }
  }
  if (topRoadPlayer !== state.longestRoadHolder && topRoadPlayer) {
    const holder = state.players.find((x) => x.id === topRoadPlayer)!;
    pushAction(state, holder, '🛣️', `${holder.name} merebut Jalan Terpanjang (${topRoadLen} ruas, +2 VP)!`);
  }
  state.longestRoadHolder = topRoadPlayer;
  state.longestRoadLen = topRoadPlayer ? topRoadLen : 0;

  // Largest Army (min 3 knights)
  let topArmyPlayer: string | null = state.largestArmyHolder;
  let topArmyCnt = state.largestArmyHolder ? (state.players.find((x) => x.id === state.largestArmyHolder)?.knightsPlayed ?? 2) : 2;
  for (const p of state.players) {
    if (p.knightsPlayed >= 3 && p.knightsPlayed > topArmyCnt) {
      topArmyCnt = p.knightsPlayed;
      topArmyPlayer = p.id;
    }
  }
  if (topArmyPlayer !== state.largestArmyHolder && topArmyPlayer) {
    const holder = state.players.find((x) => x.id === topArmyPlayer)!;
    pushAction(state, holder, '🛡️', `${holder.name} merebut Tentara Terbesar (${topArmyCnt} Kesatria, +2 VP)!`);
  }
  state.largestArmyHolder = topArmyPlayer;
  state.largestArmyCount = topArmyPlayer ? topArmyCnt : 0;

  // Victory check (>= 10 VP including secret VP dev cards!)
  for (const p of state.players) {
    if (getTotalVP(state, p.id) >= 10) {
      state.phase = 'ended';
      state.winnerId = p.id;
      pushAction(state, p, '🏆', `${p.name} mencapai ${getTotalVP(state, p.id)} VP dan memenangkan Pulau Perintis!`);
      return;
    }
  }
}

export function applyAction(
  original: CatanState,
  action: CatanAction,
): { ok: true; state: CatanState } | { ok: false; error: string } {
  const s = cloneState(original);
  if (s.phase === 'ended') return { ok: false, error: 'Permainan sudah berakhir.' };
  const player = s.players.find((p) => p.id === action.playerId);
  if (!player) return { ok: false, error: 'Pemain tidak ditemukan.' };
  const activePlayer = s.players[s.activeIdx];

  // Special non-turn actions: DISCARD and RESPOND_TRADE
  if (action.type === 'DISCARD') {
    if (s.phase !== 'discard') return { ok: false, error: 'Bukan fase buang kartu.' };
    const need = s.pendingDiscards[player.id] ?? 0;
    if (need <= 0) return { ok: false, error: 'Kamu tidak perlu membuang kartu.' };
    let count = 0;
    for (const r of RESOURCES) {
      const q = action.cards[r] ?? 0;
      if (q < 0 || q > player.resources[r]) return { ok: false, error: 'Jumlah kartu tidak valid.' };
      count += q;
    }
    if (count !== need) return { ok: false, error: `Buang tepat ${need} kartu!` };
    payCost(player, action.cards);
    delete s.pendingDiscards[player.id];
    pushAction(s, player, '🃏', `${player.name} membuang ${need} kartu.`);
    if (Object.keys(s.pendingDiscards).length === 0) s.phase = 'robber';
    return { ok: true, state: s };
  }

  if (action.type === 'RESPOND_TRADE') {
    if (!s.activeTrade || s.activeTrade.fromId === player.id) return { ok: false, error: 'Tidak ada tawaran barter.' };
    if (action.accept && !canAfford(player, s.activeTrade.want)) {
      return { ok: false, error: 'Kartumu tidak cukup untuk menerima barter.' };
    }
    s.activeTrade.responses[player.id] = action.accept ? 'accepted' : 'declined';
    if (action.accept) {
      pushAction(s, player, '🤝', `${player.name} menyetujui tawaran barter!`);
    } else {
      pushAction(s, player, '✖️', `${player.name} menolak tawaran barter.`);
    }
    return { ok: true, state: s };
  }

  // All remaining actions require active turn
  if (activePlayer.id !== player.id) return { ok: false, error: `Sekarang giliran ${activePlayer.name}.` };

  switch (action.type) {
    case 'PLACE_SETTLEMENT': {
      if (!canPlaceSettlement(s, player.id, action.vertexId)) {
        return { ok: false, error: 'Lokasi Pemukiman tidak valid (cek aturan jarak / koneksi / resource).' };
      }
      const isSetup = s.phase === 'setup1' || s.phase === 'setup2';
      if (!isSetup) payCost(player, BUILDING_COSTS.settlement);
      const v = s.vertices[action.vertexId];
      v.building = { ownerId: player.id, kind: 'settlement' };
      player.settlementsPlaced += 1;
      if (isSetup) {
        s.setupNeedRoadFrom = v.id;
        // Second setup settlement grants 1 starting resource from each adjacent non-desert hex!
        if (s.phase === 'setup2') {
          const gained: string[] = [];
          for (const hid of v.hexIds) {
            const t = s.hexes[hid].terrain;
            if (t !== 'desert') {
              player.resources[t] += 1;
              gained.push(RESOURCE_META[t].emoji);
            }
          }
          pushAction(s, player, '🏡', `${player.name} mendirikan Pemukiman #2 (+${gained.join(' ')}) — sekarang bangun Jalan!`);
        } else {
          pushAction(s, player, '🏡', `${player.name} mendirikan Pemukiman #1 — sekarang bangun Jalan!`);
        }
      } else {
        pushAction(s, player, '🏡', `${player.name} membangun Pemukiman baru!`);
        recomputeAwardsAndVictory(s);
      }
      return { ok: true, state: s };
    }

    case 'PLACE_ROAD': {
      if (!canPlaceRoad(s, player.id, action.edgeId)) {
        return { ok: false, error: 'Lokasi Jalan tidak valid.' };
      }
      const isSetup = s.phase === 'setup1' || s.phase === 'setup2';
      const isFreeCard = s.phase === 'road_building' && s.roadBuildingLeft > 0;
      if (!isSetup && !isFreeCard) payCost(player, BUILDING_COSTS.road);
      s.edges[action.edgeId].ownerId = player.id;
      player.roadsPlaced += 1;

      if (isSetup) {
        s.setupNeedRoadFrom = null;
        s.setupStep += 1;
        if (s.setupStep >= s.setupOrder.length) {
          s.phase = 'roll';
          s.activeIdx = 0;
          pushAction(s, s.players[0], '🎲', `Semua siap! ${s.players[0].name}, lempar dadu untuk mulai!`);
        } else {
          s.activeIdx = s.setupOrder[s.setupStep];
          s.phase = s.setupStep >= s.players.length ? 'setup2' : 'setup1';
          const nxt = s.players[s.activeIdx];
          pushAction(s, nxt, '🛣️', `${player.name} selesai. Giliran ${nxt.name} memilih Pemukiman!`);
        }
      } else if (isFreeCard) {
        s.roadBuildingLeft -= 1;
        const canBuildMore = s.roadBuildingLeft > 0 && player.roadsPlaced < MAX_PIECES.roads &&
          s.edges.some((e) => canPlaceRoad(s, player.id, e.id));
        if (!canBuildMore) {
          s.roadBuildingLeft = 0;
          s.phase = 'main';
        }
        pushAction(s, player, '🛤️', `${player.name} memasang Jalan gratis!`);
        recomputeAwardsAndVictory(s);
      } else {
        pushAction(s, player, '🛣️', `${player.name} membangun Jalan.`);
        recomputeAwardsAndVictory(s);
      }
      return { ok: true, state: s };
    }

    case 'PLACE_CITY': {
      if (!canPlaceCity(s, player.id, action.vertexId)) {
        return { ok: false, error: 'Tidak bisa upgrade Kota (perlu 2 Gandum & 3 Biji).' };
      }
      payCost(player, BUILDING_COSTS.city);
      s.vertices[action.vertexId].building = { ownerId: player.id, kind: 'city' };
      player.settlementsPlaced -= 1;
      player.citiesPlaced += 1;
      pushAction(s, player, '🏰', `${player.name} meng-upgrade Pemukiman menjadi Kota (+2 VP)!`);
      recomputeAwardsAndVictory(s);
      return { ok: true, state: s };
    }

    case 'ROLL_DICE': {
      if (s.phase !== 'roll') return { ok: false, error: 'Dadu sudah dilempar.' };
      const rng = mulberry32(s.seed + s.turnNumber * 97 + s.actionSeq * 13);
      const d1 = 1 + Math.floor(rng() * 6);
      const d2 = 1 + Math.floor(rng() * 6);
      const sum = d1 + d2;
      s.dice = [d1, d2];

      if (sum === 7) {
        s.pendingDiscards = {};
        for (const p of s.players) {
          const cnt = totalResources(p.resources);
          if (cnt > 7) s.pendingDiscards[p.id] = Math.floor(cnt / 2);
        }
        if (Object.keys(s.pendingDiscards).length > 0) {
          s.phase = 'discard';
          pushAction(s, player, '☠️', `${player.name} melempar 7! Pemain >7 kartu wajib buang separuh!`);
        } else {
          s.phase = 'robber';
          pushAction(s, player, '☠️', `${player.name} melempar 7! Pindahkan Perampok ke hex lain!`);
        }
      } else {
        const gainedNotes: string[] = [];
        for (const hex of s.hexes) {
          if (hex.token !== sum || hex.id === s.robberHexId || hex.terrain === 'desert') continue;
          for (const vid of hex.vertexIds) {
            const b = s.vertices[vid].building;
            if (!b) continue;
            const owner = s.players.find((x) => x.id === b.ownerId);
            if (!owner) continue;
            const qty = b.kind === 'city' ? 2 : 1;
            owner.resources[hex.terrain] += qty;
            gainedNotes.push(`${owner.name}+${qty}${RESOURCE_META[hex.terrain].emoji}`);
          }
        }
        s.phase = 'main';
        pushAction(
          s,
          player,
          '🎲',
          gainedNotes.length > 0
            ? `Dadu ${d1}+${d2}=${sum}! Hasil: ${gainedNotes.slice(0, 6).join(', ')}`
            : `Dadu ${d1}+${d2}=${sum}! Tidak ada hasil produksi kali ini.`,
        );
      }
      return { ok: true, state: s };
    }

    case 'MOVE_ROBBER': {
      if (s.phase !== 'robber') return { ok: false, error: 'Bukan fase memindahkan Perampok.' };
      if (action.hexId < 0 || action.hexId >= s.hexes.length || action.hexId === s.robberHexId) {
        return { ok: false, error: 'Pilih petak hex yang berbeda!' };
      }
      s.robberHexId = action.hexId;
      const victims = new Set<string>();
      for (const vid of s.hexes[action.hexId].vertexIds) {
        const b = s.vertices[vid].building;
        if (!b || b.ownerId === player.id) continue;
        const owner = s.players.find((x) => x.id === b.ownerId);
        if (owner && totalResources(owner.resources) > 0) victims.add(owner.id);
      }
      s.stealCandidates = Array.from(victims);
      if (s.stealCandidates.length === 1) {
        // Auto-steal when only 1 valid target exists!
        return stealResource(s, player, s.stealCandidates[0]);
      }
      if (s.stealCandidates.length > 1) {
        s.phase = 'steal';
        pushAction(s, player, '🏴‍☠️', `${player.name} memindahkan Perampok — pilih lawan untuk dicuri!`);
        return { ok: true, state: s };
      }
      s.phase = 'main';
      pushAction(s, player, '🏴‍☠️', `${player.name} memindahkan Perampok.`);
      return { ok: true, state: s };
    }

    case 'STEAL': {
      if (s.phase !== 'steal' || !s.stealCandidates.includes(action.targetId)) {
        return { ok: false, error: 'Target pencurian tidak valid.' };
      }
      return stealResource(s, player, action.targetId);
    }

    case 'BANK_TRADE': {
      if (s.phase !== 'main') return { ok: false, error: 'Hanya bisa barter di fase utama.' };
      if (action.give === action.receive) return { ok: false, error: 'Pilih resource berbeda.' };
      const rate = getPlayerTradeRate(s, player.id, action.give);
      if (player.resources[action.give] < rate) {
        return { ok: false, error: `Perlu ${rate} ${RESOURCE_META[action.give].label}.` };
      }
      player.resources[action.give] -= rate;
      player.resources[action.receive] += 1;
      pushAction(
        s,
        player,
        '⚓',
        `${player.name} barter ${rate} ${RESOURCE_META[action.give].emoji} → 1 ${RESOURCE_META[action.receive].emoji}!`,
      );
      return { ok: true, state: s };
    }

    case 'OFFER_TRADE': {
      if (s.phase !== 'main') return { ok: false, error: 'Barter hanya di fase utama.' };
      const gSum = RESOURCES.reduce((sum, r) => sum + (action.give[r] ?? 0), 0);
      const wSum = RESOURCES.reduce((sum, r) => sum + (action.want[r] ?? 0), 0);
      if (gSum <= 0 || wSum <= 0) return { ok: false, error: 'Isi tawaran memberi & meminta.' };
      if (!canAfford(player, action.give)) return { ok: false, error: 'Kartumu tidak cukup untuk ditawarkan.' };
      const responses: Record<string, 'pending' | 'accepted' | 'declined'> = {};
      for (const other of s.players) {
        if (other.id !== player.id) responses[other.id] = 'pending';
      }
      s.activeTrade = {
        id: `tr-${Date.now()}`,
        fromId: player.id,
        give: { ...action.give },
        want: { ...action.want },
        responses,
      };
      pushAction(s, player, '📣', `${player.name} menawarkan barter kepada pemain lain!`);
      return { ok: true, state: s };
    }

    case 'ACCEPT_TRADE_PARTNER': {
      if (!s.activeTrade || s.activeTrade.fromId !== player.id) return { ok: false, error: 'Tidak ada barter aktif.' };
      const partner = s.players.find((x) => x.id === action.partnerId);
      if (!partner || s.activeTrade.responses[partner.id] !== 'accepted') {
        return { ok: false, error: 'Pemain belum menyetujui tawaran.' };
      }
      if (!canAfford(player, s.activeTrade.give) || !canAfford(partner, s.activeTrade.want)) {
        return { ok: false, error: 'Resource sudah tidak mencukupi.' };
      }
      payCost(player, s.activeTrade.give);
      payCost(partner, s.activeTrade.want);
      for (const r of RESOURCES) {
        player.resources[r] += s.activeTrade.want[r] ?? 0;
        partner.resources[r] += s.activeTrade.give[r] ?? 0;
      }
      s.activeTrade = null;
      pushAction(s, player, '🤝', `${player.name} menyelesaikan barter dengan ${partner.name}!`);
      return { ok: true, state: s };
    }

    case 'CANCEL_TRADE': {
      s.activeTrade = null;
      return { ok: true, state: s };
    }

    case 'BUY_DEV': {
      if (s.phase !== 'main') return { ok: false, error: 'Beli Kartu hanya di fase utama.' };
      if (s.devDeck.length === 0) return { ok: false, error: 'Tumpukan Kartu Perkembangan habis.' };
      if (!canAfford(player, BUILDING_COSTS.dev)) return { ok: false, error: 'Perlu 1 Domba, 1 Gandum, 1 Biji.' };
      payCost(player, BUILDING_COSTS.dev);
      const card = s.devDeck.pop()!;
      player.devCards.push({ id: `dv-${s.actionSeq}-${player.devCards.length}`, type: card, boughtTurn: s.turnNumber });
      pushAction(s, player, '🃏', `${player.name} membeli 1 Kartu Perkembangan!`);
      recomputeAwardsAndVictory(s);
      return { ok: true, state: s };
    }

    case 'PLAY_DEV': {
      if (s.phase !== 'main' && s.phase !== 'roll') return { ok: false, error: 'Tidak bisa memainkan kartu sekarang.' };
      if (s.devPlayedThisTurn) return { ok: false, error: 'Maksimal 1 Kartu Perkembangan per giliran.' };
      const idx = player.devCards.findIndex((c) => c.id === action.cardId);
      if (idx < 0) return { ok: false, error: 'Kartu tidak ditemukan.' };
      const card = player.devCards[idx];
      if (card.type === 'vp') return { ok: false, error: 'Kartu Monumen otomatis dihitung saat mencapai 10 VP!' };
      if (card.boughtTurn === s.turnNumber) return { ok: false, error: 'Kartu baru dibeli — mainkan di giliran berikutnya.' };

      player.devCards.splice(idx, 1);
      s.devPlayedThisTurn = true;

      if (card.type === 'knight') {
        player.knightsPlayed += 1;
        s.phase = 'robber';
        pushAction(s, player, DEV_META.knight.emoji, `${player.name} memainkan Kesatria — pindahkan Perampok!`);
        recomputeAwardsAndVictory(s);
      } else if (card.type === 'road_building') {
        const left = Math.min(2, MAX_PIECES.roads - player.roadsPlaced);
        if (left > 0) {
          s.roadBuildingLeft = left;
          s.phase = 'road_building';
        }
        pushAction(s, player, DEV_META.road_building.emoji, `${player.name} memainkan Buka Jalan (${left} Jalan gratis)!`);
      } else if (card.type === 'year_of_plenty') {
        const r1 = action.resource ?? 'wood';
        const r2 = action.resource2 ?? r1;
        player.resources[r1] += 1;
        player.resources[r2] += 1;
        pushAction(s, player, DEV_META.year_of_plenty.emoji, `${player.name} Panen Raya: +${RESOURCE_META[r1].emoji} +${RESOURCE_META[r2].emoji}!`);
      } else if (card.type === 'monopoly') {
        const targetRes = action.resource ?? 'ore';
        let stolen = 0;
        for (const other of s.players) {
          if (other.id === player.id) continue;
          stolen += other.resources[targetRes];
          other.resources[targetRes] = 0;
        }
        player.resources[targetRes] += stolen;
        pushAction(s, player, DEV_META.monopoly.emoji, `${player.name} Monopoli ${RESOURCE_META[targetRes].label}: menyita ${stolen} kartu!`);
      }
      return { ok: true, state: s };
    }

    case 'END_TURN': {
      if (s.phase !== 'main') return { ok: false, error: 'Selesaikan aksi wajib dulu sebelum mengakhiri giliran.' };
      s.activeTrade = null;
      s.activeIdx = (s.activeIdx + 1) % s.players.length;
      s.turnNumber += 1;
      s.phase = 'roll';
      s.devPlayedThisTurn = false;
      s.dice = null;
      const nxt = s.players[s.activeIdx];
      pushAction(s, nxt, '➡️', `Giliran ${nxt.name} — lempar dadu!`);
      return { ok: true, state: s };
    }
  }
}

function stealResource(s: CatanState, thief: PlayerState, targetId: string): { ok: true; state: CatanState } {
  const victim = s.players.find((x) => x.id === targetId);
  if (victim) {
    const bag: ResourceType[] = [];
    for (const r of RESOURCES) {
      for (let i = 0; i < victim.resources[r]; i++) bag.push(r);
    }
    if (bag.length > 0) {
      const rng = mulberry32(s.seed + s.actionSeq * 31 + s.turnNumber * 7);
      const stolen = bag[Math.floor(rng() * bag.length)];
      victim.resources[stolen] -= 1;
      thief.resources[stolen] += 1;
      pushAction(s, thief, '🏴‍☠️', `${thief.name} mencuri 1 kartu dari ${victim.name}!`);
    } else {
      pushAction(s, thief, '🏴‍☠️', `${victim.name} tidak memiliki kartu untuk dicuri.`);
    }
  }
  s.stealCandidates = [];
  s.phase = 'main';
  return { ok: true, state: s };
}
