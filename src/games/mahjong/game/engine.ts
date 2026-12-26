import {
  WINDS,
  createMahjongDeck,
  getAnKongOptions,
  getBuKongOptions,
  getChowOptions,
  isWinningHand,
  scoreWinningHand,
  shuffle,
  sortHand,
} from './tiles';
import type {
  MahjongAction,
  MahjongActionEvent,
  MahjongLogEntry,
  MahjongPlayerConfig,
  MahjongPlayerState,
  MahjongState,
  PendingClaimOffer,
  TileDef,
} from './types';

export function createInitialMahjongState(
  configs: [MahjongPlayerConfig, MahjongPlayerConfig, MahjongPlayerConfig, MahjongPlayerConfig],
  prevScores: number[] = [0, 0, 0, 0],
  roundNumber = 1,
  dealerSeat = 0,
  gameId = `mj-${Date.now()}`,
): MahjongState {
  const wall = shuffle(createMahjongDeck());

  const players = configs.map((cfg, seatIndex) => {
    const dealCount = seatIndex === dealerSeat ? 14 : 13;
    const hand = sortHand(wall.splice(0, dealCount));
    const wind = WINDS[(seatIndex - dealerSeat + 4) % 4];
    return {
      id: cfg.id,
      name: cfg.name,
      seatIndex,
      wind,
      isBot: cfg.isBot,
      botDifficulty: cfg.botDifficulty ?? 'normal',
      avatarColor: cfg.avatarColor,
      hand,
      melds: [],
      discards: [],
      score: prevScores[seatIndex] ?? 0,
      connected: true,
    } as MahjongPlayerState;
  }) as [MahjongPlayerState, MahjongPlayerState, MahjongPlayerState, MahjongPlayerState];

  return {
    id: gameId,
    phase: 'playing',
    roundNumber,
    dealerSeat,
    activeSeat: dealerSeat,
    wall,
    lastDrawnTileId: players[dealerSeat].hand[players[dealerSeat].hand.length - 1]?.id ?? null,
    lastDiscard: null,
    pendingClaims: [],
    winSummary: null,
    players,
    log: [
      {
        id: 1,
        playerName: 'Sistem',
        playerColor: '#10b981',
        text: `Ronde ${roundNumber} dimulai! ${players[dealerSeat].name} (Bandar / Timur) melangkah pertama dengan 14 ubin.`,
        kind: 'system',
      },
    ],
    lastEvent: null,
    lastActionId: 1,
  };
}

function pushLog(state: MahjongState, player: MahjongPlayerState | null, text: string, kind: MahjongLogEntry['kind']) {
  state.lastActionId += 1;
  state.log.unshift({
    id: state.lastActionId,
    playerName: player?.name ?? 'Sistem',
    playerColor: player?.avatarColor ?? '#10b981',
    text,
    kind,
  });
  if (state.log.length > 60) state.log.length = 60;
}

function setEvent(
  state: MahjongState,
  player: MahjongPlayerState,
  event: Omit<MahjongActionEvent, 'id' | 'playerId' | 'playerName' | 'playerColor' | 'isBot'>,
) {
  state.lastEvent = {
    id: state.lastActionId,
    playerId: player.id,
    playerName: player.name,
    playerColor: player.avatarColor,
    isBot: player.isBot,
    ...event,
  };
}

function drawTileForSeat(state: MahjongState, seatIndex: number): boolean {
  if (state.wall.length === 0) {
    state.phase = 'finished';
    state.winSummary = null;
    pushLog(state, null, 'Tembok ubin habis! Ronde berakhir seri (Huang Zhuang).', 'system');
    setEvent(state, state.players[seatIndex], {
      kind: 'round-draw',
      badge: 'Ronde Seri!',
      note: 'Tembok ubin habis — tidak ada pemenang ronde ini.',
    });
    return false;
  }
  const tile = state.wall.pop()!;
  const p = state.players[seatIndex];
  p.hand = sortHand([...p.hand, tile]);
  state.activeSeat = seatIndex;
  state.lastDrawnTileId = tile.id;
  state.phase = 'playing';
  return true;
}

function removeByKey(hand: TileDef[], key: string, count: number): TileDef[] {
  const removed: TileDef[] = [];
  const keep: TileDef[] = [];
  for (const t of hand) {
    if (removed.length < count && t.key === key) removed.push(t);
    else keep.push(t);
  }
  hand.length = 0;
  hand.push(...keep);
  return removed;
}

function buildPendingClaims(state: MahjongState, discardSeat: number, tile: TileDef): PendingClaimOffer[] {
  const offers: PendingClaimOffer[] = [];
  const nextSeat = (discardSeat + 1) % 4;
  for (let offset = 1; offset <= 3; offset++) {
    const seatIndex = (discardSeat + offset) % 4;
    const p = state.players[seatIndex];
    const canHu = isWinningHand([...p.hand, tile], p.melds);
    const sameCount = p.hand.filter((t) => t.key === tile.key).length;
    const canKong = sameCount >= 3;
    const canPung = sameCount >= 2;
    const chowOptions = seatIndex === nextSeat ? getChowOptions(p.hand, tile) : [];
    if (canHu || canKong || canPung || chowOptions.length > 0) {
      offers.push({
        seatIndex,
        canHu,
        canKong,
        canPung,
        chowOptions,
        responded: false,
      });
    }
  }
  return offers;
}

function resolveClaims(state: MahjongState) {
  const discard = state.lastDiscard;
  if (!discard) return;
  const offers = state.pendingClaims;
  const allDone = offers.every((o) => o.responded);
  if (!allDone) return;

  // Priority: HU > KONG/PUNG > CHOW
  const huOffer = offers.find((o) => o.choice === 'hu');
  if (huOffer) {
    const winner = state.players[huOffer.seatIndex];
    const loser = state.players[discard.seatIndex];
    loser.discards.pop();
    winner.hand = sortHand([...winner.hand, discard.tile]);
    const scored = scoreWinningHand(winner.hand, winner.melds, winner.wind, false);
    winner.score += scored.points;
    loser.score -= scored.points;
    state.phase = 'finished';
    state.pendingClaims = [];
    state.winSummary = {
      winnerSeat: winner.seatIndex,
      winnerName: winner.name,
      isSelfDraw: false,
      fromSeat: loser.seatIndex,
      winningTile: discard.tile,
      fan: scored.fan,
      fanBreakdown: scored.breakdown,
      pointsWon: scored.points,
    };
    pushLog(state, winner, `HU! Menang ${scored.fan} Fan (+${scored.points} poin) dari ${loser.name}!`, 'win');
    setEvent(state, winner, {
      kind: 'hu',
      badge: `HU! ${scored.fan} Fan (+${scored.points})`,
      tiles: [discard.tile],
      note: `Menang dari buangan ${loser.name}`,
    });
    return;
  }

  const kongOffer = offers.find((o) => o.choice === 'kong');
  if (kongOffer) {
    const p = state.players[kongOffer.seatIndex];
    const loser = state.players[discard.seatIndex];
    loser.discards.pop();
    const taken = removeByKey(p.hand, discard.tile.key, 3);
    p.melds.push({ kind: 'kong', tiles: [...taken, discard.tile], fromSeat: discard.seatIndex });
    state.pendingClaims = [];
    state.lastDiscard = null;
    pushLog(state, p, `KONG ${discard.tile.label}!`, 'claim');
    setEvent(state, p, { kind: 'kong', badge: 'KONG!', tiles: [...taken, discard.tile] });
    drawTileForSeat(state, p.seatIndex);
    return;
  }

  const pungOffer = offers.find((o) => o.choice === 'pung');
  if (pungOffer) {
    const p = state.players[pungOffer.seatIndex];
    const loser = state.players[discard.seatIndex];
    loser.discards.pop();
    const taken = removeByKey(p.hand, discard.tile.key, 2);
    p.melds.push({ kind: 'pung', tiles: [...taken, discard.tile], fromSeat: discard.seatIndex });
    state.pendingClaims = [];
    state.lastDiscard = null;
    state.activeSeat = p.seatIndex;
    state.lastDrawnTileId = null;
    state.phase = 'playing';
    pushLog(state, p, `PUNG ${discard.tile.label}!`, 'claim');
    setEvent(state, p, { kind: 'pung', badge: 'PUNG!', tiles: [...taken, discard.tile] });
    return;
  }

  const chowOffer = offers.find((o) => o.choice === 'chow' && o.chowKeys);
  if (chowOffer && chowOffer.chowKeys) {
    const p = state.players[chowOffer.seatIndex];
    const loser = state.players[discard.seatIndex];
    loser.discards.pop();
    const t1 = removeByKey(p.hand, chowOffer.chowKeys[0], 1)[0];
    const t2 = removeByKey(p.hand, chowOffer.chowKeys[1], 1)[0];
    if (t1 && t2) {
      const meldTiles = sortHand([t1, t2, discard.tile]);
      p.melds.push({ kind: 'chow', tiles: meldTiles, fromSeat: discard.seatIndex });
      state.pendingClaims = [];
      state.lastDiscard = null;
      state.activeSeat = p.seatIndex;
      state.lastDrawnTileId = null;
      state.phase = 'playing';
      pushLog(state, p, `CHOW (${meldTiles.map((x) => x.label).join(', ')})!`, 'claim');
      setEvent(state, p, { kind: 'chow', badge: 'CHOW!', tiles: meldTiles });
      return;
    }
  }

  // Everyone passed -> next player draws
  const nextSeat = (discard.seatIndex + 1) % 4;
  state.pendingClaims = [];
  state.lastDiscard = null;
  drawTileForSeat(state, nextSeat);
}

export function applyMahjongAction(
  prev: MahjongState,
  action: MahjongAction,
): { ok: true; state: MahjongState } | { ok: false; reason: string } {
  if (prev.phase === 'finished') return { ok: false, reason: 'Ronde sudah berakhir.' };
  const state = structuredClone(prev);

  if (state.phase === 'playing') {
    const active = state.players[state.activeSeat];
    if (active.id !== action.playerId) return { ok: false, reason: 'Bukan giliranmu.' };

    if (action.type === 'SELF_HU') {
      if (!isWinningHand(active.hand, active.melds)) {
        return { ok: false, reason: 'Susunan ubin belum menang.' };
      }
      const scored = scoreWinningHand(active.hand, active.melds, active.wind, true);
      const totalGain = scored.points * 3;
      for (const other of state.players) {
        if (other.seatIndex !== active.seatIndex) other.score -= scored.points;
      }
      active.score += totalGain;
      const winTile = active.hand.find((t) => t.id === state.lastDrawnTileId) ?? active.hand[active.hand.length - 1];
      state.phase = 'finished';
      state.winSummary = {
        winnerSeat: active.seatIndex,
        winnerName: active.name,
        isSelfDraw: true,
        winningTile: winTile,
        fan: scored.fan,
        fanBreakdown: scored.breakdown,
        pointsWon: totalGain,
      };
      pushLog(state, active, `TSUMO / HU! Menang ${scored.fan} Fan (+${totalGain} poin)!`, 'win');
      setEvent(state, active, {
        kind: 'hu',
        badge: `TSUMO! ${scored.fan} Fan (+${totalGain})`,
        tiles: [winTile],
        note: 'Menang dari ambil ubin sendiri!',
      });
      return { ok: true, state };
    }

    if (action.type === 'AN_KONG') {
      const opts = getAnKongOptions(active.hand);
      if (!opts.includes(action.tileKey)) return { ok: false, reason: 'Tidak punya 4 ubin identik.' };
      const taken = removeByKey(active.hand, action.tileKey, 4);
      active.melds.push({ kind: 'an-kong', tiles: taken });
      pushLog(state, active, `AN-KONG ${taken[0].label}!`, 'claim');
      setEvent(state, active, { kind: 'kong', badge: 'AN-KONG!', tiles: taken });
      drawTileForSeat(state, active.seatIndex);
      return { ok: true, state };
    }

    if (action.type === 'BU_KONG') {
      const opts = getBuKongOptions(active.hand, active.melds);
      const tile = opts.find((t) => t.id === action.tileId);
      if (!tile) return { ok: false, reason: 'Ubin tidak cocok dengan Pung yang ada.' };
      const idx = active.hand.findIndex((t) => t.id === tile.id);
      active.hand.splice(idx, 1);
      const meld = active.melds.find((m) => m.kind === 'pung' && m.tiles[0].key === tile.key)!;
      meld.kind = 'kong';
      meld.tiles.push(tile);
      pushLog(state, active, `BU-KONG ${tile.label}!`, 'claim');
      setEvent(state, active, { kind: 'kong', badge: 'BU-KONG!', tiles: [...meld.tiles] });
      drawTileForSeat(state, active.seatIndex);
      return { ok: true, state };
    }

    if (action.type === 'DISCARD') {
      const idx = active.hand.findIndex((t) => t.id === action.tileId);
      if (idx === -1) return { ok: false, reason: 'Ubin tidak ditemukan di tangan.' };
      const [tile] = active.hand.splice(idx, 1);
      active.hand = sortHand(active.hand);
      active.discards.push(tile);
      state.lastDiscard = { seatIndex: active.seatIndex, tile };
      state.lastDrawnTileId = null;
      pushLog(state, active, `membuang ${tile.label}.`, 'play');
      setEvent(state, active, { kind: 'discard', badge: 'Buang Ubin', tiles: [tile] });

      const offers = buildPendingClaims(state, active.seatIndex, tile);
      if (offers.length > 0) {
        state.pendingClaims = offers;
        state.phase = 'claiming';
      } else {
        drawTileForSeat(state, (active.seatIndex + 1) % 4);
      }
      return { ok: true, state };
    }

    return { ok: false, reason: 'Aksi tidak valid di fase bermain.' };
  }

  // Claiming phase
  if (state.phase === 'claiming' && action.type === 'CLAIM_RESPONSE') {
    const player = state.players.find((p) => p.id === action.playerId);
    if (!player) return { ok: false, reason: 'Pemain tidak ditemukan.' };
    const offer = state.pendingClaims.find((o) => o.seatIndex === player.seatIndex);
    if (!offer || offer.responded) return { ok: false, reason: 'Tidak ada klaim aktif untukmu.' };

    if (action.choice === 'hu' && !offer.canHu) return { ok: false, reason: 'Tidak bisa HU.' };
    if (action.choice === 'kong' && !offer.canKong) return { ok: false, reason: 'Tidak bisa Kong.' };
    if (action.choice === 'pung' && !offer.canPung) return { ok: false, reason: 'Tidak bisa Pung.' };
    if (action.choice === 'chow') {
      const valid = offer.chowOptions.some(
        (pair) => action.chowKeys && pair[0] === action.chowKeys[0] && pair[1] === action.chowKeys[1],
      );
      if (!valid) return { ok: false, reason: 'Pilihan Chow tidak valid.' };
    }

    offer.responded = true;
    offer.choice = action.choice;
    offer.chowKeys = action.chowKeys;
    resolveClaims(state);
    return { ok: true, state };
  }

  return { ok: false, reason: 'Aksi tidak sesuai fase permainan.' };
}
