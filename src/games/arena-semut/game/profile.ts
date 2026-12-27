import {
  ARMOR_CATALOG,
  BODY_COLORS,
  BUBBLE_CATALOG,
  GLASSES_CATALOG,
  HAT_CATALOG,
  MATERIAL_CATALOG,
  MOUTH_CATALOG,
  PANTS_CATALOG,
  PET_CATALOG,
  STONE_ORDER,
  WEAPON_CATALOG,
  WING_CATALOG,
  calcForgeSuccessRate,
  forgeCoinCost,
} from './catalog';
import type {
  ArmorId,
  BubbleId,
  CurrencyKind,
  GachaCard,
  GlassesId,
  HatId,
  ItemId,
  MaterialId,
  MouthId,
  PantsId,
  PetId,
  PlayerProfile,
  WeaponItemId,
  WingId,
} from './types';

export { BODY_COLORS };

// Legacy convenience wrappers kept minimal for any existing callers
export const HATS = HAT_CATALOG;
export const WINGS = WING_CATALOG;
export const PETS = PET_CATALOG;

const STORAGE_KEY = 'bgd_arena_semut_profile_v2';
const LEGACY_KEY = 'bgd_arena_semut_profile_v1';

export function defaultProfile(): PlayerProfile {
  return {
    level: 1,
    xp: 0,
    coins: 720,
    gems: 85,
    wins: 0,
    bossWins: 0,
    matchesPlayed: 0,
    forgesDone: 0,
    bodyColor: '#f97316',
    equippedWeapon: 'ketapel_kayu',
    equippedArmor: 'tunik_daun',
    equippedPants: 'celana_kain',
    hat: 'explorer',
    glasses: 'none',
    eyeStyle: 'besar',
    earStyle: 'pentol',
    mouth: 'senyum',
    bubble: 'klasik',
    wing: 'fairy',
    pet: 'ladybug',
    ownedWeapons: ['ketapel_kayu', 'biji_ek'],
    ownedArmors: ['tunik_daun'],
    ownedPants: ['celana_kain'],
    ownedHats: ['explorer'],
    ownedGlasses: ['none'],
    ownedMouths: ['senyum', 'seringai', 'kaget', 'lidah', 'kucing_w'],
    ownedBubbles: ['klasik'],
    ownedWings: ['none', 'fairy'],
    ownedPets: ['none', 'ladybug'],
    weaponLevels: { ketapel_kayu: 0, biji_ek: 0 },
    armorLevels: { tunik_daun: 0 },
    weaponSockets: {},
    armorSockets: {},
    materials: {
      stone_1: 6,
      stone_2: 3,
      stone_3: 1,
      gem_merah: 1,
      gem_biru: 1,
      gem_hijau: 1,
      luck_15: 1,
    },
    expeditionCleared: 0,
    lastCheckinDate: '',
    checkinStreak: 0,
    claimedQuests: [],
    loadoutItems: ['teleport', 'heal', 'nuke'],
  };
}

export function loadProfile(): PlayerProfile {
  const base = defaultProfile();
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const merged: PlayerProfile = {
      ...base,
      ...parsed,
      ownedWeapons: Array.isArray(parsed.ownedWeapons) ? Array.from(new Set([...base.ownedWeapons, ...parsed.ownedWeapons])) : base.ownedWeapons,
      ownedArmors: Array.isArray(parsed.ownedArmors) ? Array.from(new Set([...base.ownedArmors, ...parsed.ownedArmors])) : base.ownedArmors,
      ownedPants: Array.isArray(parsed.ownedPants) ? Array.from(new Set([...base.ownedPants, ...parsed.ownedPants])) : base.ownedPants,
      ownedHats: Array.isArray(parsed.ownedHats) ? Array.from(new Set([...base.ownedHats, ...parsed.ownedHats])) : base.ownedHats,
      ownedGlasses: Array.isArray(parsed.ownedGlasses) ? Array.from(new Set([...base.ownedGlasses, ...parsed.ownedGlasses])) : base.ownedGlasses,
      ownedMouths: Array.isArray(parsed.ownedMouths) ? Array.from(new Set([...base.ownedMouths, ...parsed.ownedMouths])) : base.ownedMouths,
      eyeStyle: parsed.eyeStyle ?? base.eyeStyle,
      earStyle: parsed.earStyle ?? base.earStyle,
      ownedBubbles: Array.isArray(parsed.ownedBubbles) ? Array.from(new Set([...base.ownedBubbles, ...parsed.ownedBubbles])) : base.ownedBubbles,
      ownedWings: Array.isArray(parsed.ownedWings) ? Array.from(new Set([...base.ownedWings, ...parsed.ownedWings])) : base.ownedWings,
      ownedPets: Array.isArray(parsed.ownedPets) ? Array.from(new Set([...base.ownedPets, ...parsed.ownedPets])) : base.ownedPets,
      weaponLevels: { ...base.weaponLevels, ...(parsed.weaponLevels ?? {}) },
      armorLevels: { ...base.armorLevels, ...(parsed.armorLevels ?? {}) },
      weaponSockets: { ...(parsed.weaponSockets ?? {}) },
      armorSockets: { ...(parsed.armorSockets ?? {}) },
      materials: { ...base.materials, ...(parsed.materials ?? {}) },
      claimedQuests: Array.isArray(parsed.claimedQuests) ? parsed.claimedQuests : [],
      loadoutItems:
        Array.isArray(parsed.loadoutItems) && parsed.loadoutItems.length > 0
          ? parsed.loadoutItems.slice(0, 3)
          : [...base.loadoutItems],
    };
    // Migrate legacy stones count into stone_1 if coming from v1
    if (!localStorage.getItem(STORAGE_KEY) && typeof parsed.stones === 'number' && parsed.stones > 0) {
      merged.materials.stone_1 = Math.max(merged.materials.stone_1 ?? 0, parsed.stones);
    }
    if (!localStorage.getItem(STORAGE_KEY) && typeof parsed.forgeLevel === 'number' && parsed.forgeLevel > 0) {
      merged.weaponLevels.ketapel_kayu = parsed.forgeLevel;
    }
    return merged;
  } catch {
    return base;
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
  return 100 + (level - 1) * 70;
}

export function addMaterial(p: PlayerProfile, id: MaterialId, qty = 1): void {
  p.materials[id] = Math.max(0, (p.materials[id] ?? 0) + qty);
}

export function grantXp(
  p: PlayerProfile,
  xp: number,
): { leveledUp: boolean; levelUps: number } {
  p.xp += Math.max(0, Math.round(xp));
  let levelUps = 0;
  while (p.xp >= xpNeededForLevel(p.level)) {
    p.xp -= xpNeededForLevel(p.level);
    p.level += 1;
    p.coins += 140;
    p.gems += 18;
    addMaterial(p, 'stone_2', 1);
    levelUps += 1;
  }
  return { leveledUp: levelUps > 0, levelUps };
}

export function addReward(
  p: PlayerProfile,
  coins: number,
  gems: number,
  xp: number,
  stones: MaterialId[] = [],
  isBossWin = false,
  stageNum?: number,
): { leveledUp: boolean; levelUps: number } {
  p.coins += coins;
  p.gems += gems;
  p.wins += 1;
  p.matchesPlayed += 1;
  for (const s of stones) addMaterial(p, s, 1);
  if (isBossWin) p.bossWins += 1;
  if (stageNum && stageNum > p.expeditionCleared) p.expeditionCleared = stageNum;

  const res = grantXp(p, xp);
  saveProfile(p);
  return res;
}

function spend(p: PlayerProfile, currency: CurrencyKind, price: number): boolean {
  if (currency === 'gold') {
    if (p.coins < price) return false;
    p.coins -= price;
    return true;
  }
  if (p.gems < price) return false;
  p.gems -= price;
  return true;
}

export function buyWeapon(p: PlayerProfile, id: WeaponItemId): { ok: boolean; msg: string } {
  const def = WEAPON_CATALOG[id];
  if (!def) return { ok: false, msg: 'Senjata tidak ditemukan.' };
  if (p.ownedWeapons.includes(id)) {
    p.equippedWeapon = id;
    saveProfile(p);
    return { ok: true, msg: `${def.name} dipakai!` };
  }
  if (!spend(p, def.currency, def.price)) {
    return { ok: false, msg: `${def.currency === 'gold' ? 'Koin' : 'Bintang Madu'} tidak cukup!` };
  }
  p.ownedWeapons.push(id);
  p.weaponLevels[id] = 0;
  p.equippedWeapon = id;
  saveProfile(p);
  return { ok: true, msg: `Berhasil membeli & memakai ${def.name}!` };
}

export function buyArmor(p: PlayerProfile, id: ArmorId): { ok: boolean; msg: string } {
  const def = ARMOR_CATALOG[id];
  if (!def) return { ok: false, msg: 'Baju tidak ditemukan.' };
  if (p.ownedArmors.includes(id)) {
    p.equippedArmor = id;
    saveProfile(p);
    return { ok: true, msg: `${def.name} dipakai!` };
  }
  if (!spend(p, def.currency, def.price)) {
    return { ok: false, msg: `${def.currency === 'gold' ? 'Koin' : 'Bintang Madu'} tidak cukup!` };
  }
  p.ownedArmors.push(id);
  p.armorLevels[id] = 0;
  p.equippedArmor = id;
  saveProfile(p);
  return { ok: true, msg: `Berhasil membeli & memakai ${def.name}!` };
}

export function buyHat(p: PlayerProfile, id: HatId): { ok: boolean; msg: string } {
  const def = HAT_CATALOG[id];
  if (p.ownedHats.includes(id)) {
    p.hat = id;
    saveProfile(p);
    return { ok: true, msg: `${def.name} dipakai!` };
  }
  if (!spend(p, def.currency, def.price)) return { ok: false, msg: 'Saldo tidak cukup!' };
  p.ownedHats.push(id);
  p.hat = id;
  saveProfile(p);
  return { ok: true, msg: `Berhasil membeli ${def.name}!` };
}

export function buyWing(p: PlayerProfile, id: WingId): { ok: boolean; msg: string } {
  const def = WING_CATALOG[id];
  if (p.ownedWings.includes(id)) {
    p.wing = id;
    saveProfile(p);
    return { ok: true, msg: `${def.name} dipakai!` };
  }
  if (!spend(p, def.currency, def.price)) return { ok: false, msg: 'Saldo tidak cukup!' };
  p.ownedWings.push(id);
  p.wing = id;
  saveProfile(p);
  return { ok: true, msg: `Berhasil membeli ${def.name}!` };
}

export function buyPants(p: PlayerProfile, id: PantsId): { ok: boolean; msg: string } {
  const def = PANTS_CATALOG[id];
  if (p.ownedPants.includes(id)) {
    p.equippedPants = id; saveProfile(p);
    return { ok: true, msg: `${def.name} dipakai!` };
  }
  if (!spend(p, def.currency, def.price)) return { ok: false, msg: 'Saldo tidak cukup!' };
  p.ownedPants.push(id); p.equippedPants = id; saveProfile(p);
  return { ok: true, msg: `Berhasil membeli & memakai ${def.name}!` };
}

export function buyGlasses(p: PlayerProfile, id: GlassesId): { ok: boolean; msg: string } {
  const def = GLASSES_CATALOG[id];
  if (p.ownedGlasses.includes(id)) {
    p.glasses = id; saveProfile(p);
    return { ok: true, msg: `${def.name} dipakai!` };
  }
  if (!spend(p, def.currency, def.price)) return { ok: false, msg: 'Saldo tidak cukup!' };
  p.ownedGlasses.push(id); p.glasses = id; saveProfile(p);
  return { ok: true, msg: `Berhasil membeli ${def.name}!` };
}

export function buyMouth(p: PlayerProfile, id: MouthId): { ok: boolean; msg: string } {
  const def = MOUTH_CATALOG[id];
  if (p.ownedMouths.includes(id)) {
    p.mouth = id; saveProfile(p);
    return { ok: true, msg: `${def.name} dipakai!` };
  }
  if (!spend(p, def.currency, def.price)) return { ok: false, msg: 'Saldo tidak cukup!' };
  p.ownedMouths.push(id); p.mouth = id; saveProfile(p);
  return { ok: true, msg: `Berhasil membeli ${def.name}!` };
}

export function buyBubble(p: PlayerProfile, id: BubbleId): { ok: boolean; msg: string } {
  const def = BUBBLE_CATALOG[id];
  if (p.ownedBubbles.includes(id)) {
    p.bubble = id; saveProfile(p);
    return { ok: true, msg: `${def.name} dipakai!` };
  }
  if (!spend(p, def.currency, def.price)) return { ok: false, msg: 'Saldo tidak cukup!' };
  p.ownedBubbles.push(id); p.bubble = id; saveProfile(p);
  return { ok: true, msg: `Berhasil membeli ${def.name}!` };
}

export function buyPet(p: PlayerProfile, id: PetId): { ok: boolean; msg: string } {
  const def = PET_CATALOG[id];
  if (p.ownedPets.includes(id)) {
    p.pet = id;
    saveProfile(p);
    return { ok: true, msg: `${def.name} dipilih!` };
  }
  if (!spend(p, def.currency, def.price)) return { ok: false, msg: 'Saldo tidak cukup!' };
  p.ownedPets.push(id);
  p.pet = id;
  saveProfile(p);
  return { ok: true, msg: `Berhasil membeli ${def.name}!` };
}

export function buyMaterial(p: PlayerProfile, id: MaterialId, qty = 1): { ok: boolean; msg: string } {
  const def = MATERIAL_CATALOG[id];
  if (!spend(p, def.currency, def.price * qty)) return { ok: false, msg: 'Saldo tidak cukup!' };
  addMaterial(p, id, qty);
  saveProfile(p);
  return { ok: true, msg: `+${qty} ${def.name} masuk ke Tas!` };
}

export function performForge(
  p: PlayerProfile,
  target: 'weapon' | 'armor',
  stones: MaterialId[],
  luckCharm: MaterialId | null,
  useProtect: boolean,
): { ok: boolean; succeeded?: boolean; msg: string } {
  const currentLv = target === 'weapon'
    ? (p.weaponLevels[p.equippedWeapon] ?? 0)
    : (p.armorLevels[p.equippedArmor] ?? 0);
  if (currentLv >= 12) return { ok: false, msg: 'Sudah level maksimal (+12)!' };
  if (stones.length === 0) return { ok: false, msg: 'Pilih minimal 1 Batu Tempa di Tas!' };
  const cost = forgeCoinCost(currentLv);
  if (p.coins < cost) return { ok: false, msg: `Koin kurang (butuh ${cost}).` };

  // Verify stock
  const needed = new Map<MaterialId, number>();
  for (const s of stones) needed.set(s, (needed.get(s) ?? 0) + 1);
  if (luckCharm) needed.set(luckCharm, (needed.get(luckCharm) ?? 0) + 1);
  if (useProtect) needed.set('protect', (needed.get('protect') ?? 0) + 1);
  for (const [id, cnt] of needed.entries()) {
    if ((p.materials[id] ?? 0) < cnt) return { ok: false, msg: `Bahan ${MATERIAL_CATALOG[id].name} tidak cukup.` };
  }

  const rate = calcForgeSuccessRate(currentLv, stones, luckCharm);
  p.coins -= cost;
  for (const [id, cnt] of needed.entries()) addMaterial(p, id, -cnt);
  p.forgesDone += 1;

  const succeeded = Math.random() < rate;
  const itemName = target === 'weapon'
    ? WEAPON_CATALOG[p.equippedWeapon].name
    : ARMOR_CATALOG[p.equippedArmor].name;

  if (succeeded) {
    const nextLv = currentLv + 1;
    if (target === 'weapon') p.weaponLevels[p.equippedWeapon] = nextLv;
    else p.armorLevels[p.equippedArmor] = nextLv;
    saveProfile(p);
    return { ok: true, succeeded: true, msg: `🎉 Tempa berhasil! ${itemName} naik menjadi +${nextLv}!` };
  }

  // On high tier (+7..+12) failure drops 1 level unless Segel Pelindung is used
  let dropMsg = 'level tetap aman.';
  if (currentLv >= 7 && !useProtect) {
    const nextLv = Math.max(6, currentLv - 1);
    if (target === 'weapon') p.weaponLevels[p.equippedWeapon] = nextLv;
    else p.armorLevels[p.equippedArmor] = nextLv;
    dropMsg = `level turun ke +${nextLv}. Pakai Segel Pelindung agar aman!`;
  } else if (currentLv >= 7 && useProtect) {
    dropMsg = 'Segel Pelindung menjaga level tetap aman!';
  }
  saveProfile(p);
  return { ok: true, succeeded: false, msg: `Tempa gagal — ${dropMsg}` };
}

/** Combine 4x Batu Tempa tier N into 1x tier N+1 */
export function fuseStones(p: PlayerProfile, stoneId: MaterialId): { ok: boolean; msg: string } {
  const idx = STONE_ORDER.indexOf(stoneId);
  if (idx < 0 || idx >= STONE_ORDER.length - 1) return { ok: false, msg: 'Batu ini tidak bisa dipadu lebih tinggi.' };
  if ((p.materials[stoneId] ?? 0) < 4) return { ok: false, msg: 'Butuh 4 batu sejenis untuk memadu!' };
  const nextId = STONE_ORDER[idx + 1];
  addMaterial(p, stoneId, -4);
  addMaterial(p, nextId, 1);
  saveProfile(p);
  return { ok: true, msg: `✨ Sukses Memadu! Mendapat 1× ${MATERIAL_CATALOG[nextId].name}!` };
}

/** Socket a stat gem into equipped weapon or armor (max 4 sockets each) */
export function socketGem(p: PlayerProfile, target: 'weapon' | 'armor', gemId: MaterialId): { ok: boolean; msg: string } {
  const def = MATERIAL_CATALOG[gemId];
  if (!def || def.kind !== 'gem') return { ok: false, msg: 'Hanya Permata yang bisa dipasang.' };
  if ((p.materials[gemId] ?? 0) < 1) return { ok: false, msg: `${def.name} kosong di Tas.` };
  const current = target === 'weapon'
    ? (p.weaponSockets[p.equippedWeapon] ?? [])
    : (p.armorSockets[p.equippedArmor] ?? []);
  const arr = [...current];
  if (arr.length >= 4) return { ok: false, msg: 'Semua 4 slot permata pada gear ini sudah penuh!' };
  addMaterial(p, gemId, -1);
  arr.push(gemId);
  if (target === 'weapon') p.weaponSockets[p.equippedWeapon] = arr;
  else p.armorSockets[p.equippedArmor] = arr;
  saveProfile(p);
  return { ok: true, msg: `💎 ${def.name} terpasang permanen!` };
}

export function smeltMaterial(p: PlayerProfile, id: MaterialId): { ok: boolean; msg: string } {
  const def = MATERIAL_CATALOG[id];
  if (!def || (p.materials[id] ?? 0) < 1) return { ok: false, msg: 'Bahan tidak tersedia di Tas.' };
  addMaterial(p, id, -1);
  p.coins += def.smeltGold;
  saveProfile(p);
  return { ok: true, msg: `🔥 Melebur 1× ${def.name} → +${def.smeltGold} Koin!` };
}

export function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

export function toggleLoadoutItem(p: PlayerProfile, itemId: ItemId): { ok: boolean; msg: string } {
  if (!Array.isArray(p.loadoutItems)) p.loadoutItems = ['teleport', 'heal', 'nuke'];
  const idx = p.loadoutItems.indexOf(itemId);
  if (idx >= 0) {
    if (p.loadoutItems.length <= 1) return { ok: false, msg: 'Minimal bawa 1 barang!' };
    p.loadoutItems.splice(idx, 1);
    saveProfile(p);
    return { ok: true, msg: 'Barang dilepas dari tas tempur.' };
  }
  if (p.loadoutItems.length >= 3) {
    p.loadoutItems.shift();
  }
  p.loadoutItems.push(itemId);
  saveProfile(p);
  return { ok: true, msg: 'Barang bawaan diperbarui!' };
}

export function applyGachaReward(p: PlayerProfile, card: GachaCard): string {
  if (card.kind === 'mat' && card.matId) {
    addMaterial(p, card.matId, card.amount);
    saveProfile(p);
    return `${card.label}`;
  }
  if (card.kind === 'gold') {
    p.coins += card.amount;
    saveProfile(p);
    return `+${card.amount} Koin Emas`;
  }
  if (card.kind === 'gem') {
    p.gems += card.amount;
    saveProfile(p);
    return `+${card.amount} Bintang Madu`;
  }
  if (card.kind === 'weapon' && card.weaponId) {
    if (p.ownedWeapons.includes(card.weaponId)) {
      p.gems += 120;
      saveProfile(p);
      return `${card.label} (duplikat → +120 Bintang Madu)`;
    }
    p.ownedWeapons.push(card.weaponId);
    p.weaponLevels[card.weaponId] = 0;
    saveProfile(p);
    return `Senjata Langka: ${card.label}!`;
  }
  if (card.kind === 'wing' && card.wingId) {
    if (p.ownedWings.includes(card.wingId)) {
      p.gems += 95;
      saveProfile(p);
      return `${card.label} (duplikat → +95 Bintang Madu)`;
    }
    p.ownedWings.push(card.wingId);
    saveProfile(p);
    return `Sayap Langka: ${card.label}!`;
  }
  saveProfile(p);
  return card.label;
}

export function claimDailyCheckin(p: PlayerProfile): { ok: boolean; msg: string } {
  const today = todayStamp();
  if (p.lastCheckinDate === today) return { ok: false, msg: 'Hadiah kehadiran hari ini sudah diambil!' };
  p.lastCheckinDate = today;
  p.checkinStreak += 1;
  const gold = 180 + Math.min(6, p.checkinStreak - 1) * 40;
  const gems = 20 + Math.min(6, p.checkinStreak - 1) * 5;
  p.coins += gold;
  p.gems += gems;
  addMaterial(p, 'stone_2', 2);
  addMaterial(p, 'luck_15', 1);
  saveProfile(p);
  return { ok: true, msg: `🎁 Kehadiran Hari #${p.checkinStreak}! +${gold} Koin, +${gems} Bintang Madu, +2 Batu Lv.2, +1 Jimat Hoki!` };
}
