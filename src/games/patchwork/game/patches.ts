import type { Cell, GridCell, PatchDef } from './types';

export const GRID_SIZE = 9;
export const TRACK_END = 53;
export const BUTTON_TRIGGERS: readonly number[] = [5, 11, 17, 23, 29, 35, 41, 47, 53];
export const INITIAL_LEATHER_TRIGGERS: readonly number[] = [20, 26, 32, 38, 44];

export function normalizeCells(cells: Cell[]): Cell[] {
  let minR = Infinity;
  let minC = Infinity;
  for (const [r, c] of cells) {
    if (r < minR) minR = r;
    if (c < minC) minC = c;
  }
  const shifted = cells.map(([r, c]) => [r - minR, c - minC] as Cell);
  shifted.sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] - b[1]));
  return shifted;
}

export function transformCells(cells: Cell[], rotation: 0 | 1 | 2 | 3, flipped: boolean): Cell[] {
  let cur: Cell[] = cells.map(([r, c]) => [r, flipped ? -c : c]);
  for (let i = 0; i < rotation; i++) {
    cur = cur.map(([r, c]) => [c, -r]);
  }
  return normalizeCells(cur);
}

export function getShapeBounds(cells: Cell[]): { rows: number; cols: number } {
  let maxR = 0;
  let maxC = 0;
  for (const [r, c] of cells) {
    if (r > maxR) maxR = r;
    if (c > maxC) maxC = c;
  }
  return { rows: maxR + 1, cols: maxC + 1 };
}

export function shapeSignature(cells: Cell[]): string {
  return normalizeCells(cells)
    .map(([r, c]) => `${r},${c}`)
    .join('|');
}

export function getUniqueOrientations(
  cells: Cell[],
): Array<{ rotation: 0 | 1 | 2 | 3; flipped: boolean; cells: Cell[] }> {
  const seen = new Set<string>();
  const out: Array<{ rotation: 0 | 1 | 2 | 3; flipped: boolean; cells: Cell[] }> = [];
  for (const flipped of [false, true]) {
    for (const rotation of [0, 1, 2, 3] as const) {
      const t = transformCells(cells, rotation, flipped);
      const sig = shapeSignature(t);
      if (!seen.has(sig)) {
        seen.add(sig);
        out.push({ rotation, flipped, cells: t });
      }
    }
  }
  return out;
}

export function createEmptyGrid(): Array<Array<GridCell | null>> {
  return Array.from({ length: GRID_SIZE }, () => Array.from({ length: GRID_SIZE }, () => null));
}

export function canPlaceCells(
  grid: Array<Array<GridCell | null>>,
  cells: Cell[],
  row: number,
  col: number,
): boolean {
  for (const [dr, dc] of cells) {
    const r = row + dr;
    const c = col + dc;
    if (r < 0 || c < 0 || r >= GRID_SIZE || c >= GRID_SIZE) return false;
    if (grid[r][c] !== null) return false;
  }
  return true;
}

export function placePatchOnGrid(
  grid: Array<Array<GridCell | null>>,
  patch: PatchDef,
  cells: Cell[],
  row: number,
  col: number,
): Array<Array<GridCell | null>> {
  const next = grid.map((r) => [...r]);
  for (const [dr, dc] of cells) {
    next[row + dr][col + dc] = {
      patchId: patch.id,
      color: patch.color,
      accent: patch.accent,
      pattern: patch.pattern,
      isLeather: patch.isLeather,
    };
  }
  return next;
}

export function countEmptySquares(grid: Array<Array<GridCell | null>>): number {
  let empty = 0;
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c] === null) empty += 1;
    }
  }
  return empty;
}

export function hasCompleted7x7(grid: Array<Array<GridCell | null>>): boolean {
  for (let sr = 0; sr <= GRID_SIZE - 7; sr++) {
    for (let sc = 0; sc <= GRID_SIZE - 7; sc++) {
      let full = true;
      for (let r = sr; r < sr + 7 && full; r++) {
        for (let c = sc; c < sc + 7; c++) {
          if (grid[r][c] === null) {
            full = false;
            break;
          }
        }
      }
      if (full) return true;
    }
  }
  return false;
}

export const LEATHER_PATCH_DEF: PatchDef = {
  id: 'leather-1x1',
  name: 'Tambalan Nisan',
  cells: [[0, 0]],
  buttonCost: 0,
  timeCost: 0,
  buttonIncome: 0,
  color: '#3b0764',
  accent: '#fde047',
  pattern: 'quilt',
  isLeather: true,
};

/**
 * 33 balanced polyomino fabric patches themed for Patchwork: Halloween Edition!
 * Playful whimsical palette: pumpkin orange, royal purple, lime green, golden amber, spooky teal.
 */
export function createPatchDeck(): PatchDef[] {
  return [
    // Starter 1x2 patch (spool starts immediately clockwise after this!)
    {
      id: 'p-01', name: 'Pita Labu', isSmallStarter: true,
      cells: [[0, 0], [0, 1]], buttonCost: 2, timeCost: 1, buttonIncome: 0,
      color: '#f97316', accent: '#fed7aa', pattern: 'stripes',
    },
    // Small 3-square patches
    {
      id: 'p-02', name: 'Permen Jagung',
      cells: [[0, 0], [1, 0], [1, 1]], buttonCost: 1, timeCost: 3, buttonIncome: 0,
      color: '#f59e0b', accent: '#fef3c7', pattern: 'dots',
    },
    {
      id: 'p-03', name: 'Ramuan Limau',
      cells: [[0, 0], [1, 0], [1, 1]], buttonCost: 3, timeCost: 1, buttonIncome: 0,
      color: '#84cc16', accent: '#ecfccb', pattern: 'plaid',
    },
    {
      id: 'p-04', name: 'Strip Hantu',
      cells: [[0, 0], [0, 1], [0, 2]], buttonCost: 2, timeCost: 2, buttonIncome: 0,
      color: '#9333ea', accent: '#f3e8ff', pattern: 'stripes',
    },
    // 4-square patches
    {
      id: 'p-05', name: 'Kotak Lentera',
      cells: [[0, 0], [0, 1], [1, 0], [1, 1]], buttonCost: 6, timeCost: 5, buttonIncome: 2,
      color: '#ea580c', accent: '#ffedd5', pattern: 'check',
    },
    {
      id: 'p-06', name: 'Jubah Malam',
      cells: [[0, 0], [0, 1], [0, 2], [0, 3]], buttonCost: 3, timeCost: 3, buttonIncome: 1,
      color: '#581c87', accent: '#e9d5ff', pattern: 'denim',
    },
    {
      id: 'p-07', name: 'Sapu Penyihir',
      cells: [[0, 0], [1, 0], [2, 0], [2, 1]], buttonCost: 4, timeCost: 2, buttonIncome: 1,
      color: '#7c3aed', accent: '#ddd6fe', pattern: 'floral',
    },
    {
      id: 'p-08', name: 'Kelelawar Ceria',
      cells: [[0, 0], [1, 0], [2, 0], [2, 1]], buttonCost: 4, timeCost: 6, buttonIncome: 2,
      color: '#be185d', accent: '#fce7f3', pattern: 'dots',
    },
    {
      id: 'p-09', name: 'Daun Racun',
      cells: [[0, 0], [0, 1], [0, 2], [1, 1]], buttonCost: 2, timeCost: 2, buttonIncome: 0,
      color: '#65a30d', accent: '#d9f99d', pattern: 'plaid',
    },
    {
      id: 'p-10', name: 'Jaring Ungu',
      cells: [[0, 1], [0, 2], [1, 0], [1, 1]], buttonCost: 3, timeCost: 2, buttonIncome: 1,
      color: '#a855f7', accent: '#f3e8ff', pattern: 'check',
    },
    {
      id: 'p-11', name: 'Senja Labu',
      cells: [[0, 0], [0, 1], [1, 1], [1, 2]], buttonCost: 7, timeCost: 6, buttonIncome: 3,
      color: '#f97316', accent: '#fde68a', pattern: 'stripes',
    },
    // 5-square patches
    {
      id: 'p-12', name: 'Topi Penyihir',
      cells: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 1]], buttonCost: 5, timeCost: 4, buttonIncome: 2,
      color: '#6d28d9', accent: '#ede9fe', pattern: 'quilt',
    },
    {
      id: 'p-13', name: 'Kuali Hijau',
      cells: [[0, 0], [0, 2], [1, 0], [1, 1], [1, 2]], buttonCost: 1, timeCost: 2, buttonIncome: 0,
      color: '#10b981', accent: '#d1fae5', pattern: 'dots',
    },
    {
      id: 'p-14', name: 'Lampu Jack',
      cells: [[0, 0], [0, 1], [0, 2], [1, 1], [2, 1]], buttonCost: 7, timeCost: 2, buttonIncome: 2,
      color: '#ea580c', accent: '#fef08a', pattern: 'plaid',
    },
    {
      id: 'p-15', name: 'Sayap Senja',
      cells: [[0, 0], [0, 1], [1, 1], [2, 1], [2, 2]], buttonCost: 2, timeCost: 1, buttonIncome: 0,
      color: '#c026d3', accent: '#fae8ff', pattern: 'floral',
    },
    {
      id: 'p-16', name: 'Tudung Misteri',
      cells: [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], buttonCost: 5, timeCost: 3, buttonIncome: 1,
      color: '#4338ca', accent: '#e0e7ff', pattern: 'denim',
    },
    {
      id: 'p-17', name: 'Permen Emas',
      cells: [[0, 0], [0, 1], [1, 0], [1, 1], [1, 2]], buttonCost: 2, timeCost: 2, buttonIncome: 0,
      color: '#eab308', accent: '#fef9c3', pattern: 'dots',
    },
    {
      id: 'p-18', name: 'Bulan Panen',
      cells: [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0]], buttonCost: 8, timeCost: 6, buttonIncome: 3,
      color: '#d97706', accent: '#fef08a', pattern: 'check',
    },
    {
      id: 'p-19', name: 'Tangga Goblin',
      cells: [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2]], buttonCost: 10, timeCost: 4, buttonIncome: 3,
      color: '#84cc16', accent: '#ecfccb', pattern: 'quilt',
    },
    {
      id: 'p-20', name: 'Pita Laba-Laba',
      cells: [[0, 0], [1, 0], [2, 0], [3, 0], [3, 1]], buttonCost: 10, timeCost: 3, buttonIncome: 2,
      color: '#312e81', accent: '#c7d2fe', pattern: 'stripes',
    },
    {
      id: 'p-21', name: 'Selendang Mawar',
      cells: [[0, 0], [0, 1], [1, 1], [1, 2], [1, 3]], buttonCost: 2, timeCost: 3, buttonIncome: 1,
      color: '#e11d48', accent: '#ffe4e6', pattern: 'floral',
    },
    {
      id: 'p-22', name: 'Gerbang Kabut',
      cells: [[0, 0], [0, 1], [0, 2], [0, 3], [1, 2]], buttonCost: 3, timeCost: 4, buttonIncome: 1,
      color: '#4c1d95', accent: '#ddd6fe', pattern: 'denim',
    },
    {
      id: 'p-23', name: 'Ranting Hantu',
      cells: [[0, 0], [1, 0], [1, 1], [1, 2], [2, 0]], buttonCost: 4, timeCost: 2, buttonIncome: 0,
      color: '#65a30d', accent: '#ecfccb', pattern: 'plaid',
    },
    {
      id: 'p-24', name: 'Lilin Oranye',
      cells: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], buttonCost: 7, timeCost: 1, buttonIncome: 1,
      color: '#f97316', accent: '#fde68a', pattern: 'stripes',
    },
    // 6-to-8 square hero patches
    {
      id: 'p-25', name: 'Selimut Boo',
      cells: [[0, 0], [0, 1], [1, 0], [1, 1], [1, 2], [2, 1]], buttonCost: 1, timeCost: 4, buttonIncome: 1,
      color: '#ec4899', accent: '#fbcfe8', pattern: 'quilt',
    },
    {
      id: 'p-26', name: 'Makam Lumut',
      cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 2], [2, 0]], buttonCost: 3, timeCost: 6, buttonIncome: 2,
      color: '#059669', accent: '#a7f3d0', pattern: 'check',
    },
    {
      id: 'p-27', name: 'Renda Kelelawar',
      cells: [[0, 1], [1, 0], [1, 1], [1, 2], [2, 0], [2, 2]], buttonCost: 1, timeCost: 5, buttonIncome: 1,
      color: '#7e22ce', accent: '#e9d5ff', pattern: 'dots',
    },
    {
      id: 'p-28', name: 'Taman Labu',
      cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]], buttonCost: 7, timeCost: 4, buttonIncome: 2,
      color: '#ea580c', accent: '#ffedd5', pattern: 'floral',
    },
    {
      id: 'p-29', name: 'Kabut Indigo',
      cells: [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [1, 3]], buttonCost: 4, timeCost: 2, buttonIncome: 0,
      color: '#4f46e5', accent: '#e0e7ff', pattern: 'denim',
    },
    {
      id: 'p-30', name: 'Hati Penyihir',
      cells: [[0, 0], [0, 1], [1, 1], [1, 2], [2, 0], [2, 1]], buttonCost: 5, timeCost: 5, buttonIncome: 2,
      color: '#be185d', accent: '#fecdd3', pattern: 'quilt',
    },
    {
      id: 'p-31', name: 'Jembatan Emas',
      cells: [[0, 0], [0, 3], [1, 0], [1, 1], [1, 2], [1, 3], [2, 0]], buttonCost: 2, timeCost: 3, buttonIncome: 0,
      color: '#f59e0b', accent: '#fde68a', pattern: 'plaid',
    },
    {
      id: 'p-32', name: 'Kastil Twilight',
      cells: [[0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [1, 3], [2, 1]], buttonCost: 5, timeCost: 3, buttonIncome: 1,
      color: '#6d28d9', accent: '#ddd6fe', pattern: 'check',
    },
    {
      id: 'p-33', name: 'Labu Raksasa',
      cells: [[0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [1, 3], [2, 1], [2, 2]], buttonCost: 5, timeCost: 3, buttonIncome: 1,
      color: '#f97316', accent: '#fef08a', pattern: 'quilt',
    },
  ];
}

export function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
