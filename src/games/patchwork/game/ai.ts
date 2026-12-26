import {
  BUTTON_TRIGGERS,
  GRID_SIZE,
  TRACK_END,
  canPlaceCells,
  getUniqueOrientations,
  hasCompleted7x7,
  placePatchOnGrid,
} from './patches';
import { getAvailablePatches } from './engine';
import type { GridCell, PatchDef, PatchworkAction, PatchworkPlayerState, PatchworkState } from './types';

function countIsolatedEmpty(grid: Array<Array<GridCell | null>>): number {
  let iso = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] !== null) continue;
      let filledAdj = 0;
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= GRID_SIZE || nc >= GRID_SIZE || grid[nr][nc] !== null) {
          filledAdj++;
        }
      }
      if (filledAdj === 4) iso += 1;
    }
  }
  return iso;
}

function neighborTouchScore(grid: Array<Array<GridCell | null>>, cells: Array<[number, number]>, row: number, col: number): number {
  let touch = 0;
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of cells) {
    const r = row + dr;
    const c = col + dc;
    for (const [yr, xc] of dirs) {
      const nr = r + yr;
      const nc = c + xc;
      if (nr < 0 || nc < 0 || nr >= GRID_SIZE || nc >= GRID_SIZE || grid[nr][nc] !== null) {
        touch += 1;
      }
    }
  }
  return touch;
}

function remainingIncomeTriggers(pos: number): number {
  let cnt = 0;
  for (const t of BUTTON_TRIGGERS) {
    if (pos < t) cnt++;
  }
  return cnt;
}

function findBestPlacement(
  grid: Array<Array<GridCell | null>>,
  patch: PatchDef,
  bonus7x7Available: boolean,
): { rotation: 0 | 1 | 2 | 3; flipped: boolean; row: number; col: number; quality: number } | null {
  const orientations = getUniqueOrientations(patch.cells);
  let best: { rotation: 0 | 1 | 2 | 3; flipped: boolean; row: number; col: number; quality: number } | null = null;
  const baseIso = countIsolatedEmpty(grid);

  for (const ori of orientations) {
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (!canPlaceCells(grid, ori.cells, r, c)) continue;
        const touch = neighborTouchScore(grid, ori.cells, r, c);
        const testGrid = placePatchOnGrid(grid, patch, ori.cells, r, c);
        const isoDelta = countIsolatedEmpty(testGrid) - baseIso;
        const bonus7 = bonus7x7Available && hasCompleted7x7(testGrid) ? 18 : 0;
        const quality = touch * 0.65 - isoDelta * 2.8 + bonus7 - (r + c) * 0.04;
        if (!best || quality > best.quality) {
          best = { rotation: ori.rotation, flipped: ori.flipped, row: r, col: c, quality };
        }
      }
    }
  }
  return best;
}

export function choosePatchworkBotAction(
  state: PatchworkState,
  player: PatchworkPlayerState,
): PatchworkAction {
  if (state.phase === 'placing-leather') {
    // Prefer filling an isolated hole first, otherwise highest-touch cell
    let bestRow = 0;
    let bestCol = 0;
    let bestScore = -Infinity;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (player.grid[r][c] !== null) continue;
        const touch = neighborTouchScore(player.grid, [[0, 0]], r, c);
        const s = touch * 2.5 - (r + c) * 0.03;
        if (s > bestScore) {
          bestScore = s;
          bestRow = r;
          bestCol = c;
        }
      }
    }
    return { type: 'PLACE_LEATHER', playerId: player.id, row: bestRow, col: bestCol };
  }

  const opponent = state.players[1 - player.seatIndex];
  const diff = player.botDifficulty;
  const remTriggers = remainingIncomeTriggers(player.position);
  const candidates: Array<{ action: PatchworkAction; score: number }> = [];

  // Advance option
  const targetPos = Math.min(TRACK_END, opponent.position + 1);
  const steps = Math.max(0, targetPos - player.position);
  let advanceIncome = 0;
  for (const t of BUTTON_TRIGGERS) {
    if (player.position < t && targetPos >= t) advanceIncome += player.buttonIncomeTotal;
  }
  let advanceLeather = 0;
  for (const lt of state.leatherTriggers) {
    if (player.position < lt && targetPos >= lt) advanceLeather += 1;
  }
  candidates.push({
    action: { type: 'ADVANCE', playerId: player.id },
    score: steps * 1.15 + advanceIncome * 1.1 + advanceLeather * 4.2,
  });

  // Buy patch options
  const available = getAvailablePatches(state);
  for (const { choiceIndex, patch } of available) {
    if (player.buttons < patch.buttonCost) continue;
    const placement = findBestPlacement(player.grid, patch, state.bonus7x7Available);
    if (!placement) continue;

    const newPos = Math.min(TRACK_END, player.position + patch.timeCost);
    let leatherHit = 0;
    for (const lt of state.leatherTriggers) {
      if (player.position < lt && newPos >= lt) leatherHit += 1;
    }
    const extraTurnBonus = newPos < opponent.position ? 3.5 : newPos === opponent.position ? 2.0 : 0;
    const incomeValue = patch.buttonIncome * remTriggers * 0.95;
    const squareValue = patch.cells.length * 2.15;
    const netValue =
      squareValue +
      incomeValue +
      leatherHit * 3.8 +
      extraTurnBonus +
      placement.quality * 0.35 -
      patch.buttonCost * 1.0 -
      patch.timeCost * 0.8;

    candidates.push({
      action: {
        type: 'BUY_PATCH',
        playerId: player.id,
        choiceIndex,
        rotation: placement.rotation,
        flipped: placement.flipped,
        row: placement.row,
        col: placement.col,
      },
      score: netValue,
    });
  }

  candidates.sort((a, b) => b.score - a.score);

  if (diff === 'easy') {
    const k = Math.min(candidates.length, 3);
    return candidates[Math.floor(Math.random() * k)].action;
  }
  if (diff === 'normal') {
    if (candidates.length > 1 && Math.random() < 0.25 && candidates[0].score - candidates[1].score < 3.5) {
      return candidates[1].action;
    }
    return candidates[0].action;
  }
  return candidates[0].action;
}
