import type { HatId, PetId, PlayerProfile, WingId } from './types';

const STORAGE_KEY = 'bgd_arena_semut_profile_v1';

export const HATS: Record<HatId, { name: string; icon: string; cost: number }> = {
  explorer: { name: 'Helm Penjelajah', icon: '🪖', cost: 0 },
  bandana: { name: 'Bandana Api', icon: '🧣', cost: 120 },
  crown: { name: 'Mahkota Emas', icon: '👑', cost: 300 },
  wizard: { name: 'Topi Bintang', icon: '🧙', cost: 240 },
};

export const WINGS: Record<WingId, { name: string; icon: string; color: string }> = {
  none: { name: 'Tanpa Sayap', icon: '—', color: 'transparent' },
  fairy: { name: 'Sayap Peri', icon: '🧚', color: '#7dd3fc' },
  angel: { name: 'Sayap Malaikat', icon: '🪽', color: '#f8fafc' },
  fire: { name: 'Sayap Api', icon: '🔥', color: '#f97316' },
};

export const BODY_COLORS: Array<{ hex: string; label: string }> = [
  { hex: '#ef4444', label: 'Merah' },
  { hex: '#f97316', label: 'Oranye' },
  { hex: '#eab308', label: 'Emas' },
  { hex: '#22c55e', label: 'Hijau' },
  { hex: '#0ea5e9', label: 'Biru' },
  { hex: '#8b5cf6', label: 'Ungu' },
];

export const PETS: Record<PetId, { name: string; icon: string; color: string; bonusDmg: number }> = {
  none: { name: 'Tanpa Pet', icon: '—', color: 'transparent', bonusDmg: 0 },
  ladybug: { name: 'Kumbang Merah', icon: '🐞', color: '#ef4444', bonusDmg: 55 },
  bee: { name: 'Lebah Madu', icon: '🐝', color: '#facc15', bonusDmg: 65 },
  firefly: { name: 'Kunang Cahaya', icon: '✨', color: '#38bdf8', bonusDmg: 75 },
};

export function defaultProfile(): PlayerProfile {
  return {
    level: 1,
    xp: 0,
    coins: 250,
    stones: 6,
    forgeLevel: 0,
    wins: 0,
    bossWins: 0,
    hat: 'explorer',
    wing: 'fairy',
    pet: 'ladybug',
    bodyColor: '#ef4444',
  };
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return { ...defaultProfile(), ...parsed };
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(p: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore storage errors
  }
}

export function xpNeededForLevel(level: number): number {
  return 100 + (level - 1) * 65;
}

export function addReward(
  p: PlayerProfile,
  coins: number,
  stones: number,
  xp: number,
  isBossWin = false,
): { leveledUp: boolean } {
  p.coins += coins;
  p.stones += stones;
  p.xp += xp;
  p.wins += 1;
  if (isBossWin) p.bossWins += 1;
  let leveledUp = false;
  while (p.xp >= xpNeededForLevel(p.level)) {
    p.xp -= xpNeededForLevel(p.level);
    p.level += 1;
    p.coins += 100;
    p.stones += 2;
    leveledUp = true;
  }
  saveProfile(p);
  return { leveledUp };
}

export function getForgeInfo(currentLevel: number): {
  stoneCost: number;
  coinCost: number;
  successRate: number; // 0..1
  auraColor: string;
  auraLabel: string;
} {
  const next = currentLevel + 1;
  const stoneCost = Math.min(6, 1 + Math.floor(currentLevel / 3));
  const coinCost = 50 + currentLevel * 35;
  const successRate = next <= 3 ? 1 : next <= 6 ? 0.8 : next <= 9 ? 0.62 : 0.45;
  const auraColor =
    currentLevel >= 12
      ? '#ec4899'
      : currentLevel >= 9
        ? '#a855f7'
        : currentLevel >= 6
          ? '#38bdf8'
          : currentLevel >= 3
            ? '#fde047'
            : 'transparent';
  const auraLabel =
    currentLevel >= 12
      ? 'Aura Pelangi Legendaris'
      : currentLevel >= 9
        ? 'Aura Ungu Mistis'
        : currentLevel >= 6
          ? 'Aura Biru Petir'
          : currentLevel >= 3
            ? 'Aura Emas'
            : 'Tanpa Aura';
  return { stoneCost, coinCost, successRate, auraColor, auraLabel };
}

export function attemptForge(p: PlayerProfile): {
  ok: boolean;
  succeeded?: boolean;
  message: string;
} {
  if (p.forgeLevel >= 12) return { ok: false, message: 'Senjata sudah maksimal (+12)!' };
  const info = getForgeInfo(p.forgeLevel);
  if (p.stones < info.stoneCost) {
    return { ok: false, message: `Batu Tempa kurang (butuh ${info.stoneCost}).` };
  }
  if (p.coins < info.coinCost) {
    return { ok: false, message: `Koin kurang (butuh ${info.coinCost}).` };
  }
  p.stones -= info.stoneCost;
  p.coins -= info.coinCost;
  const success = Math.random() < info.successRate;
  if (success) {
    p.forgeLevel += 1;
    saveProfile(p);
    return {
      ok: true,
      succeeded: true,
      message: `🎉 Tempa berhasil! Senjata naik menjadi +${p.forgeLevel}!`,
    };
  }
  saveProfile(p);
  return {
    ok: true,
    succeeded: false,
    message: `Tempa gagal — level senjata tetap aman di +${p.forgeLevel}. Coba lagi!`,
  };
}
