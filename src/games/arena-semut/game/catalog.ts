import type {
  ArmorId,
  BossKind,
  BubbleId,
  CurrencyKind,
  EarStyleId,
  EyeStyleId,
  GachaCard,
  GachaRarity,
  GlassesId,
  HatId,
  MapId,
  MaterialId,
  MouthId,
  PantsId,
  PetId,
  PlayerProfile,
  WeaponId,
  WeaponItemId,
  WingId,
} from './types';

export interface WeaponCatalogItem {
  id: WeaponItemId;
  name: string;
  archetype: WeaponId;
  stars: number; // 1..5
  atk: number;
  def: number;
  hp: number;
  luck: number;
  currency: CurrencyKind;
  price: number;
  color: string;
  accent: string;
  desc: string;
}

export interface ArmorCatalogItem {
  id: ArmorId;
  name: string;
  stars: number; // 1..5
  atk: number;
  def: number;
  hp: number;
  luck: number;
  currency: CurrencyKind;
  price: number;
  color: string;
  trim: string;
  desc: string;
}

export interface AccessoryItem<T extends string> {
  id: T;
  name: string;
  stars: number;
  currency: CurrencyKind;
  price: number;
  color: string;
  bonusDef: number;
  bonusHp: number;
  bonusAtk: number;
  bonusDmg?: number;
  desc: string;
}

export interface MaterialCatalogItem {
  id: MaterialId;
  name: string;
  kind: 'stone' | 'gem' | 'luck' | 'protect';
  tier: number;
  currency: CurrencyKind;
  price: number;
  color: string;
  glow: string;
  // For stones: base success weight per stone
  forgePower?: number;
  // For luck charms: bonus success rate (0..1)
  luckBonus?: number;
  // For stat gems: permanent bonus when fused
  statAtk?: number;
  statDef?: number;
  statHp?: number;
  // Smelt gold value
  smeltGold: number;
  desc: string;
}

export interface ExpeditionStage {
  stage: number;
  name: string;
  bossName: string;
  bossKind: BossKind;
  bossAccent: string;
  mapId: MapId;
  bossHp: number;
  bossColor: string;
  difficulty: 'easy' | 'normal' | 'hard';
  rewardCoins: number;
  rewardGems: number;
  rewardXp: number;
  rewardStones: MaterialId[];
  desc: string;
}

export const WEAPON_CATALOG: Record<WeaponItemId, WeaponCatalogItem> = {
  ketapel_kayu: {
    id: 'ketapel_kayu',
    name: 'Meriam Kayu',
    archetype: 'bazooka',
    stars: 1,
    atk: 18,
    def: 0,
    hp: 40,
    luck: 2,
    currency: 'gold',
    price: 0,
    color: '#92400e',
    accent: '#fbbf24',
    desc: 'Senjata awal ringan dan mudah dikendalikan.',
  },
  biji_ek: {
    id: 'biji_ek',
    name: 'Mortir Biji Ek',
    archetype: 'mortar',
    stars: 1,
    atk: 26,
    def: 2,
    hp: 60,
    luck: 2,
    currency: 'gold',
    price: 0,
    color: '#78350f',
    accent: '#d97706',
    desc: 'Mortir bulat klasik dengan kawah besar.',
  },
  bom_semangka: {
    id: 'bom_semangka',
    name: 'Meriam Semangka',
    archetype: 'mortar',
    stars: 2,
    atk: 46,
    def: 8,
    hp: 110,
    luck: 4,
    currency: 'gold',
    price: 420,
    color: '#16a34a',
    accent: '#fb7185',
    desc: 'Buah semangka segar berdaya ledak mantap!',
  },
  granat_nanas: {
    id: 'granat_nanas',
    name: 'Granat Nanas',
    archetype: 'cluster',
    stars: 3,
    atk: 54,
    def: 6,
    hp: 120,
    luck: 10,
    currency: 'gem',
    price: 75,
    color: '#f59e0b',
    accent: '#22c55e',
    desc: 'Pecah menjadi 3 duri nanas tajam di puncak.',
  },
  meriam_cabai: {
    id: 'meriam_cabai',
    name: 'Bazooka Cabai',
    archetype: 'bazooka',
    stars: 3,
    atk: 62,
    def: 5,
    hp: 100,
    luck: 8,
    currency: 'gold',
    price: 680,
    color: '#dc2626',
    accent: '#fde047',
    desc: 'Pedas! Cepat meluncur dan merobek tanah.',
  },
  lontar_durian: {
    id: 'lontar_durian',
    name: 'Lontar Durian',
    archetype: 'cluster',
    stars: 4,
    atk: 78,
    def: 12,
    hp: 180,
    luck: 12,
    currency: 'gem',
    price: 135,
    color: '#84cc16',
    accent: '#fde047',
    desc: 'Raja buah berduri! Pecahannya menyapu luas.',
  },
  kendi_madu: {
    id: 'kendi_madu',
    name: 'Mortir Madu Emas',
    archetype: 'mortar',
    stars: 4,
    atk: 88,
    def: 18,
    hp: 210,
    luck: 14,
    currency: 'gem',
    price: 180,
    color: '#eab308',
    accent: '#fef08a',
    desc: 'Ledakan madu lengket emas berkilau penuh daya.',
  },
  petir_surya: {
    id: 'petir_surya',
    name: 'Busur Surya',
    archetype: 'cluster',
    stars: 5,
    atk: 112,
    def: 20,
    hp: 260,
    luck: 20,
    currency: 'gem',
    price: 290,
    color: '#06b6d4',
    accent: '#fde047',
    desc: 'Senjata legendaris bertenaga cahaya matahari!',
  },
  roket_bambu: {
    id: 'roket_bambu',
    name: 'Meriam Bambu',
    archetype: 'cluster',
    stars: 2,
    atk: 42,
    def: 4,
    hp: 95,
    luck: 6,
    currency: 'gold',
    price: 360,
    color: '#65a30d',
    accent: '#f97316',
    desc: 'Petasan bambu klasik yang pecah jadi 3 percikan api!',
  },
  apel_es: {
    id: 'apel_es',
    name: 'Apel Kristal Es',
    archetype: 'bazooka',
    stars: 3,
    atk: 68,
    def: 12,
    hp: 155,
    luck: 10,
    currency: 'gold',
    price: 820,
    color: '#0284c7',
    accent: '#e0f2fe',
    desc: 'Lemparan buah apel es beku yang menusuk pertahanan lawan!',
  },
  semangka_emas: {
    id: 'semangka_emas',
    name: 'Semangka Emas',
    archetype: 'mortar',
    stars: 4,
    atk: 96,
    def: 14,
    hp: 230,
    luck: 16,
    currency: 'gem',
    price: 215,
    color: '#eab308',
    accent: '#f43f5e',
    desc: 'Buah semangka sultan berlapis emas berdaya ledak dahsyat!',
  },
  naga_kristal: {
    id: 'naga_kristal',
    name: 'Meriam Naga Kristal',
    archetype: 'mortar',
    stars: 5,
    atk: 126,
    def: 24,
    hp: 310,
    luck: 22,
    currency: 'gem',
    price: 360,
    color: '#7c3aed',
    accent: '#fde047',
    desc: 'Senjata puncak berkepala naga ametis penuh kilau bintang!',
  },
};

export const FRUIT_WEAPON_IDS = new Set<WeaponItemId>([
  'biji_ek',
  'bom_semangka',
  'granat_nanas',
  'meriam_cabai',
  'lontar_durian',
  'kendi_madu',
  'apel_es',
  'semangka_emas',
]);

/** Visual weapon tier evolution at +6, +9, and +12! */
export function getWeaponEvolution(
  weaponId: WeaponItemId,
  level: number,
): { tier: 0 | 1 | 2 | 3; color: string; accent: string; glow: string; badge: string } {
  const base = WEAPON_CATALOG[weaponId] ?? WEAPON_CATALOG.ketapel_kayu;
  if (level >= 12) {
    return { tier: 3, color: '#fef08a', accent: '#ec4899', glow: '#fde047', badge: '✦ Mitos +12' };
  }
  if (level >= 9) {
    return { tier: 2, color: '#a855f7', accent: '#fde047', glow: '#c084fc', badge: '◆ Epik +9' };
  }
  if (level >= 6) {
    return { tier: 1, color: '#0ea5e9', accent: '#e0f2fe', glow: '#38bdf8', badge: '★ Safir +6' };
  }
  return { tier: 0, color: base.color, accent: base.accent, glow: 'transparent', badge: '' };
}

export const ARMOR_CATALOG: Record<ArmorId, ArmorCatalogItem> = {
  tunik_daun: {
    id: 'tunik_daun',
    name: 'Tunik Daun',
    stars: 1,
    atk: 0,
    def: 10,
    hp: 90,
    luck: 2,
    currency: 'gold',
    price: 0,
    color: '#22c55e',
    trim: '#bbf7d0',
    desc: 'Baju daun segar ringan khas koloni semut.',
  },
  rompi_kulit: {
    id: 'rompi_kulit',
    name: 'Rompi Penjelajah',
    stars: 2,
    atk: 6,
    def: 24,
    hp: 170,
    luck: 4,
    currency: 'gold',
    price: 280,
    color: '#b45309',
    trim: '#fde68a',
    desc: 'Rompi kulit tangguh dengan sabuk kuningan.',
  },
  zirah_kumbang: {
    id: 'zirah_kumbang',
    name: 'Zirah Kumbang',
    stars: 3,
    atk: 10,
    def: 40,
    hp: 290,
    luck: 6,
    currency: 'gold',
    price: 590,
    color: '#0284c7',
    trim: '#bae6fd',
    desc: 'Pelindung cangkang biru mengilap anti ledakan.',
  },
  jubah_madu: {
    id: 'jubah_madu',
    name: 'Jubah Madu',
    stars: 3,
    atk: 14,
    def: 48,
    hp: 360,
    luck: 14,
    currency: 'gem',
    price: 90,
    color: '#f59e0b',
    trim: '#fef9c3',
    desc: 'Jubah emas berhias madu dengan keberuntungan tinggi.',
  },
  baju_api: {
    id: 'baju_api',
    name: 'Armor Bara Naga',
    stars: 4,
    atk: 24,
    def: 66,
    hp: 490,
    luck: 10,
    currency: 'gem',
    price: 165,
    color: '#dc2626',
    trim: '#fde047',
    desc: 'Pelat baja merah membara berenergi tempur tinggi.',
  },
  zirah_surya: {
    id: 'zirah_surya',
    name: 'Zirah Kristal Surya',
    stars: 5,
    atk: 34,
    def: 88,
    hp: 680,
    luck: 18,
    currency: 'gem',
    price: 260,
    color: '#0ea5e9',
    trim: '#fef08a',
    desc: 'Armor puncak berlapis kristal biru & emas suci.',
  },
};

export const PANTS_CATALOG: Record<PantsId, AccessoryItem<PantsId> & { trim: string }> = {
  celana_kain: { id: 'celana_kain', name: 'Celana Kain', stars: 1, currency: 'gold', price: 0, color: '#64748b', trim: '#cbd5e1', bonusAtk: 0, bonusDef: 5, bonusHp: 45, desc: 'Celana santai ringan untuk melompat.' },
  celana_penjelajah: { id: 'celana_penjelajah', name: 'Celana Petualang', stars: 2, currency: 'gold', price: 220, color: '#92400e', trim: '#fde68a', bonusAtk: 4, bonusDef: 14, bonusHp: 95, desc: 'Celana kulit cokelat lengkap dengan sepatu bot.' },
  celana_zirah: { id: 'celana_zirah', name: 'Pelindung Kaki Besi', stars: 3, currency: 'gold', price: 480, color: '#0369a1', trim: '#bae6fd', bonusAtk: 6, bonusDef: 24, bonusHp: 155, desc: 'Pelat lutut baja biru kuat menahan ledakan.' },
  celana_bara: { id: 'celana_bara', name: 'Legging Bara Naga', stars: 4, currency: 'gem', price: 95, color: '#b91c1c', trim: '#fde047', bonusAtk: 14, bonusDef: 34, bonusHp: 240, desc: 'Pelindung kaki merah menyala penambah ATK.' },
  celana_surya: { id: 'celana_surya', name: 'Greaves Kristal Surya', stars: 5, currency: 'gem', price: 165, color: '#0284c7', trim: '#fef08a', bonusAtk: 22, bonusDef: 48, bonusHp: 340, desc: 'Pelindung kaki legendaris berlapis kristal!' },
};

export const GLASSES_CATALOG: Record<GlassesId, AccessoryItem<GlassesId>> = {
  none: { id: 'none', name: 'Tanpa Kacamata', stars: 0, currency: 'gold', price: 0, color: 'transparent', bonusAtk: 0, bonusDef: 0, bonusHp: 0, desc: 'Mata asli ceria.' },
  bulat: { id: 'bulat', name: 'Kacamata Bulat', stars: 1, currency: 'gold', price: 110, color: '#78350f', bonusAtk: 3, bonusDef: 2, bonusHp: 25, desc: 'Gaya cendekiawan imut era klasik.' },
  hitam: { id: 'hitam', name: 'Kacamata Keren', stars: 2, currency: 'gold', price: 240, color: '#0f172a', bonusAtk: 8, bonusDef: 4, bonusHp: 45, desc: 'Hitam mengilap anti silau matahari.' },
  goggle: { id: 'goggle', name: 'Goggle Pilot', stars: 3, currency: 'gem', price: 55, color: '#0284c7', bonusAtk: 12, bonusDef: 8, bonusHp: 75, desc: 'Lensa biru penembak jitu angin!' },
  bintang: { id: 'bintang', name: 'Kacamata Bintang', stars: 4, currency: 'gem', price: 105, color: '#ec4899', bonusAtk: 18, bonusDef: 10, bonusHp: 110, desc: 'Gaya pop bintang berkilau di arena.' },
};

export const EYE_STYLES: Array<{ id: EyeStyleId; name: string; desc: string }> = [
  { id: 'besar', name: 'Besar Imut', desc: 'Mata oval besar khas semut ceria!' },
  { id: 'ceria', name: 'Berbinar', desc: 'Mata penuh cahaya bintang berkilau.' },
  { id: 'keren', name: 'Fokus Tajam', desc: 'Tatapan berani siap menembak.' },
  { id: 'imut', name: 'Senyum ^ ^', desc: 'Mata melengkung penuh tawa!' },
  { id: 'ngantuk', name: 'Santai Kalem', desc: 'Ekspresi rileks tapi jago bidik.' },
  { id: 'hati', name: 'Mata Hati', desc: 'Pupil hati pink super menggemaskan!' },
];

export const EAR_STYLES: Array<{ id: EarStyleId; name: string; desc: string }> = [
  { id: 'pentol', name: 'Antena Pentol', desc: 'Antena semut klasik melengkung lucu.' },
  { id: 'lengkung', name: 'Antena Lentik', desc: 'Antena tipis lentik elegan.' },
  { id: 'kelinci', name: 'Telinga Kelinci', desc: 'Telinga panjang imut bernuansa pink!' },
  { id: 'kucing', name: 'Telinga Kucing', desc: 'Telinga runcing mungil menggemaskan.' },
  { id: 'tanduk', name: 'Tanduk Mini', desc: 'Tanduk emas kecil gagah.' },
  { id: 'daun', name: 'Tunas Daun', desc: 'Daun hijau segar tumbuh di kepala!' },
];

export const MOUTH_CATALOG: Record<MouthId, AccessoryItem<MouthId>> = {
  senyum: { id: 'senyum', name: 'Senyum Ceria', stars: 1, currency: 'gold', price: 0, color: '#fb7185', bonusAtk: 0, bonusDef: 0, bonusHp: 10, desc: 'Senyum lebar ramah semut muda.' },
  seringai: { id: 'seringai', name: 'Seringai Jagoan', stars: 1, currency: 'gold', price: 0, color: '#f59e0b', bonusAtk: 0, bonusDef: 0, bonusHp: 10, desc: 'Ekspresi percaya diri sebelum menembak.' },
  kaget: { id: 'kaget', name: 'Mulut Imut O', stars: 1, currency: 'gold', price: 0, color: '#fb7185', bonusAtk: 0, bonusDef: 0, bonusHp: 10, desc: 'Mulut mungil terkejut yang lucu!' },
  lidah: { id: 'lidah', name: 'Melet Lucu', stars: 1, currency: 'gold', price: 0, color: '#f43f5e', bonusAtk: 0, bonusDef: 0, bonusHp: 10, desc: 'Gaya jail melet santai!' },
  kucing_w: { id: 'kucing_w', name: 'Mulut Kucing :3', stars: 1, currency: 'gold', price: 0, color: '#ec4899', bonusAtk: 0, bonusDef: 0, bonusHp: 10, desc: 'Ekspresi manis berbentuk :3.' },
  kumis: { id: 'kumis', name: 'Kumis Kapten', stars: 2, currency: 'gold', price: 190, color: '#451a03', bonusAtk: 7, bonusDef: 5, bonusHp: 40, desc: 'Kumis tebal gagah sang kapten.' },
  masker: { id: 'masker', name: 'Masker Ninja', stars: 3, currency: 'gem', price: 50, color: '#334155', bonusAtk: 13, bonusDef: 9, bonusHp: 65, desc: 'Menutup mulut dengan kain tempur keren.' },
  permen: { id: 'permen', name: 'Lollipop Madu', stars: 3, currency: 'gem', price: 70, color: '#f43f5e', bonusAtk: 11, bonusDef: 6, bonusHp: 85, desc: 'Permen manis yang selalu digigit santai!' },
};

export const BUBBLE_CATALOG: Record<BubbleId, AccessoryItem<BubbleId> & { bg: string; border: string; text: string }> = {
  klasik: { id: 'klasik', name: 'Balon Klasik', stars: 1, currency: 'gold', price: 0, color: '#ffffff', bg: '#fffdf5', border: '#3b1e0a', text: '#3b1e0a', bonusAtk: 0, bonusDef: 0, bonusHp: 0, desc: 'Gelembung chat krem bersih standar.' },
  awan: { id: 'awan', name: 'Balon Awan', stars: 2, currency: 'gold', price: 180, color: '#7dd3fc', bg: '#e0f2fe', border: '#0284c7', text: '#0c4a6e', bonusAtk: 2, bonusDef: 3, bonusHp: 25, desc: 'Gelembung biru langit lembut.' },
  api: { id: 'api', name: 'Balon Bara', stars: 3, currency: 'gem', price: 48, color: '#f97316', bg: '#fff7ed', border: '#ea580c', text: '#9a3412', bonusAtk: 8, bonusDef: 4, bonusHp: 40, desc: 'Bingkai api membara penuh semangat!' },
  bintang: { id: 'bintang', name: 'Balon Pelangi', stars: 4, currency: 'gem', price: 80, color: '#c084fc', bg: '#faf5ff', border: '#9333ea', text: '#581c87', bonusAtk: 10, bonusDef: 8, bonusHp: 65, desc: 'Gelembung ungu ajaib bertabur bintang.' },
  kerajaan: { id: 'kerajaan', name: 'Balon Kerajaan', stars: 5, currency: 'gem', price: 130, color: '#fbbf24', bg: '#fefce8', border: '#b45309', text: '#78350f', bonusAtk: 14, bonusDef: 12, bonusHp: 95, desc: 'Gelembung emas mewah milik juara!' },
};

export const HAT_CATALOG: Record<HatId, AccessoryItem<HatId>> = {
  explorer: { id: 'explorer', name: 'Helm Penjelajah', stars: 1, currency: 'gold', price: 0, color: '#fde047', bonusAtk: 2, bonusDef: 4, bonusHp: 20, desc: 'Helm kuning favorit prajurit muda.' },
  bandana: { id: 'bandana', name: 'Bandana Api', stars: 2, currency: 'gold', price: 180, color: '#e11d48', bonusAtk: 8, bonusDef: 6, bonusHp: 45, desc: 'Ikat kepala merah bersemangat.' },
  wizard: { id: 'wizard', name: 'Topi Bintang', stars: 3, currency: 'gem', price: 65, color: '#6d28d9', bonusAtk: 14, bonusDef: 10, bonusHp: 75, desc: 'Topi kerucut ungu bertabur bintang.' },
  crown: { id: 'crown', name: 'Mahkota Emas', stars: 4, currency: 'gem', price: 140, color: '#fbbf24', bonusAtk: 20, bonusDef: 16, bonusHp: 120, desc: 'Mahkota juara penguasa arena.' },
  samurai: { id: 'samurai', name: 'Helm Tanduk', stars: 5, currency: 'gem', price: 190, color: '#1e293b', bonusAtk: 28, bonusDef: 24, bonusHp: 160, desc: 'Helm tempur bertanduk emas legendaris.' },
};

export const WING_CATALOG: Record<WingId, AccessoryItem<WingId>> = {
  none: { id: 'none', name: 'Tanpa Sayap', stars: 0, currency: 'gold', price: 0, color: 'transparent', bonusAtk: 0, bonusDef: 0, bonusHp: 0, desc: 'Tanpa hiasan punggung.' },
  fairy: { id: 'fairy', name: 'Sayap Peri', stars: 1, currency: 'gold', price: 0, color: '#7dd3fc', bonusAtk: 2, bonusDef: 3, bonusHp: 25, desc: 'Sayap biru lembut berkilau.' },
  angel: { id: 'angel', name: 'Sayap Awan', stars: 2, currency: 'gold', price: 360, color: '#f8fafc', bonusAtk: 6, bonusDef: 10, bonusHp: 80, desc: 'Sayap bulu putih sejuk.' },
  fire: { id: 'fire', name: 'Sayap Bara', stars: 4, currency: 'gem', price: 120, color: '#f97316', bonusAtk: 18, bonusDef: 12, bonusHp: 110, desc: 'Sayap api menyala saat melayang.' },
  crystal: { id: 'crystal', name: 'Sayap Kristal', stars: 5, currency: 'gem', price: 210, color: '#22d3ee', bonusAtk: 26, bonusDef: 20, bonusHp: 160, desc: 'Sayap kristal pelangi super keren!' },
};

export const PET_CATALOG: Record<PetId, AccessoryItem<PetId>> = {
  none: { id: 'none', name: 'Tanpa Pet', stars: 0, currency: 'gold', price: 0, color: 'transparent', bonusAtk: 0, bonusDef: 0, bonusHp: 0, bonusDmg: 0, desc: 'Bertarung sendiri.' },
  ladybug: { id: 'ladybug', name: 'Kumbang Merah', stars: 1, currency: 'gold', price: 0, color: '#ef4444', bonusAtk: 4, bonusDef: 4, bonusHp: 30, bonusDmg: 55, desc: 'Pendamping ceria penembak bola bantu.' },
  bee: { id: 'bee', name: 'Lebah Madu', stars: 2, currency: 'gold', price: 420, color: '#facc15', bonusAtk: 10, bonusDef: 6, bonusHp: 55, bonusDmg: 72, desc: 'Serangan sengat ekstra tiap giliran.' },
  firefly: { id: 'firefly', name: 'Kunang Cahaya', stars: 3, currency: 'gem', price: 110, color: '#38bdf8', bonusAtk: 14, bonusDef: 10, bonusHp: 90, bonusDmg: 88, desc: 'Menembakkan orb cahaya akurat.' },
  dragonfly: { id: 'dragonfly', name: 'Capung Kristal', stars: 5, currency: 'gem', price: 220, color: '#10b981', bonusAtk: 22, bonusDef: 16, bonusHp: 140, bonusDmg: 110, desc: 'Pet tercepat dengan damage bantuan besar.' },
};

export const MATERIAL_CATALOG: Record<MaterialId, MaterialCatalogItem> = {
  stone_1: { id: 'stone_1', name: 'Batu Tempa Lv.1', kind: 'stone', tier: 1, currency: 'gold', price: 35, color: '#a8a29e', glow: '#f5f5f4', forgePower: 14, smeltGold: 15, desc: 'Bahan dasar untuk memperkuat senjata & baju.' },
  stone_2: { id: 'stone_2', name: 'Batu Tempa Lv.2', kind: 'stone', tier: 2, currency: 'gold', price: 85, color: '#22c55e', glow: '#bbf7d0', forgePower: 28, smeltGold: 38, desc: 'Batu hijau zamrud, peluang sukses lebih tinggi.' },
  stone_3: { id: 'stone_3', name: 'Batu Tempa Lv.3', kind: 'stone', tier: 3, currency: 'gold', price: 210, color: '#0ea5e9', glow: '#bae6fd', forgePower: 46, smeltGold: 95, desc: 'Batu safir kuat untuk tempa tingkat menengah.' },
  stone_4: { id: 'stone_4', name: 'Batu Tempa Lv.4', kind: 'stone', tier: 4, currency: 'gem', price: 25, color: '#a855f7', glow: '#e9d5ff', forgePower: 72, smeltGold: 220, desc: 'Batu ametis langka untuk tempa +7 ke atas.' },
  stone_5: { id: 'stone_5', name: 'Batu Tempa Lv.5', kind: 'stone', tier: 5, currency: 'gem', price: 52, color: '#f59e0b', glow: '#fef08a', forgePower: 105, smeltGold: 480, desc: 'Batu emas murni, terbaik untuk tempa +12!' },
  gem_merah: { id: 'gem_merah', name: 'Permata Bara', kind: 'gem', tier: 2, currency: 'gold', price: 130, color: '#ef4444', glow: '#fecaca', statAtk: 9, smeltGold: 60, desc: 'Dipasang di slot gear: permanen +9 ATK.' },
  gem_biru: { id: 'gem_biru', name: 'Permata Angin', kind: 'gem', tier: 2, currency: 'gold', price: 130, color: '#3b82f6', glow: '#bfdbfe', statDef: 7, statHp: 30, smeltGold: 60, desc: 'Dipasang di slot gear: +7 DEF & +30 HP.' },
  gem_hijau: { id: 'gem_hijau', name: 'Permata Daun', kind: 'gem', tier: 2, currency: 'gold', price: 130, color: '#10b981', glow: '#a7f3d0', statHp: 65, smeltGold: 60, desc: 'Dipasang di slot gear: permanen +65 HP.' },
  gem_ungu: { id: 'gem_ungu', name: 'Permata Bintang', kind: 'gem', tier: 3, currency: 'gem', price: 22, color: '#8b5cf6', glow: '#ddd6fe', statAtk: 7, statDef: 5, statHp: 35, smeltGold: 180, desc: 'Permata serba bisa: +7 ATK, +5 DEF, +35 HP.' },
  luck_15: { id: 'luck_15', name: 'Jimat Hoki +15%', kind: 'luck', tier: 1, currency: 'gold', price: 140, color: '#ec4899', glow: '#fbcfe8', luckBonus: 0.15, smeltGold: 65, desc: 'Tambahan +15% peluang sukses saat tempa.' },
  luck_25: { id: 'luck_25', name: 'Jimat Hoki +25%', kind: 'luck', tier: 2, currency: 'gem', price: 26, color: '#f43f5e', glow: '#fecdd3', luckBonus: 0.25, smeltGold: 190, desc: 'Tambahan +25% peluang sukses saat tempa!' },
  protect: { id: 'protect', name: 'Segel Pelindung', kind: 'protect', tier: 3, currency: 'gem', price: 32, color: '#06b6d4', glow: '#cffafe', smeltGold: 220, desc: 'Melindungi senjata/baju agar level tidak turun saat gagal (+7..+12).' },
};

export const STONE_ORDER: MaterialId[] = ['stone_1', 'stone_2', 'stone_3', 'stone_4', 'stone_5'];
export const GEM_ORDER: MaterialId[] = ['gem_merah', 'gem_biru', 'gem_hijau', 'gem_ungu'];
export const CHARM_ORDER: MaterialId[] = ['luck_15', 'luck_25', 'protect'];

export const EXPEDITION_STAGES: ExpeditionStage[] = [
  {
    stage: 1,
    name: 'Istana Selir Kupu',
    bossName: 'Selir Kupu',
    bossKind: 'butterfly',
    bossAccent: '#fde047',
    mapId: 'exp_butterfly',
    bossHp: 1400,
    bossColor: '#ec4899',
    difficulty: 'easy',
    rewardCoins: 190,
    rewardGems: 20,
    rewardXp: 75,
    rewardStones: ['stone_1', 'stone_1', 'stone_2'],
    desc: 'Lawan Selir Kupu bersayap sutra di tengah kabut bunga sakura.',
  },
  {
    stage: 2,
    name: 'Ngarai Ahli',
    bossName: 'Master Ngarai Ahli',
    bossKind: 'sage',
    bossAccent: '#5eead4',
    mapId: 'exp_sage',
    bossHp: 1950,
    bossColor: '#0f766e',
    difficulty: 'normal',
    rewardCoins: 280,
    rewardGems: 32,
    rewardXp: 110,
    rewardStones: ['stone_2', 'stone_2', 'gem_biru'],
    desc: 'Hati-hati pusaran angin & jurang air terjun di tebing batu giok!',
  },
  {
    stage: 3,
    name: 'Benteng Raja Siluman',
    bossName: 'Raja Siluman',
    bossKind: 'demon',
    bossAccent: '#f97316',
    mapId: 'exp_demon',
    bossHp: 2550,
    bossColor: '#991b1b',
    difficulty: 'hard',
    rewardCoins: 390,
    rewardGems: 48,
    rewardXp: 145,
    rewardStones: ['stone_3', 'stone_3', 'gem_merah', 'luck_15'],
    desc: 'Raja bertanduk dengan serangan meteor api di benteng gerhana!',
  },
  {
    stage: 4,
    name: 'Taman Ratu Kupu',
    bossName: 'Permaisuri Kupu',
    bossKind: 'butterfly',
    bossAccent: '#f9a8d4',
    mapId: 'mushroom',
    bossHp: 3050,
    bossColor: '#9333ea',
    difficulty: 'hard',
    rewardCoins: 510,
    rewardGems: 68,
    rewardXp: 185,
    rewardStones: ['stone_3', 'stone_4', 'luck_25', 'protect'],
    desc: 'Kupu-kupu mistis bercahaya dengan rentetan kelopak mematikan!',
  },
  {
    stage: 5,
    name: 'Tahta Kaisar Siluman',
    bossName: 'Kaisar Siluman',
    bossKind: 'demon',
    bossAccent: '#fbbf24',
    mapId: 'exp_demon',
    bossHp: 3700,
    bossColor: '#450a0a',
    difficulty: 'hard',
    rewardCoins: 780,
    rewardGems: 115,
    rewardXp: 250,
    rewardStones: ['stone_4', 'stone_5', 'gem_ungu', 'protect'],
    desc: 'Ujian puncak Ngarai Ekspedisi — hadiah legendaris melimpah!',
  },
];

export interface QuestDef {
  id: string;
  title: string;
  desc: string;
  check: (p: PlayerProfile) => { cur: number; goal: number };
  rewardCoins: number;
  rewardGems: number;
  rewardMat?: MaterialId;
}

export const QUESTS: QuestDef[] = [
  {
    id: 'q_win1',
    title: 'Kemenangan Pertama',
    desc: 'Menangkan 1 pertempuran apa pun.',
    check: (p) => ({ cur: Math.min(1, p.wins), goal: 1 }),
    rewardCoins: 160,
    rewardGems: 15,
    rewardMat: 'stone_2',
  },
  {
    id: 'q_forge1',
    title: 'Pandai Besi Muda',
    desc: 'Lakukan tempa senjata atau baju 1 kali.',
    check: (p) => ({ cur: Math.min(1, p.forgesDone), goal: 1 }),
    rewardCoins: 140,
    rewardGems: 12,
    rewardMat: 'luck_15',
  },
  {
    id: 'q_boss1',
    title: 'Penakluk Ekspedisi',
    desc: 'Kalahkan 1 Boss di Ngarai Ekspedisi.',
    check: (p) => ({ cur: Math.min(1, p.bossWins), goal: 1 }),
    rewardCoins: 260,
    rewardGems: 30,
    rewardMat: 'stone_3',
  },
  {
    id: 'q_win5',
    title: 'Prajurit Tangguh',
    desc: 'Kumpulkan total 5 kemenangan.',
    check: (p) => ({ cur: Math.min(5, p.wins), goal: 5 }),
    rewardCoins: 420,
    rewardGems: 55,
    rewardMat: 'stone_4',
  },
];

export const BODY_COLORS: Array<{ hex: string; label: string }> = [
  // Matching classic warm/earthy/vivid grid + beloved Pink/Sakura!
  { hex: '#d6c1a3', label: 'Krem' },
  { hex: '#f6a080', label: 'Peach' },
  { hex: '#e67a2e', label: 'Oranye Bata' },
  { hex: '#f7c966', label: 'Kuning Madu' },
  { hex: '#f97316', label: 'Oranye' },
  { hex: '#b57e46', label: 'Karamel' },
  { hex: '#694735', label: 'Cokelat' },
  { hex: '#b33b24', label: 'Merah Bata' },
  { hex: '#22c55e', label: 'Hijau' },
  { hex: '#0ea5e9', label: 'Biru' },
  { hex: '#3b5ba5', label: 'Biru Tua' },
  { hex: '#737373', label: 'Abu' },
  { hex: '#5ab4e5', label: 'Langit' },
  { hex: '#ec4899', label: 'Pink' },
  { hex: '#f472b6', label: 'Sakura' },
];

/** Rare Expedition post-victory 8-card gacha roller with scarce rare/epic/mythic drop rates! */
export function rollExpeditionGachaDeck(): GachaCard[] {
  const cards: GachaCard[] = [];
  for (let i = 0; i < 8; i++) {
    const r = Math.random();
    let rarity: GachaRarity = 'common';
    if (r < 0.012) rarity = 'mythic';
    else if (r < 0.055) rarity = 'epic';
    else if (r < 0.18) rarity = 'rare';
    else if (r < 0.43) rarity = 'uncommon';

    if (rarity === 'mythic') {
      if (Math.random() < 0.5) {
        cards.push({ index: i, rarity, kind: 'weapon', weaponId: 'semangka_emas', amount: 1, label: 'Semangka Emas' });
      } else {
        cards.push({ index: i, rarity, kind: 'wing', wingId: 'fire', amount: 1, label: 'Sayap Bara' });
      }
    } else if (rarity === 'epic') {
      if (Math.random() < 0.5) {
        cards.push({ index: i, rarity, kind: 'mat', matId: 'stone_5', amount: 1, label: 'Batu Tempa Lv.5' });
      } else {
        cards.push({ index: i, rarity, kind: 'mat', matId: 'protect', amount: 1, label: 'Segel Pelindung' });
      }
    } else if (rarity === 'rare') {
      const pool: Array<() => GachaCard> = [
        () => ({ index: i, rarity, kind: 'mat', matId: 'stone_4', amount: 1, label: 'Batu Tempa Lv.4' }),
        () => ({ index: i, rarity, kind: 'mat', matId: 'gem_ungu', amount: 1, label: 'Permata Bintang' }),
        () => ({ index: i, rarity, kind: 'mat', matId: 'luck_25', amount: 1, label: 'Jimat Hoki +25%' }),
        () => ({ index: i, rarity, kind: 'gem', amount: 45, label: '45 Bintang Madu' }),
      ];
      cards.push(pool[Math.floor(Math.random() * pool.length)]());
    } else if (rarity === 'uncommon') {
      const pool: Array<() => GachaCard> = [
        () => ({ index: i, rarity, kind: 'mat', matId: 'stone_3', amount: 1, label: 'Batu Tempa Lv.3' }),
        () => ({ index: i, rarity, kind: 'mat', matId: 'gem_merah', amount: 1, label: 'Permata Bara' }),
        () => ({ index: i, rarity, kind: 'mat', matId: 'gem_biru', amount: 1, label: 'Permata Angin' }),
        () => ({ index: i, rarity, kind: 'mat', matId: 'luck_15', amount: 1, label: 'Jimat Hoki +15%' }),
      ];
      cards.push(pool[Math.floor(Math.random() * pool.length)]());
    } else {
      const pool: Array<() => GachaCard> = [
        () => ({ index: i, rarity, kind: 'mat', matId: 'stone_1', amount: 2, label: 'Batu Lv.1 ×2' }),
        () => ({ index: i, rarity, kind: 'mat', matId: 'stone_2', amount: 1, label: 'Batu Tempa Lv.2' }),
        () => ({ index: i, rarity, kind: 'gold', amount: 95, label: '95 Koin Emas' }),
        () => ({ index: i, rarity, kind: 'gold', amount: 135, label: '135 Koin Emas' }),
      ];
      cards.push(pool[Math.floor(Math.random() * pool.length)]());
    }
  }
  return cards;
}

export function calcSocketBonus(sockets: MaterialId[] | undefined): { atk: number; def: number; hp: number } {
  let atk = 0;
  let def = 0;
  let hp = 0;
  for (const id of sockets ?? []) {
    const m = MATERIAL_CATALOG[id];
    if (!m) continue;
    atk += m.statAtk ?? 0;
    def += m.statDef ?? 0;
    hp += m.statHp ?? 0;
  }
  return { atk, def, hp };
}

export function calcEquipmentStats(p: PlayerProfile): {
  atk: number;
  def: number;
  maxHp: number;
  luck: number;
  combatPower: number;
  wLevel: number;
  aLevel: number;
} {
  const w = WEAPON_CATALOG[p.equippedWeapon] ?? WEAPON_CATALOG.ketapel_kayu;
  const a = ARMOR_CATALOG[p.equippedArmor] ?? ARMOR_CATALOG.tunik_daun;
  const ptPants = PANTS_CATALOG[p.equippedPants] ?? PANTS_CATALOG.celana_kain;
  const h = HAT_CATALOG[p.hat] ?? HAT_CATALOG.explorer;
  const gl = GLASSES_CATALOG[p.glasses] ?? GLASSES_CATALOG.none;
  const mo = MOUTH_CATALOG[p.mouth] ?? MOUTH_CATALOG.senyum;
  const bu = BUBBLE_CATALOG[p.bubble] ?? BUBBLE_CATALOG.klasik;
  const wg = WING_CATALOG[p.wing] ?? WING_CATALOG.none;
  const pt = PET_CATALOG[p.pet] ?? PET_CATALOG.none;
  const wLevel = p.weaponLevels[w.id] ?? 0;
  const aLevel = p.armorLevels[a.id] ?? 0;
  const ws = calcSocketBonus(p.weaponSockets[w.id]);
  const as = calcSocketBonus(p.armorSockets[a.id]);

  const atk = Math.round(w.atk * (1 + wLevel * 0.11) + a.atk + ptPants.bonusAtk + h.bonusAtk + gl.bonusAtk + mo.bonusAtk + bu.bonusAtk + wg.bonusAtk + pt.bonusAtk + ws.atk + as.atk + (p.level - 1) * 4);
  const def = Math.round(w.def + a.def * (1 + aLevel * 0.12) + ptPants.bonusDef + h.bonusDef + gl.bonusDef + mo.bonusDef + bu.bonusDef + wg.bonusDef + pt.bonusDef + ws.def + as.def + (p.level - 1) * 3);
  const maxHp = Math.round(850 + (p.level - 1) * 55 + w.hp + a.hp * (1 + aLevel * 0.08) + ptPants.bonusHp + h.bonusHp + gl.bonusHp + mo.bonusHp + bu.bonusHp + wg.bonusHp + pt.bonusHp + ws.hp + as.hp);
  const luck = w.luck + a.luck;
  const combatPower = Math.round(atk * 5 + def * 4 + maxHp * 0.45 + luck * 3 + (wLevel + aLevel) * 28);

  return { atk, def, maxHp, luck, combatPower, wLevel, aLevel };
}

export function getTierCrestMeta(level: number): {
  img: string;
  tierLabel: string;
  rarityName: string;
  rarityColor: string;
} {
  if (level >= 10) {
    return {
      img: '/art/as_rank_mythic.jpg',
      tierLabel: 'Legendaris',
      rarityName: 'Mitos',
      rarityColor: '#fde047',
    };
  }
  if (level >= 7) {
    return {
      img: '/art/as_rank_gold.jpg',
      tierLabel: 'Epik',
      rarityName: 'Epik',
      rarityColor: '#d8b4fe',
    };
  }
  if (level >= 4) {
    return {
      img: '/art/as_rank_silver.jpg',
      tierLabel: 'Langka',
      rarityName: 'Langka',
      rarityColor: '#7dd3fc',
    };
  }
  return {
    img: '/art/as_rank_bronze.jpg',
    tierLabel: level > 0 ? 'Unik' : 'Dasar',
    rarityName: level > 0 ? 'Unik' : 'Biasa',
    rarityColor: level > 0 ? '#fdba74' : '#e2e8f0',
  };
}

export function getAuraInfo(level: number): { color: string; label: string } {
  if (level >= 12) return { color: '#ec4899', label: 'Aura Pelangi Legendaris' };
  if (level >= 9) return { color: '#a855f7', label: 'Aura Ungu Mistis' };
  if (level >= 6) return { color: '#38bdf8', label: 'Aura Biru Petir' };
  if (level >= 3) return { color: '#fde047', label: 'Aura Emas' };
  return { color: 'transparent', label: 'Tanpa Aura' };
}

export function calcForgeSuccessRate(
  currentLevel: number,
  stones: MaterialId[],
  luckCharm: MaterialId | null,
): number {
  if (stones.length === 0) return 0;
  const target = currentLevel + 1;
  const difficulty = 28 + Math.pow(target, 1.55) * 10;
  let totalPower = 0;
  for (const s of stones) {
    totalPower += MATERIAL_CATALOG[s]?.forgePower ?? 0;
  }
  let rate = totalPower / difficulty;
  if (luckCharm && MATERIAL_CATALOG[luckCharm]?.luckBonus) {
    rate += MATERIAL_CATALOG[luckCharm].luckBonus!;
  }
  return Math.max(0.05, Math.min(1, rate));
}

export function forgeCoinCost(currentLevel: number): number {
  return 60 + currentLevel * 45;
}

export function starsText(n: number): string {
  return '★'.repeat(Math.max(0, Math.min(5, n)));
}
