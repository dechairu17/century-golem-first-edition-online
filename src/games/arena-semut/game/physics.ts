import type { AttackModeDef, AttackModeId, ItemDef, ItemId, MapId, WeaponDef, WeaponId } from './types';

export const WORLD_W = 1200;
export const WORLD_H = 680;
export const GRAVITY = 460; // px/s^2
export const WIND_ACCEL = 15; // gentle realistic wind curve (was 42!)
export const MAX_LAUNCH_SPEED = 850; // px/s at 100% power
export const ANT_RADIUS = 16;

// Classic 240 Energy Economy: walking & attack modes share one tactical pool
export const MAX_ENERGY = 240;
export const WALK_STEP_PX = 8;
export const WALK_ENERGY_PER_STEP = 3;
export const KNOCK_BASE = 185;
export const KNOCK_SCALE = 235;
export const FALL_DMG_SPEED = 410;

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  bazooka: {
    id: 'bazooka',
    name: 'Bazooka Biji',
    damage: 215,
    blastRadius: 68,
    craterRadius: 44,
    splits: 1,
    color: '#f59e0b',
    icon: '🚀',
    desc: 'Seimbang, kawah bulat rapi.',
  },
  mortar: {
    id: 'mortar',
    name: 'Mortir Acorn',
    damage: 295,
    blastRadius: 88,
    craterRadius: 58,
    splits: 1,
    color: '#ef4444',
    icon: '💣',
    desc: 'Ledakan besar & daya dorong kuat.',
  },
  cluster: {
    id: 'cluster',
    name: 'Granat Pecah',
    damage: 140,
    blastRadius: 56,
    craterRadius: 36,
    splits: 3,
    color: '#8b5cf6',
    icon: '💥',
    desc: 'Pecah jadi 3 peluru di puncak.',
  },
};

export const ATTACK_MODES: AttackModeDef[] = [
  {
    id: 'normal',
    name: 'Normal',
    shortLabel: 'Normal',
    energyCost: 0,
    damageMul: 1,
    shots: 1,
    simultaneous: 1,
    spreadDeg: 0,
    icon: '🎯',
    accent: '#0ea5e9',
    desc: 'Tembakan standar tanpa biaya energi.',
  },
  {
    id: 'triple',
    name: 'Beruntun +2',
    shortLabel: '+2',
    energyCost: 110,
    damageMul: 0.48,
    shots: 3,
    simultaneous: 1,
    spreadDeg: 0,
    icon: '×3',
    accent: '#a855f7',
    desc: 'Tambah 2 peluru beruntun! Bisa di-combo.',
  },
  {
    id: 'double',
    name: 'Beruntun +1',
    shortLabel: '+1',
    energyCost: 110,
    damageMul: 0.65,
    shots: 2,
    simultaneous: 1,
    spreadDeg: 0,
    icon: '×2',
    accent: '#d946ef',
    desc: 'Tambah 1 peluru beruntun! Bisa di-combo.',
  },
  {
    id: 'spread3',
    name: 'Sebar 3',
    shortLabel: 'Sebar',
    energyCost: 110,
    damageMul: 0.42,
    shots: 1,
    simultaneous: 3,
    spreadDeg: 8,
    icon: '🌟',
    accent: '#06b6d4',
    desc: 'Tembak 3 peluru menyebar sekaligus.',
  },
  {
    id: 'pow50',
    name: 'Daya +50%',
    shortLabel: '+50%',
    energyCost: 85,
    damageMul: 1.5,
    shots: 1,
    simultaneous: 1,
    spreadDeg: 0,
    icon: '💥',
    accent: '#ef4444',
    desc: 'Bonus damage +50%! Bisa di-combo.',
  },
  {
    id: 'pow40',
    name: 'Daya +40%',
    shortLabel: '+40%',
    energyCost: 80,
    damageMul: 1.4,
    shots: 1,
    simultaneous: 1,
    spreadDeg: 0,
    icon: '⚡',
    accent: '#f97316',
    desc: 'Bonus damage +40%! Bisa di-combo.',
  },
  {
    id: 'pow30',
    name: 'Daya +30%',
    shortLabel: '+30%',
    energyCost: 70,
    damageMul: 1.3,
    shots: 1,
    simultaneous: 1,
    spreadDeg: 0,
    icon: '🔥',
    accent: '#f59e0b',
    desc: 'Bonus damage +30%! Bisa di-combo.',
  },
  {
    id: 'pow20',
    name: 'Daya +20%',
    shortLabel: '+20%',
    energyCost: 55,
    damageMul: 1.2,
    shots: 1,
    simultaneous: 1,
    spreadDeg: 0,
    icon: '💪',
    accent: '#22c55e',
    desc: 'Bonus damage +20%! Bisa di-combo.',
  },
  {
    id: 'pow10',
    name: 'Daya +10%',
    shortLabel: '+10%',
    energyCost: 50,
    damageMul: 1.1,
    shots: 1,
    simultaneous: 1,
    spreadDeg: 0,
    icon: '✨',
    accent: '#10b981',
    desc: 'Bonus damage +10%! Bisa di-combo.',
  },
];

/** Combine stacked combo attack chips into total extra shots, spread, energy cost, and damage multiplier! */
export function resolveAttackCombo(combo: AttackModeId[]): {
  energyCost: number;
  damageMul: number;
  shots: number;
  simultaneous: number;
  spreadDeg: number;
} {
  if (!combo || combo.length === 0) {
    return { energyCost: 0, damageMul: 1, shots: 1, simultaneous: 1, spreadDeg: 0 };
  }
  let energyCost = 0;
  let extraShots = 0;
  let bonusPct = 0;
  let simultaneous = 1;
  let spreadDeg = 0;
  for (const id of combo) {
    const def = getAttackMode(id);
    energyCost += def.energyCost;
    if (id === 'double') extraShots += 1;
    else if (id === 'triple') extraShots += 2;
    else if (id === 'spread3') {
      simultaneous = 3;
      spreadDeg = 8;
    } else if (def.damageMul > 1) {
      bonusPct += def.damageMul - 1;
    }
  }
  // Balance multi-shot combos slightly while keeping them super rewarding!
  const totalShots = 1 + extraShots;
  const multiScale = totalShots === 1 ? 1 : totalShots === 2 ? 0.72 : totalShots === 3 ? 0.56 : 0.46;
  const spreadScale = simultaneous > 1 ? 0.5 : 1;
  const damageMul = (1 + bonusPct) * multiScale * spreadScale;
  return { energyCost, damageMul, shots: totalShots, simultaneous, spreadDeg };
}

const MODE_LOOKUP = new Map<AttackModeId, AttackModeDef>(ATTACK_MODES.map((m) => [m.id, m]));

export function getAttackMode(id: AttackModeId | undefined): AttackModeDef {
  return (id && MODE_LOOKUP.get(id)) || ATTACK_MODES[0];
}

export const ITEMS: Record<ItemId, ItemDef> = {
  teleport: { id: 'teleport', name: 'Pesawat Kertas', shortLabel: 'Fly', hotkey: 'F', energyCost: 50, icon: '✈️', color: '#0ea5e9' },
  heal: { id: 'heal', name: 'Madu Pulih', shortLabel: 'HP+', hotkey: 'H', energyCost: 55, icon: '🍯', color: '#10b981' },
};

export interface MapMeta {
  id: MapId;
  name: string;
  desc: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  groundTop: string;
  groundRim: string;
  groundFill: string;
  groundDeep: string;
  hillFar: string;
  hillNear: string;
  badgeColor: string;
}

export const MAPS: Record<MapId, MapMeta> = {
  meadow: {
    id: 'meadow',
    name: 'Bukit Hijau',
    desc: 'Padang rumput cerah dengan platform daun & jurang tepi.',
    skyTop: '#2cb0f6',
    skyMid: '#8adbfb',
    skyBottom: '#fff3c4',
    groundTop: '#4ade80',
    groundRim: '#16a34a',
    groundFill: '#b8682e',
    groundDeep: '#783f18',
    hillFar: '#a7e89b',
    hillNear: '#74cf6f',
    badgeColor: '#10b981',
  },
  canyon: {
    id: 'canyon',
    name: 'Ngarai Gurun',
    desc: 'Dua tebing batu + jembatan tipis yang seru dihancurkan!',
    skyTop: '#f97316',
    skyMid: '#fdba74',
    skyBottom: '#fef9c3',
    groundTop: '#fbbf24',
    groundRim: '#b45309',
    groundFill: '#c2410c',
    groundDeep: '#7c2d12',
    hillFar: '#fed7aa',
    hillNear: '#ea8c4a',
    badgeColor: '#f97316',
  },
  mushroom: {
    id: 'mushroom',
    name: 'Taman Jamur',
    desc: 'Teras bertingkat magis penuh jamur bercahaya & platform melayang.',
    skyTop: '#6366f1',
    skyMid: '#a78bfa',
    skyBottom: '#fbcfe8',
    groundTop: '#2dd4bf',
    groundRim: '#0f766e',
    groundFill: '#6d28d9',
    groundDeep: '#3b0764',
    hillFar: '#c4b5fd',
    hillNear: '#8b5cf6',
    badgeColor: '#8b5cf6',
  },
  exp_butterfly: {
    id: 'exp_butterfly',
    name: 'Istana Selir Kupu',
    desc: 'Balkon teratai berkabut merah muda di atas jurang kelopak sakura.',
    skyTop: '#f472b6',
    skyMid: '#fbcfe8',
    skyBottom: '#fef3c7',
    groundTop: '#86efac',
    groundRim: '#15803d',
    groundFill: '#be185d',
    groundDeep: '#500724',
    hillFar: '#f9a8d4',
    hillNear: '#f472b6',
    badgeColor: '#ec4899',
  },
  exp_sage: {
    id: 'exp_sage',
    name: 'Ngarai Ahli',
    desc: 'Tebing batu giok bertingkat dengan jurang air terjun mistis!',
    skyTop: '#0284c7',
    skyMid: '#67e8f9',
    skyBottom: '#fef9c3',
    groundTop: '#2dd4bf',
    groundRim: '#0f766e',
    groundFill: '#475569',
    groundDeep: '#1e293b',
    hillFar: '#99f6e4',
    hillNear: '#14b8a6',
    badgeColor: '#0f766e',
  },
  exp_demon: {
    id: 'exp_demon',
    name: 'Benteng Siluman',
    desc: 'Bastion obsidian di atas jurang lava gerhana yang membara!',
    skyTop: '#4c0519',
    skyMid: '#9f1239',
    skyBottom: '#fb923c',
    groundTop: '#f97316',
    groundRim: '#b91c1c',
    groundFill: '#3b1d2a',
    groundDeep: '#140910',
    hillFar: '#7f1d1d',
    hillNear: '#9a3412',
    badgeColor: '#dc2626',
  },
};

export const PVP_MAP_IDS: MapId[] = ['meadow', 'canyon', 'mushroom'];

/** Deterministic seeded PRNG for identical online map generation */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Generate destructible terrain mask with scenic floating leaf/stone platforms */
export function generateMapMask(mapId: MapId, seed: number): Uint8Array {
  const rng = mulberry32(seed);
  const mask = new Uint8Array(WORLD_W * WORLD_H);
  const phase1 = rng() * Math.PI * 2;

  // Classic 2D battleground height silhouettes with clear open bottom chasms so the AI backdrop shines!
  for (let x = 0; x < WORLD_W; x++) {
    const nx = x / WORLD_W;
    if (nx < 0.04 || nx > 0.96) continue;

    let topY = WORLD_H;
    let bottomY = WORLD_H;

    if (mapId === 'meadow') {
      if (nx > 0.38 && nx < 0.62) {
        // Raised grassy mid-island with airy bottom arch
        topY = 398 + Math.sin(nx * Math.PI * 6) * 14;
        bottomY = topY + 120;
      } else {
        topY = 442 + Math.sin(nx * Math.PI * 4 + phase1) * 28;
        bottomY = WORLD_H - 68;
      }
    } else if (mapId === 'canyon') {
      // Dramatic twin sandstone cliff mesas + narrow rock pillar (classic desert chasm!)
      if (nx >= 0.31 && nx <= 0.69) {
        if (Math.abs(nx - 0.5) < 0.065) {
          topY = 415 + Math.cos(nx * Math.PI * 10) * 12;
          bottomY = WORLD_H - 40;
        } else {
          continue; // wide glowing crystal chasm visible behind!
        }
      } else {
        topY = 425 + Math.sin(nx * Math.PI * 6 + phase1) * 22;
        bottomY = WORLD_H - 48;
      }
    } else if (mapId === 'exp_butterfly') {
      // Graceful twin lotus balconies + airy floating blossom bridge in the center!
      if (nx >= 0.34 && nx <= 0.66) {
        if (Math.abs(nx - 0.5) < 0.11) {
          topY = 392 + Math.cos((nx - 0.5) * Math.PI * 8) * 14;
          bottomY = topY + 78;
        } else {
          continue;
        }
      } else {
        topY = 432 + Math.sin(nx * Math.PI * 5 + phase1) * 18;
        bottomY = topY + 132;
      }
    } else if (mapId === 'exp_sage') {
      // Dramatic stepped jade canyon ledges with open waterfall chasms!
      if (nx > 0.31 && nx < 0.365) continue;
      if (nx > 0.635 && nx < 0.69) continue;
      if (nx <= 0.31) {
        topY = 438 + Math.sin(nx * Math.PI * 6 + phase1) * 16;
        bottomY = WORLD_H - 44;
      } else if (nx <= 0.635) {
        topY = 374 + Math.cos(nx * Math.PI * 7) * 16;
        bottomY = topY + 108;
      } else {
        topY = 412 + Math.sin(nx * Math.PI * 5 + phase1) * 14;
        bottomY = WORLD_H - 44;
      }
    } else if (mapId === 'exp_demon') {
      // Obsidian fortress twin bastions + raised central magma-arch altar!
      if (nx >= 0.33 && nx <= 0.67) {
        if (Math.abs(nx - 0.5) < 0.095) {
          topY = 382 + Math.sin((nx - 0.5) * Math.PI * 12) * 10;
          bottomY = WORLD_H - 36;
        } else {
          continue;
        }
      } else {
        topY = 420 + Math.cos(nx * Math.PI * 8 + phase1) * 20;
        bottomY = WORLD_H - 38;
      }
    } else {
      // Balanced floating mushroom terraces
      const step = Math.floor(nx * 5);
      const heights = [455, 395, 355, 405, 458];
      topY = heights[Math.min(4, step)] + Math.sin(nx * Math.PI * 10 + phase1) * 10;
      bottomY = topY + 128;
      if (Math.abs(nx - 0.2) < 0.015 || Math.abs(nx - 0.8) < 0.015) {
        continue;
      }
    }

    const ty = Math.max(240, Math.min(WORLD_H - 110, Math.floor(topY)));
    const by = Math.max(ty + 46, Math.min(WORLD_H - 22, Math.floor(bottomY)));
    for (let y = ty; y <= by; y++) {
      mask[y * WORLD_W + x] = 1;
    }
  }

  // Add 2 rounded floating platforms for vertical micro-world cover!
  const addFloatingPad = (cx: number, cy: number, halfW: number, thickness: number) => {
    for (let dx = -halfW; dx <= halfW; dx++) {
      const x = Math.round(cx + dx);
      if (x < 20 || x >= WORLD_W - 20) continue;
      const t = Math.abs(dx) / halfW;
      const arch = Math.round((1 - t * t) * 7);
      const bottomTap = Math.round((1 - t * t) * thickness);
      const yTop = Math.max(120, Math.round(cy - arch));
      const yBot = Math.min(WORLD_H - 120, Math.round(cy + 8 + bottomTap));
      for (let y = yTop; y <= yBot; y++) {
        mask[y * WORLD_W + x] = 1;
      }
    }
  };

  addFloatingPad(420 + Math.round((rng() - 0.5) * 40), 255 + Math.round(rng() * 32), 68, 18);
  addFloatingPad(780 + Math.round((rng() - 0.5) * 40), 240 + Math.round(rng() * 36), 68, 18);

  return mask;
}

export function isSolid(mask: Uint8Array, x: number, y: number): boolean {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= WORLD_W || iy < 0 || iy >= WORLD_H) return false;
  return mask[iy * WORLD_W + ix] === 1;
}

export function findSurfaceY(mask: Uint8Array, x: number, startY = 80): number | null {
  const ix = Math.max(0, Math.min(WORLD_W - 1, Math.round(x)));
  for (let y = Math.max(0, Math.round(startY)); y < WORLD_H; y++) {
    if (mask[y * WORLD_W + ix] === 1) return y;
  }
  return null;
}

export function carveCrater(mask: Uint8Array, cx: number, cy: number, radius: number) {
  const r2 = radius * radius;
  const minX = Math.max(0, Math.floor(cx - radius));
  const maxX = Math.min(WORLD_W - 1, Math.ceil(cx + radius));
  const minY = Math.max(0, Math.floor(cy - radius));
  const maxY = Math.min(WORLD_H - 1, Math.ceil(cy + radius));

  for (let y = minY; y <= maxY; y++) {
    const dy = y - cy;
    for (let x = minX; x <= maxX; x++) {
      const dx = x - cx;
      if (dx * dx + dy * dy <= r2) {
        mask[y * WORLD_W + x] = 0;
      }
    }
  }
}

export function launchVelocity(angleDeg: number, power: number, facing: 1 | -1): { vx: number; vy: number } {
  const rad = (angleDeg * Math.PI) / 180;
  const speed = (Math.max(12, Math.min(100, power)) / 100) * MAX_LAUNCH_SPEED;
  return {
    vx: Math.cos(rad) * speed * facing,
    vy: -Math.sin(rad) * speed,
  };
}
