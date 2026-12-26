import type { ItemDef, ItemId, MapId, WeaponDef, WeaponId } from './types';

export const WORLD_W = 1200;
export const WORLD_H = 680;
export const GRAVITY = 460; // px/s^2
export const WIND_ACCEL = 42; // px/s^2 per wind unit
export const MAX_LAUNCH_SPEED = 860; // px/s at 100% power
export const ANT_RADIUS = 16;

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  bazooka: {
    id: 'bazooka',
    name: 'Bazooka Biji',
    damage: 210,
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
    blastRadius: 86,
    craterRadius: 56,
    splits: 1,
    color: '#ef4444',
    icon: '💣',
    desc: 'Ledakan besar & damage tinggi.',
  },
  cluster: {
    id: 'cluster',
    name: 'Granat Pecah',
    damage: 135,
    blastRadius: 54,
    craterRadius: 36,
    splits: 3,
    color: '#8b5cf6',
    icon: '💥',
    desc: 'Pecah jadi 3 peluru di puncak.',
  },
};

export const ITEMS: Record<ItemId, ItemDef> = {
  plus1: { id: 'plus1', name: 'Tembak +1', shortLabel: '+1', hotkey: '1', energyCost: 40, icon: '✖️2', color: '#f59e0b' },
  plus2: { id: 'plus2', name: 'Triple +2', shortLabel: '+2', hotkey: '2', energyCost: 75, icon: '✖️3', color: '#ea580c' },
  dmg50: { id: 'dmg50', name: 'Daya +50%', shortLabel: '+50%', hotkey: '3', energyCost: 45, icon: '🔥', color: '#e11d48' },
  teleport: { id: 'teleport', name: 'Pesawat Kertas', shortLabel: 'Fly', hotkey: '4', energyCost: 50, icon: '✈️', color: '#0ea5e9' },
  heal: { id: 'heal', name: 'Madu Pulih', shortLabel: 'HP+', hotkey: '5', energyCost: 55, icon: '🍯', color: '#10b981' },
};

export interface MapMeta {
  id: MapId;
  name: string;
  desc: string;
  skyTop: string;
  skyBottom: string;
  groundTop: string;
  groundFill: string;
  groundDeep: string;
  badgeColor: string;
}

export const MAPS: Record<MapId, MapMeta> = {
  meadow: {
    id: 'meadow',
    name: 'Bukit Hijau',
    desc: 'Padang rumput cerah klasik dengan jurang di kedua sisi.',
    skyTop: '#38bdf8',
    skyBottom: '#fef3c7',
    groundTop: '#22c55e',
    groundFill: '#b45309',
    groundDeep: '#78350f',
    badgeColor: '#10b981',
  },
  canyon: {
    id: 'canyon',
    name: 'Ngarai Gurun',
    desc: 'Dua tebing batu dihubungkan jembatan tipis — seru dilubangi!',
    skyTop: '#fb923c',
    skyBottom: '#fef9c3',
    groundTop: '#f59e0b',
    groundFill: '#c2410c',
    groundDeep: '#7c2d12',
    badgeColor: '#f97316',
  },
  mushroom: {
    id: 'mushroom',
    name: 'Taman Jamur',
    desc: 'Teras bertingkat penuh jamur raksasa bernuansa magis.',
    skyTop: '#818cf8',
    skyBottom: '#fbcfe8',
    groundTop: '#14b8a6',
    groundFill: '#6d28d9',
    groundDeep: '#3b0764',
    badgeColor: '#8b5cf6',
  },
};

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

/** Generate 1D surface height profile + void gaps for each map */
export function generateMapMask(mapId: MapId, seed: number): Uint8Array {
  const rng = mulberry32(seed);
  const mask = new Uint8Array(WORLD_W * WORLD_H);
  const phase1 = rng() * Math.PI * 2;
  const phase2 = rng() * Math.PI * 2;

  for (let x = 0; x < WORLD_W; x++) {
    const nx = x / WORLD_W;
    // Leave voids on far edges so ants can fall off the island!
    if (nx < 0.05 || nx > 0.95) continue;

    let topY = WORLD_H;
    let bottomY = WORLD_H - 18;

    if (mapId === 'meadow') {
      topY =
        395 +
        Math.sin(nx * Math.PI * 2.2 + phase1) * 58 +
        Math.cos(nx * Math.PI * 5.0 + phase2) * 26 -
        Math.sin(nx * Math.PI) * 55;
      bottomY = WORLD_H - 25 - Math.abs(nx - 0.5) * 90;
    } else if (mapId === 'canyon') {
      if (nx > 0.38 && nx < 0.62) {
        // Thin destructible skybridge!
        topY = 408 + Math.sin(nx * Math.PI * 8) * 10;
        bottomY = topY + 62;
      } else {
        // High twin canyon cliffs
        const side = nx <= 0.38 ? nx / 0.38 : (1 - nx) / 0.38;
        topY = 305 + side * 42 + Math.sin(nx * Math.PI * 6 + phase1) * 22;
        bottomY = WORLD_H - 20;
      }
    } else {
      // Stepped floating mushroom island platforms
      const step = Math.floor(nx * 5);
      const heights = [420, 345, 295, 355, 425];
      topY = heights[Math.min(4, step)] + Math.sin(nx * Math.PI * 10 + phase1) * 14;
      bottomY = topY + (step === 2 ? 155 : 210);
      if (Math.abs(nx - 0.21) < 0.025 || Math.abs(nx - 0.79) < 0.025) {
        // Slight scenic gaps between outer steps
        continue;
      }
    }

    const ty = Math.max(180, Math.min(WORLD_H - 60, Math.floor(topY)));
    const by = Math.max(ty + 28, Math.min(WORLD_H - 8, Math.floor(bottomY)));
    for (let y = ty; y <= by; y++) {
      mask[y * WORLD_W + x] = 1;
    }
  }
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
  const speed = (Math.max(10, Math.min(100, power)) / 100) * MAX_LAUNCH_SPEED;
  return {
    vx: Math.cos(rad) * speed * facing,
    vy: -Math.sin(rad) * speed,
  };
}
