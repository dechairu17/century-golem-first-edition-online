export function eyeballSvg(size = 20): string {
  return `<svg class="pw-svg-icon" width="${size}" height="${size}" viewBox="0 0 32 32" aria-label="Bola Mata">
    <circle cx="16" cy="16" r="14.5" fill="#f8fafc" stroke="#334155" stroke-width="1.8"/>
    <path d="M4,12 Q8,13 10,16 M28,12 Q24,13 22,16 M6,22 Q9,20 11,19 M26,22 Q23,20 21,19" stroke="#ef4444" stroke-width="1.1" fill="none" stroke-linecap="round" opacity="0.65"/>
    <circle cx="16" cy="16" r="7.2" fill="#4f46e5" stroke="#1e1b4b" stroke-width="1.2"/>
    <circle cx="16" cy="16" r="4.0" fill="#0f172a"/>
    <circle cx="13.5" cy="13.5" r="2.1" fill="#ffffff"/>
    <circle cx="18.2" cy="17.8" r="1.0" fill="rgba(255,255,255,0.75)"/>
  </svg>`;
}

export function goldenPumpkinSvg(size = 20): string {
  return `<svg class="pw-svg-icon" width="${size}" height="${size}" viewBox="0 0 32 32" aria-label="Tambalan Labu Emas 1x1">
    <path d="M16,4 C16,2 19,2 19.5,5" stroke="#78350f" stroke-width="2.4" stroke-linecap="round" fill="none"/>
    <ellipse cx="11" cy="18" rx="6.5" ry="9" fill="#d97706" stroke="#78350f" stroke-width="1.2"/>
    <ellipse cx="21" cy="18" rx="6.5" ry="9" fill="#d97706" stroke="#78350f" stroke-width="1.2"/>
    <ellipse cx="16" cy="18.2" rx="6.5" ry="9.8" fill="#fbbf24" stroke="#92400e" stroke-width="1.3"/>
    <ellipse cx="14" cy="13" rx="1.8" ry="3.2" fill="rgba(255,255,255,0.45)"/>
  </svg>`;
}

export function pumpkinPawnSvg(fill: string, stroke: string, size = 22): string {
  return `<svg class="pw-svg-icon" width="${size}" height="${size}" viewBox="0 0 32 32" aria-label="Token Labu">
    <path d="M16,6 C16,2.5 20,2.5 20,6" stroke="#451a03" stroke-width="2.8" stroke-linecap="round" fill="none"/>
    <ellipse cx="10.5" cy="19" rx="6.8" ry="8.5" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>
    <ellipse cx="21.5" cy="19" rx="6.8" ry="8.5" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>
    <ellipse cx="16" cy="19.2" rx="6.4" ry="9.2" fill="${fill}" stroke="${stroke}" stroke-width="1.8"/>
    <polygon points="11,16 14.5,18.2 11,19.5" fill="${stroke}"/>
    <polygon points="21,16 17.5,18.2 21,19.5" fill="${stroke}"/>
    <path d="M11.5,22.5 Q16,25.5 20.5,22.5" stroke="${stroke}" stroke-width="2" fill="none" stroke-linecap="round"/>
  </svg>`;
}

export function gravestoneSvg(size = 24): string {
  return `<svg class="pw-svg-icon" width="${size}" height="${size}" viewBox="0 0 32 32" aria-label="Batu Nisan Netral">
    <rect x="4" y="25" width="24" height="4.5" rx="2" fill="#475569" stroke="#1e293b" stroke-width="1.4"/>
    <path d="M7,25 L7,13 A9,9 0 0 1 25,13 L25,25 Z" fill="#94a3b8" stroke="#1e293b" stroke-width="1.6"/>
    <path d="M12,13 L20,13 M16,9.5 L16,18.5" stroke="#334155" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M9.5,22 L13.5,22" stroke="#cbd5e1" stroke-width="1.6" stroke-linecap="round"/>
  </svg>`;
}

/**
 * Exact 54-space clockwise inward square spiral coordinates (0..53) inside an 8x8 SVG board.
 * Spaces 0..27 = outer ring (28)
 * Spaces 28..47 = 2nd ring (20)
 * Spaces 48..52 = 3rd ring wrapping cleanly into central Blue-Purple Eyeball Finish Pool (53).
 */
export interface SpiralCell {
  pos: number;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  isPool?: boolean;
}

export function buildSpiralLayout(): SpiralCell[] {
  const pad = 16;
  const boardSize = 384; // 8 * 48
  const u = boardSize / 8; // 48px unit
  const cells: SpiralCell[] = [];

  const pushGrid = (pos: number, col: number, row: number, cw = 1, ch = 1, isPool = false) => {
    const x = pad + col * u;
    const y = pad + row * u;
    const w = cw * u;
    const h = ch * u;
    cells.push({ pos, x, y, w, h, cx: x + w / 2, cy: y + h / 2, isPool });
  };

  let p = 0;
  // Outer ring (0..27) clockwise starting top-left
  for (let c = 0; c <= 7; c++) pushGrid(p++, c, 0);
  for (let r = 1; r <= 7; r++) pushGrid(p++, 7, r);
  for (let c = 6; c >= 0; c--) pushGrid(p++, c, 7);
  for (let r = 6; r >= 1; r--) pushGrid(p++, 0, r);

  // Second ring (28..47)
  for (let c = 1; c <= 6; c++) pushGrid(p++, c, 1);
  for (let r = 2; r <= 6; r++) pushGrid(p++, 6, r);
  for (let c = 5; c >= 1; c--) pushGrid(p++, c, 6);
  for (let r = 5; r >= 2; r--) pushGrid(p++, 1, r);

  // Inner wrapping ring (48..52) — symmetric path leading straight into the glowing eyeball pool (53)
  pushGrid(p++, 2, 2, 1.333, 1);
  pushGrid(p++, 3.333, 2, 1.333, 1);
  pushGrid(p++, 4.666, 2, 1.334, 1);
  pushGrid(p++, 5, 3, 1, 1.5);
  pushGrid(p++, 5, 4.5, 1, 1.5);

  // Space 53: Central Blue-Purple Eyeball Finish Pool (3x3 heart!)
  pushGrid(53, 2, 3, 3, 3, true);

  return cells;
}

export const SPIRAL_CELLS: SpiralCell[] = buildSpiralLayout();
