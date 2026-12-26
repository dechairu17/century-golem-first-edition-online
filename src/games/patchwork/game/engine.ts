import {
  BUTTON_TRIGGERS,
  INITIAL_LEATHER_TRIGGERS,
  LEATHER_PATCH_DEF,
  TRACK_END,
  canPlaceCells,
  countEmptySquares,
  createEmptyGrid,
  createPatchDeck,
  hasCompleted7x7,
  placePatchOnGrid,
  shuffle,
  transformCells,
} from './patches';
import type {
  PatchDef,
  PatchworkAction,
  PatchworkActionEvent,
  PatchworkLogEntry,
  PatchworkPlayerConfig,
  PatchworkPlayerState,
  PatchworkScore,
  PatchworkState,
} from './types';

export function getAvailablePatches(state: PatchworkState): Array<{ choiceIndex: 0 | 1 | 2; patch: PatchDef }> {
  const count = Math.min(3, state.ring.length);
  const out: Array<{ choiceIndex: 0 | 1 | 2; patch: PatchDef }> = [];
  for (let i = 0; i < count; i++) {
    const idx = (state.spoolIndex + i) % state.ring.length;
    out.push({ choiceIndex: i as 0 | 1 | 2, patch: state.ring[idx] });
  }
  return out;
}

export function livePatchworkScore(player: PatchworkPlayerState): number {
  const empty = countEmptySquares(player.grid);
  return player.buttons + (player.has7x7Bonus ? 7 : 0) - empty * 2;
}

export function computeScores(state: PatchworkState): PatchworkScore[] {
  const list: PatchworkScore[] = state.players.map((p) => {
    const emptySquares = countEmptySquares(p.grid);
    const bonus7x7 = p.has7x7Bonus ? 7 : 0;
    const emptyPenalty = emptySquares * 2;
    return {
      playerId: p.id,
      name: p.name,
      avatarColor: p.avatarColor,
      isBot: p.isBot,
      buttons: p.buttons,
      bonus7x7,
      emptySquares,
      emptyPenalty,
      total: p.buttons + bonus7x7 - emptyPenalty,
      rank: 0,
      reachedFinishFirst:
        p.finishedAtAction !== null &&
        (state.players[1 - p.seatIndex].finishedAtAction === null ||
          p.finishedAtAction < (state.players[1 - p.seatIndex].finishedAtAction ?? Infinity)),
    };
  });

  list.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    if (a.reachedFinishFirst !== b.reachedFinishFirst) return a.reachedFinishFirst ? -1 : 1;
    return b.buttons - a.buttons;
  });
  list.forEach((s, i) => (s.rank = i + 1));
  return list;
}

export function createInitialPatchworkState(
  configs: [PatchworkPlayerConfig, PatchworkPlayerConfig],
  gameId = `pw-${Date.now()}`,
): PatchworkState {
  const deck = createPatchDeck();
  const starter = deck[0]; // p-01 (1x2 patch)
  const rest = shuffle(deck.slice(1));
  const ring = [starter, ...rest];
  // Neutral spool sits just before index 1 (immediately clockwise after starter 1x2 patch)
  const spoolIndex = 1;

  const makePlayer = (cfg: PatchworkPlayerConfig, seatIndex: 0 | 1): PatchworkPlayerState => ({
    id: cfg.id,
    name: cfg.name,
    seatIndex,
    isBot: cfg.isBot,
    botDifficulty: cfg.botDifficulty ?? 'normal',
    avatarColor: cfg.avatarColor,
    buttons: 5,
    position: 0,
    finishedAtAction: null,
    grid: createEmptyGrid(),
    buttonIncomeTotal: 0,
    has7x7Bonus: false,
    pendingLeathers: 0,
    patchCount: 0,
    connected: true,
  });

  return {
    id: gameId,
    phase: 'playing',
    actionCount: 0,
    activeSeat: 0,
    topSeat: 0,
    ring,
    spoolIndex,
    leatherTriggers: [...INITIAL_LEATHER_TRIGGERS],
    bonus7x7Available: true,
    players: [makePlayer(configs[0], 0), makePlayer(configs[1], 1)],
    log: [
      {
        id: 1,
        playerId: 'system',
        playerName: 'Sistem',
        playerColor: '#f59e0b',
        text: `Patchwork: Halloween Edition dimulai! ${configs[0].name} mendapat giliran pertama.`,
        kind: 'system',
      },
    ],
    lastEvent: null,
    lastActionId: 1,
    scores: null,
    winnerId: null,
  };
}

function pushLog(
  state: PatchworkState,
  player: PatchworkPlayerState | null,
  text: string,
  kind: PatchworkLogEntry['kind'],
) {
  state.lastActionId += 1;
  state.log.unshift({
    id: state.lastActionId,
    playerId: player?.id ?? 'system',
    playerName: player?.name ?? 'Sistem',
    playerColor: player?.avatarColor ?? '#f59e0b',
    text,
    kind,
  });
  if (state.log.length > 60) state.log.length = 60;
}

function setLastEvent(
  state: PatchworkState,
  player: PatchworkPlayerState,
  event: Omit<PatchworkActionEvent, 'id' | 'playerId' | 'playerName' | 'playerColor' | 'isBot'>,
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

function advancePlayerToken(
  state: PatchworkState,
  player: PatchworkPlayerState,
  rawTargetPos: number,
): { steps: number; incomeGained: number; leathersGained: number } {
  const from = player.position;
  const to = Math.min(TRACK_END, rawTargetPos);
  const steps = Math.max(0, to - from);
  player.position = to;

  if (to === from) {
    return { steps: 0, incomeGained: 0, leathersGained: 0 };
  }

  // Arrived on top of this space (wins ties on next turn!)
  state.topSeat = player.seatIndex;

  if (to >= TRACK_END && player.finishedAtAction === null) {
    player.finishedAtAction = state.actionCount;
  }

  // Count crossed button income spaces
  let incomeCount = 0;
  for (const t of BUTTON_TRIGGERS) {
    if (from < t && to >= t) incomeCount += 1;
  }
  const incomeGained = incomeCount * player.buttonIncomeTotal;
  if (incomeGained > 0) {
    player.buttons += incomeGained;
    pushLog(state, player, `menerima pendapatan +${incomeGained} Mata Ajaib (${incomeCount}× ikon mata).`, 'income');
  }

  // Claim any crossed 1x1 leather patches
  let leathersGained = 0;
  const remainingTriggers: number[] = [];
  for (const lt of state.leatherTriggers) {
    if (from < lt && to >= lt) {
      leathersGained += 1;
    } else {
      remainingTriggers.push(lt);
    }
  }
  if (leathersGained > 0) {
    state.leatherTriggers = remainingTriggers;
    player.pendingLeathers += leathersGained;
  }

  return { steps, incomeGained, leathersGained };
}

function updateTurnOrFinish(state: PatchworkState) {
  const p0 = state.players[0];
  const p1 = state.players[1];

  if (p0.pendingLeathers > 0) {
    state.activeSeat = 0;
    state.phase = 'placing-leather';
    return;
  }
  if (p1.pendingLeathers > 0) {
    state.activeSeat = 1;
    state.phase = 'placing-leather';
    return;
  }

  if (p0.position >= TRACK_END && p1.position >= TRACK_END) {
    state.phase = 'finished';
    state.scores = computeScores(state);
    state.winnerId = state.scores[0]?.playerId ?? null;
    if (state.scores[0]) {
      pushLog(
        state,
        null,
        `Permainan selesai! ${state.scores[0].name} menang dengan skor ${state.scores[0].total}!`,
        'end',
      );
    }
    return;
  }

  state.phase = 'playing';
  if (p0.position < p1.position) {
    state.activeSeat = 0;
  } else if (p1.position < p0.position) {
    state.activeSeat = 1;
  } else {
    state.activeSeat = state.topSeat;
  }
}

export function applyPatchworkAction(
  prev: PatchworkState,
  action: PatchworkAction,
): { ok: true; state: PatchworkState } | { ok: false; reason: string } {
  if (prev.phase === 'finished') {
    return { ok: false, reason: 'Permainan sudah berakhir.' };
  }
  const state = structuredClone(prev);
  const active = state.players[state.activeSeat];
  const opponent = state.players[1 - state.activeSeat];
  if (active.id !== action.playerId) {
    return { ok: false, reason: 'Bukan giliranmu saat ini.' };
  }

  if (state.phase === 'placing-leather' && action.type !== 'PLACE_LEATHER') {
    return { ok: false, reason: 'Pasang Tambalan Kulit 1×1 terlebih dahulu.' };
  }
  if (state.phase === 'playing' && action.type === 'PLACE_LEATHER') {
    return { ok: false, reason: 'Tidak ada Tambalan Kulit untuk dipasang.' };
  }

  state.actionCount += 1;

  switch (action.type) {
    case 'ADVANCE': {
      const targetPos = Math.min(TRACK_END, opponent.position + 1);
      const { steps, incomeGained, leathersGained } = advancePlayerToken(state, active, targetPos);
      active.buttons += steps;
      pushLog(
        state,
        active,
        `maju ${steps} langkah di jalur waktu (+${steps} Mata Ajaib)${leathersGained > 0 ? ` & dapat ${leathersGained} Tambalan Nisan!` : '.'}`,
        'advance',
      );
      setLastEvent(state, active, {
        kind: 'advance',
        badge: 'Maju & Ambil Mata',
        steps,
        buttonsDelta: steps,
        incomeGained,
        leathersGained,
      });
      updateTurnOrFinish(state);
      return { ok: true, state };
    }

    case 'BUY_PATCH': {
      const available = getAvailablePatches(state);
      const picked = available.find((x) => x.choiceIndex === action.choiceIndex);
      if (!picked) return { ok: false, reason: 'Kain yang dipilih tidak tersedia.' };
      const patch = picked.patch;
      if (active.buttons < patch.buttonCost) {
        return { ok: false, reason: `Koin Mata tidak cukup (butuh ${patch.buttonCost}).` };
      }

      const cells = transformCells(patch.cells, action.rotation, action.flipped);
      if (!canPlaceCells(active.grid, cells, action.row, action.col)) {
        return { ok: false, reason: 'Posisi kain keluar papan atau menumpuk kain lain.' };
      }

      // Pay & stitch
      active.buttons -= patch.buttonCost;
      active.grid = placePatchOnGrid(active.grid, patch, cells, action.row, action.col);
      active.buttonIncomeTotal += patch.buttonIncome;
      active.patchCount += 1;

      // Remove patch from ring & place spool where it was
      const ringIdx = (state.spoolIndex + action.choiceIndex) % state.ring.length;
      state.ring.splice(ringIdx, 1);
      state.spoolIndex = state.ring.length > 0 ? ringIdx % state.ring.length : 0;

      // Check 7x7 bonus tile
      let got7x7 = false;
      if (state.bonus7x7Available && hasCompleted7x7(active.grid)) {
        active.has7x7Bonus = true;
        state.bonus7x7Available = false;
        got7x7 = true;
        pushLog(state, active, 'berhasil mengisi kotak 7×7 & merebut Bonus +7 poin!', 'bonus');
      }

      const { steps, incomeGained, leathersGained } = advancePlayerToken(
        state,
        active,
        active.position + patch.timeCost,
      );

      pushLog(
        state,
        active,
        `menjahit "${patch.name}" (bayar ${patch.buttonCost} Mata, maju ${steps} waktu${patch.buttonIncome > 0 ? `, +${patch.buttonIncome} ikon mata` : ''}).`,
        'buy',
      );
      setLastEvent(state, active, {
        kind: 'buy',
        badge: 'Jahit Kain',
        patchName: patch.name,
        patchColor: patch.color,
        buttonsDelta: -patch.buttonCost,
        steps,
        incomeGained,
        leathersGained,
        got7x7,
      });
      updateTurnOrFinish(state);
      return { ok: true, state };
    }

    case 'PLACE_LEATHER': {
      if (active.pendingLeathers <= 0) {
        return { ok: false, reason: 'Tidak ada Tambalan Kulit tersisa.' };
      }
      if (!canPlaceCells(active.grid, LEATHER_PATCH_DEF.cells, action.row, action.col)) {
        return { ok: false, reason: 'Petak tersebut sudah terisi atau di luar papan.' };
      }
      active.grid = placePatchOnGrid(active.grid, LEATHER_PATCH_DEF, LEATHER_PATCH_DEF.cells, action.row, action.col);
      active.pendingLeathers -= 1;

      let got7x7 = false;
      if (state.bonus7x7Available && hasCompleted7x7(active.grid)) {
        active.has7x7Bonus = true;
        state.bonus7x7Available = false;
        got7x7 = true;
        pushLog(state, active, 'berhasil mengisi kotak 7×7 & merebut Bonus +7 poin!', 'bonus');
      }

      pushLog(state, active, `memasang Tambalan Nisan 1×1 di (${action.row + 1}, ${action.col + 1}).`, 'leather');
      setLastEvent(state, active, {
        kind: 'leather',
        badge: 'Tambalan Nisan 1×1',
        patchName: LEATHER_PATCH_DEF.name,
        patchColor: LEATHER_PATCH_DEF.color,
        got7x7,
      });
      updateTurnOrFinish(state);
      return { ok: true, state };
    }
  }
}
