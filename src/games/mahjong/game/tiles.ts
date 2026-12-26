import type { Meld, TileDef, TileSuit, WindValue } from './types';

export const WINDS: readonly WindValue[] = ['E', 'S', 'W', 'N'] as const;
export const WIND_CHAR: Record<WindValue, string> = { E: '東', S: '南', W: '西', N: '北' };
export const WIND_LABEL: Record<WindValue, string> = { E: 'Timur', S: 'Selatan', W: 'Barat', N: 'Utara' };

const SUIT_ORDER: Record<TileSuit, number> = {
  dots: 0,
  bamboo: 1,
  chars: 2,
  wind: 3,
  dragon: 4,
};

const CHAR_NUMS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const WIND_CHARS = ['', '東', '南', '西', '北'];
const DRAGON_CHARS = ['', '中', '發', '白'];
const DRAGON_LABELS = ['', 'Naga Merah', 'Naga Hijau', 'Naga Putih'];

export function tileKey(suit: TileSuit, rank: number): string {
  return `${suit}-${rank}`;
}

export function tileGlyph(tile: Pick<TileDef, 'suit' | 'rank'>): string {
  if (tile.suit === 'chars') return CHAR_NUMS[tile.rank];
  if (tile.suit === 'wind') return WIND_CHARS[tile.rank];
  if (tile.suit === 'dragon') return DRAGON_CHARS[tile.rank];
  return String(tile.rank);
}

export function createMahjongDeck(): TileDef[] {
  const deck: TileDef[] = [];
  let id = 1;
  const push4 = (suit: TileSuit, rank: number, label: string) => {
    const key = tileKey(suit, rank);
    for (let copy = 0; copy < 4; copy++) {
      deck.push({ id: `mj-${id++}`, suit, rank, key, label });
    }
  };

  for (let r = 1; r <= 9; r++) push4('dots', r, `Bola ${r}`);
  for (let r = 1; r <= 9; r++) push4('bamboo', r, `Bambu ${r}`);
  for (let r = 1; r <= 9; r++) push4('chars', r, `Karakter ${r}`);
  for (let r = 1; r <= 4; r++) push4('wind', r, `Angin ${WIND_CHARS[r]}`);
  for (let r = 1; r <= 3; r++) push4('dragon', r, DRAGON_LABELS[r]);
  return deck;
}

export function sortHand(hand: TileDef[]): TileDef[] {
  return [...hand].sort((a, b) => {
    const sa = SUIT_ORDER[a.suit];
    const sb = SUIT_ORDER[b.suit];
    if (sa !== sb) return sa - sb;
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.id.localeCompare(b.id);
  });
}

export function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function keyCounts(tiles: TileDef[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const t of tiles) {
    map.set(t.key, (map.get(t.key) ?? 0) + 1);
  }
  return map;
}

function canFormMeldsOnly(counts: Map<string, number>): boolean {
  // Find first key with remaining count > 0
  let firstKey: string | null = null;
  for (const [k, v] of counts.entries()) {
    if (v > 0) {
      firstKey = k;
      break;
    }
  }
  if (firstKey === null) return true;

  const cnt = counts.get(firstKey)!;
  // Option 1: Triplet (Pung)
  if (cnt >= 3) {
    counts.set(firstKey, cnt - 3);
    if (canFormMeldsOnly(counts)) return true;
    counts.set(firstKey, cnt);
  }

  // Option 2: Sequence (Chow) — only for numbered suits
  const [suit, rankStr] = firstKey.split('-') as [TileSuit, string];
  const rank = Number(rankStr);
  if (suit === 'dots' || suit === 'bamboo' || suit === 'chars') {
    const k2 = tileKey(suit, rank + 1);
    const k3 = tileKey(suit, rank + 2);
    const c2 = counts.get(k2) ?? 0;
    const c3 = counts.get(k3) ?? 0;
    if (rank <= 7 && c2 >= 1 && c3 >= 1) {
      counts.set(firstKey, cnt - 1);
      counts.set(k2, c2 - 1);
      counts.set(k3, c3 - 1);
      if (canFormMeldsOnly(counts)) return true;
      counts.set(firstKey, cnt);
      counts.set(k2, c2);
      counts.set(k3, c3);
    }
  }
  return false;
}

export function isSevenPairs(hand: TileDef[], exposedMelds: Meld[]): boolean {
  if (exposedMelds.length > 0 || hand.length !== 14) return false;
  const counts = keyCounts(hand);
  for (const v of counts.values()) {
    if (v !== 2 && v !== 4) return false;
  }
  return true;
}

export function isStandardWinningHand(tiles: TileDef[]): boolean {
  if (tiles.length % 3 !== 2) return false;
  // Sort keys stably so sequences always check lowest rank first
  const sorted = sortHand(tiles);
  const baseCounts = keyCounts(sorted);

  for (const [k, v] of baseCounts.entries()) {
    if (v >= 2) {
      const work = new Map(baseCounts);
      work.set(k, v - 2);
      if (canFormMeldsOnly(work)) return true;
    }
  }
  return false;
}

export function isWinningHand(hand: TileDef[], exposedMelds: Meld[]): boolean {
  return isStandardWinningHand(hand) || isSevenPairs(hand, exposedMelds);
}

export function getChowOptions(hand: TileDef[], discardTile: TileDef): Array<[string, string]> {
  if (discardTile.suit !== 'dots' && discardTile.suit !== 'bamboo' && discardTile.suit !== 'chars') {
    return [];
  }
  const counts = keyCounts(hand);
  const r = discardTile.rank;
  const opts: Array<[string, string]> = [];
  const check = (r1: number, r2: number) => {
    if (r1 < 1 || r2 > 9) return;
    const k1 = tileKey(discardTile.suit, r1);
    const k2 = tileKey(discardTile.suit, r2);
    if ((counts.get(k1) ?? 0) >= 1 && (counts.get(k2) ?? 0) >= 1) {
      opts.push([k1, k2]);
    }
  };
  check(r - 2, r - 1);
  check(r - 1, r + 1);
  check(r + 1, r + 2);
  return opts;
}

export function getAnKongOptions(hand: TileDef[]): string[] {
  const counts = keyCounts(hand);
  const out: string[] = [];
  for (const [k, v] of counts.entries()) {
    if (v === 4) out.push(k);
  }
  return out;
}

export function getBuKongOptions(hand: TileDef[], melds: Meld[]): TileDef[] {
  const pungKeys = new Set(melds.filter((m) => m.kind === 'pung').map((m) => m.tiles[0].key));
  return hand.filter((t) => pungKeys.has(t.key));
}

export function scoreWinningHand(
  hand: TileDef[],
  melds: Meld[],
  seatWind: WindValue,
  isSelfDraw: boolean,
): { fan: number; breakdown: Array<{ label: string; fan: number }>; points: number } {
  const breakdown: Array<{ label: string; fan: number }> = [];
  breakdown.push({ label: 'Menang Dasar (Hu)', fan: 1 });

  if (isSelfDraw) breakdown.push({ label: 'Ambil Sendiri (Tsumo)', fan: 1 });
  if (isSevenPairs(hand, melds)) breakdown.push({ label: 'Tujuh Pasang (Qi Dui)', fan: 3 });

  const allTiles = [...hand, ...melds.flatMap((m) => m.tiles)];
  const numberedSuits = new Set<TileSuit>();
  let hasHonors = false;
  for (const t of allTiles) {
    if (t.suit === 'dots' || t.suit === 'bamboo' || t.suit === 'chars') numberedSuits.add(t.suit);
    else hasHonors = true;
  }
  if (numberedSuits.size === 1 && !hasHonors) {
    breakdown.push({ label: 'Satu Jenis Murni (Qing Yi Se)', fan: 3 });
  } else if (numberedSuits.size === 1 && hasHonors) {
    breakdown.push({ label: 'Satu Jenis Campur (Hun Yi Se)', fan: 2 });
  }

  // Dragon & Seat Wind pungs/kongs
  const windRank = WINDS.indexOf(seatWind) + 1;
  let allPungs = melds.every((m) => m.kind !== 'chow') && !isSevenPairs(hand, melds);
  for (const m of melds) {
    const first = m.tiles[0];
    if (first.suit === 'dragon') {
      breakdown.push({ label: `Triplet ${first.label}`, fan: 1 });
    } else if (first.suit === 'wind' && (first.rank === windRank || first.rank === 1)) {
      breakdown.push({ label: `Triplet ${first.label}`, fan: 1 });
    }
  }
  if (allPungs && hand.length > 0) {
    const hc = keyCounts(hand);
    for (const v of hc.values()) {
      if (v === 1) allPungs = false;
    }
    if (allPungs) {
      let pairs = 0;
      for (const v of hc.values()) if (v === 2) pairs++;
      if (pairs === 1) breakdown.push({ label: 'Semua Triplet (Dui Dui Hu)', fan: 2 });
    }
  }

  const fan = breakdown.reduce((s, b) => s + b.fan, 0);
  const points = 8 * Math.pow(2, Math.min(fan - 1, 4));
  return { fan, breakdown, points };
}
