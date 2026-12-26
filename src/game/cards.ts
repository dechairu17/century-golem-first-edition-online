import {
  CRYSTALS,
  type CrystalPool,
  type GolemArtKey,
  type GolemCard,
  type MerchantCard,
} from './types';

export function emptyPool(): CrystalPool {
  return { yellow: 0, green: 0, blue: 0, pink: 0 };
}

export function makePool(partial: Partial<CrystalPool>): CrystalPool {
  return {
    yellow: partial.yellow ?? 0,
    green: partial.green ?? 0,
    blue: partial.blue ?? 0,
    pink: partial.pink ?? 0,
  };
}

export function totalCrystals(pool: Partial<CrystalPool>): number {
  return (pool.yellow ?? 0) + (pool.green ?? 0) + (pool.blue ?? 0) + (pool.pink ?? 0);
}

export function poolValue(pool: Partial<CrystalPool>): number {
  return (
    (pool.yellow ?? 0) * 1 +
    (pool.green ?? 0) * 2 +
    (pool.blue ?? 0) * 3 +
    (pool.pink ?? 0) * 4
  );
}

export function canAfford(caravan: CrystalPool, cost: Partial<CrystalPool>): boolean {
  return CRYSTALS.every((c) => caravan[c] >= (cost[c] ?? 0));
}

export function addPools(a: CrystalPool, b: Partial<CrystalPool>, mult = 1): CrystalPool {
  return {
    yellow: a.yellow + (b.yellow ?? 0) * mult,
    green: a.green + (b.green ?? 0) * mult,
    blue: a.blue + (b.blue ?? 0) * mult,
    pink: a.pink + (b.pink ?? 0) * mult,
  };
}

export function subPools(a: CrystalPool, b: Partial<CrystalPool>, mult = 1): CrystalPool {
  return {
    yellow: a.yellow - (b.yellow ?? 0) * mult,
    green: a.green - (b.green ?? 0) * mult,
    blue: a.blue - (b.blue ?? 0) * mult,
    pink: a.pink - (b.pink ?? 0) * mult,
  };
}

export function createStarterCards(playerId: string): MerchantCard[] {
  return [
    {
      id: `starter-${playerId}-produce`,
      name: 'Tambang Citrine',
      kind: 'produce',
      isStarter: true,
      gain: { yellow: 2 },
    },
    {
      id: `starter-${playerId}-upgrade`,
      name: 'Alkimia Dasar',
      kind: 'upgrade',
      isStarter: true,
      upgradeSteps: 2,
    },
  ];
}

/**
 * 43 Merchant deck cards matching the classic Century: Spice Road / Golem Edition balance:
 * - Produce cards (yellow/green/blue/pink generators)
 * - Upgrade 3 card
 * - Repeatable Trade cards (forward upgrades, crystal exchanges, and high-value splits)
 */
export function createMerchantDeck(): MerchantCard[] {
  const cards: MerchantCard[] = [];
  let idx = 1;

  const produce = (name: string, gain: Partial<CrystalPool>) => {
    cards.push({ id: `m-${idx++}`, name, kind: 'produce', gain });
  };
  const upgrade = (name: string, upgradeSteps: number) => {
    cards.push({ id: `m-${idx++}`, name, kind: 'upgrade', upgradeSteps });
  };
  const trade = (name: string, from: Partial<CrystalPool>, to: Partial<CrystalPool>) => {
    cards.push({ id: `m-${idx++}`, name, kind: 'trade', from, to });
  };

  // Produce (8 cards)
  produce('Vena Kuning', { yellow: 3 });
  produce('Kawah Citrine', { yellow: 4 });
  produce('Tunas Zamrud', { green: 1 });
  produce('Hutan Zamrud', { green: 2 });
  produce('Sumber Safir', { blue: 1 });
  produce('Jantung Kuarsa', { pink: 1 });
  produce('Lembah Dua', { yellow: 1, green: 1 });
  produce('Surya & Rimba', { yellow: 2, green: 1 });

  // Upgrade (1 iconic hotly-contested Upgrade 3 card)
  upgrade('Tempaan Agung', 3);

  // Trade — Yellow inputs (11 cards)
  trade('Tukar Citrine', { yellow: 2 }, { green: 1 });
  trade('Sulingan Citrine', { yellow: 2 }, { green: 2 });
  trade('Pasar Safir', { yellow: 3 }, { blue: 1 });
  trade('Arus Cerah', { yellow: 3 }, { green: 2 });
  trade('Altar Zamrud', { yellow: 3 }, { green: 1, blue: 1 });
  trade('Koridor Emas', { yellow: 4 }, { pink: 1 });
  trade('Pilar Kembar', { yellow: 4 }, { blue: 2 });
  trade('Katalis Kuarsa', { yellow: 5 }, { pink: 2 });
  trade('Sintesis Dua', { yellow: 2 }, { blue: 1 });
  trade('Barter Kuning', { yellow: 3 }, { pink: 1 });
  trade('Cahaya Ganda', { yellow: 2 }, { yellow: 0, green: 1, blue: 0 });

  // Trade — Green inputs (9 cards)
  trade('Pecah Zamrud', { green: 1 }, { yellow: 2 });
  trade('Serpih Zamrud', { green: 1 }, { yellow: 3 });
  trade('Murni Safir', { green: 2 }, { blue: 1 });
  trade('Kristalisasi', { green: 2 }, { blue: 2 });
  trade('Zamrud ke Kuarsa', { green: 2 }, { pink: 1 });
  trade('Jalur Rimba', { green: 2 }, { yellow: 2, blue: 1 });
  trade('Harmoni Tiga', { green: 3 }, { pink: 2 });
  trade('Arkan Hutan', { green: 3 }, { blue: 2, yellow: 1 });
  trade('Pesta Hijau', { green: 2 }, { pink: 1, yellow: 1 });

  // Trade — Blue inputs (7 cards)
  trade('Embun Safir', { blue: 1 }, { green: 2 });
  trade('Bias Langit', { blue: 1 }, { yellow: 2, green: 1 });
  trade('Pecahan Ombak', { blue: 1 }, { yellow: 1, green: 2 });
  trade('Mahkota Kuarsa', { blue: 2 }, { pink: 2 });
  trade('Takhta Astral', { blue: 2 }, { pink: 1, green: 1, yellow: 1 });
  trade('Resonansi Biru', { blue: 3 }, { pink: 2, green: 1 });
  trade('Jembatan Safir', { blue: 1 }, { pink: 1 });

  // Trade — Pink & mixed inputs (7 cards)
  trade('Pecah Kuarsa', { pink: 1 }, { blue: 1, green: 1 });
  trade('Debu Mawar', { pink: 1 }, { green: 3 });
  trade('Bunga Kristal', { pink: 1 }, { blue: 2 });
  trade('Fajar Prisma', { pink: 1 }, { green: 2, yellow: 2 });
  trade('Tukar Langka', { pink: 1 }, { blue: 1, green: 1, yellow: 2 });
  trade('Paduan Awal', { yellow: 1, green: 1 }, { blue: 1 });
  trade('Paduan Agung', { green: 1, blue: 1 }, { pink: 1, yellow: 1 });

  // Remove the accidental placeholder dupe `yellow: 0, green: 1` by turning it into a classic mixed trade
  const fix = cards.find((c) => c.name === 'Cahaya Ganda');
  if (fix) {
    fix.name = 'Cahaya Senja';
    fix.from = { yellow: 1, green: 1 };
    fix.to = { pink: 1 };
  }

  return cards;
}

function pickGolemArt(cost: CrystalPool): GolemArtKey {
  const nonZeroColors = CRYSTALS.filter((c) => cost[c] > 0);
  if (nonZeroColors.length >= 4 || (nonZeroColors.length === 3 && totalCrystals(cost) >= 5)) {
    return 'prism';
  }
  // Pick highest-tier dominant color
  let best: GolemArtKey = 'yellow';
  let bestScore = -1;
  for (const c of CRYSTALS) {
    const score = cost[c] * (c === 'pink' ? 1.35 : c === 'blue' ? 1.2 : c === 'green' ? 1.1 : 1);
    if (cost[c] > 0 && score >= bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

/**
 * 36 Golem point cards matching Century: Spice Road / Golem Edition economy
 * (VP = 1*Y + 2*G + 3*B + 4*P, spanning 6 to 20 VP).
 */
export function createGolemDeck(): GolemCard[] {
  const specs: Array<{ name: string; cost: Partial<CrystalPool>; points?: number }> = [
    // Low / Early Golems (6-9 VP)
    { name: 'Penjaga Pasir', cost: { yellow: 2, green: 2 } }, // 6
    { name: 'Surya Batu', cost: { yellow: 3, green: 2 } }, // 7
    { name: 'Prajurit Citrine', cost: { yellow: 2, green: 3 } }, // 8
    { name: 'Ksatria Lumut', cost: { green: 4 } }, // 8
    { name: 'Sentinel Kuning', cost: { yellow: 2, blue: 2 } }, // 8
    { name: 'Tangan Rimba', cost: { yellow: 3, blue: 2 } }, // 9
    { name: 'Mata Zamrud', cost: { yellow: 2, green: 2, blue: 1 } }, // 9
    { name: 'Golem Embun', cost: { yellow: 1, green: 1, blue: 2 } }, // 9
    { name: 'Akar Kuno', cost: { yellow: 3, green: 1, pink: 1 } }, // 9

    // Mid Golems (10-14 VP)
    { name: 'Raksasa Rimba', cost: { green: 5 } }, // 10
    { name: 'Penjelajah Kabut', cost: { green: 2, blue: 2 } }, // 10
    { name: 'Cermin Kuarsa', cost: { yellow: 2, pink: 2 } }, // 10
    { name: 'Pilar Langit', cost: { yellow: 2, green: 1, blue: 2 } }, // 10
    { name: 'Wali Lembah', cost: { yellow: 3, green: 0, pink: 2 } }, // 11
    { name: 'Golem Gema', cost: { yellow: 2, green: 2, pink: 1 } }, // 11
    { name: 'Safir Abadi', cost: { blue: 4 } }, // 12
    { name: 'Titian Air', cost: { green: 3, blue: 2 } }, // 12
    { name: 'Mahkota Mawar', cost: { green: 2, pink: 2 } }, // 12
    { name: 'Penyair Kristal', cost: { yellow: 2, green: 1, blue: 1, pink: 1 } }, // 11 -> bump
    { name: 'Orakel Bintang', cost: { yellow: 1, green: 2, blue: 1, pink: 1 } }, // 12
    { name: 'Penjaga Air Terjun', cost: { yellow: 2, green: 0, blue: 2, pink: 1 } }, // 12
    { name: 'Kastil Lumut', cost: { green: 2, blue: 3 } }, // 13
    { name: 'Titan Safir', cost: { yellow: 1, blue: 4 } }, // 13
    { name: 'Damar Senja', cost: { yellow: 2, green: 2, blue: 1, pink: 1 } }, // 13
    { name: 'Ratu Kuarsa', cost: { blue: 2, pink: 2 } }, // 14
    { name: 'Pelindung Bulan', cost: { green: 3, pink: 2 } }, // 14
    { name: 'Kaisar Lembah', cost: { yellow: 1, green: 1, blue: 1, pink: 2 } }, // 14

    // High / Legendary Golems (15-20 VP)
    { name: 'Colossus Biru', cost: { blue: 5 } }, // 15
    { name: 'Arkon Langit', cost: { green: 1, blue: 3, pink: 1 } }, // 15
    { name: 'Golem Prisma I', cost: { yellow: 1, green: 1, blue: 2, pink: 2 } }, // 17
    { name: 'Jantung Rose', cost: { pink: 4 } }, // 16
    { name: 'Seraph Safir', cost: { blue: 4, pink: 1 } }, // 16
    { name: 'Benteng Zamrud', cost: { green: 2, blue: 2, pink: 2 } }, // 18
    { name: 'Sovereign Astral', cost: { blue: 2, pink: 3 } }, // 18
    { name: 'Wali Kosmik', cost: { green: 1, blue: 2, pink: 3 } }, // 20
    { name: 'Dewa Kristal', cost: { pink: 5 } }, // 20
  ];

  return specs.map((spec, i) => {
    const cost = makePool(spec.cost);
    const points = spec.points ?? poolValue(cost);
    return {
      id: `g-${i + 1}`,
      name: spec.name,
      points,
      cost,
      art: pickGolemArt(cost),
    };
  });
}

export function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
