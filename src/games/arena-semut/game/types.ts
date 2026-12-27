export type MapId = 'meadow' | 'canyon' | 'mushroom' | 'exp_butterfly' | 'exp_sage' | 'exp_demon';

export type BossKind = 'butterfly' | 'sage' | 'demon';

export type WeaponId = 'bazooka' | 'mortar' | 'cluster';

export type WeaponItemId =
  | 'ketapel_kayu'
  | 'biji_ek'
  | 'bom_semangka'
  | 'granat_nanas'
  | 'meriam_cabai'
  | 'lontar_durian'
  | 'kendi_madu'
  | 'petir_surya'
  | 'roket_bambu'
  | 'apel_es'
  | 'semangka_emas'
  | 'naga_kristal';

export type ArmorId =
  | 'tunik_daun'
  | 'rompi_kulit'
  | 'zirah_kumbang'
  | 'jubah_madu'
  | 'baju_api'
  | 'zirah_surya';

export type HatId = 'explorer' | 'bandana' | 'wizard' | 'crown' | 'samurai';
export type PantsId = 'celana_kain' | 'celana_penjelajah' | 'celana_zirah' | 'celana_bara' | 'celana_surya';
export type GlassesId = 'none' | 'bulat' | 'hitam' | 'goggle' | 'bintang';
export type EyeStyleId = 'besar' | 'ceria' | 'keren' | 'imut' | 'ngantuk' | 'hati';
export type EarStyleId = 'pentol' | 'lengkung' | 'kelinci' | 'kucing' | 'tanduk' | 'daun';
export type MouthId = 'senyum' | 'seringai' | 'kaget' | 'lidah' | 'kucing_w' | 'kumis' | 'masker' | 'permen';
export type BubbleId = 'klasik' | 'awan' | 'api' | 'bintang' | 'kerajaan';
export type WingId = 'none' | 'fairy' | 'angel' | 'fire' | 'crystal';
export type PetId = 'none' | 'ladybug' | 'bee' | 'firefly' | 'dragonfly';

export type MaterialId =
  | 'stone_1'
  | 'stone_2'
  | 'stone_3'
  | 'stone_4'
  | 'stone_5'
  | 'gem_merah'
  | 'gem_biru'
  | 'gem_hijau'
  | 'gem_ungu'
  | 'luck_15'
  | 'luck_25'
  | 'protect';

export type CurrencyKind = 'gold' | 'gem';

export type AttackModeId =
  | 'normal'
  | 'pow10'
  | 'pow20'
  | 'pow30'
  | 'pow40'
  | 'pow50'
  | 'double'
  | 'triple'
  | 'spread3';

export type ItemId = 'teleport' | 'heal' | 'nuke' | 'heal_team' | 'shield' | 'focus';

export type GachaRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'mythic';

export interface GachaCard {
  index: number;
  rarity: GachaRarity;
  kind: 'mat' | 'gold' | 'gem' | 'weapon' | 'wing';
  label: string;
  matId?: MaterialId;
  weaponId?: WeaponItemId;
  wingId?: WingId;
  amount: number;
  pickedById?: string;
  pickedByName?: string;
  revealed?: boolean;
}

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export type OnlineMode = '1v1' | '2v2' | 'expedition';

export type AntExpression = 'idle' | 'aim' | 'happy' | 'hurt' | 'ko';

export type HubScreen =
  | 'island'
  | 'arena'
  | 'expedition'
  | 'shop'
  | 'forge'
  | 'bag'
  | 'face'
  | 'rank'
  | 'quests'
  | 'guild'
  | 'game';

export interface SocketBonus {
  atk: number;
  def: number;
  hp: number;
}

export interface PlayerProfile {
  level: number;
  xp: number;
  coins: number; // Koin Emas (Gold)
  gems: number; // Bintang Madu (Currency B)
  wins: number;
  bossWins: number;
  matchesPlayed: number;
  forgesDone: number;
  bodyColor: string;
  // Equipped gear
  equippedWeapon: WeaponItemId;
  equippedArmor: ArmorId;
  equippedPants: PantsId;
  hat: HatId;
  glasses: GlassesId;
  eyeStyle: EyeStyleId;
  earStyle: EarStyleId;
  mouth: MouthId;
  bubble: BubbleId;
  wing: WingId;
  pet: PetId;
  // Owned items
  ownedWeapons: WeaponItemId[];
  ownedArmors: ArmorId[];
  ownedPants: PantsId[];
  ownedHats: HatId[];
  ownedGlasses: GlassesId[];
  ownedMouths: MouthId[];
  ownedBubbles: BubbleId[];
  ownedWings: WingId[];
  ownedPets: PetId[];
  // Per-item upgrade levels (+0..+12)
  weaponLevels: Partial<Record<WeaponItemId, number>>;
  armorLevels: Partial<Record<ArmorId, number>>;
  // Socketed stat bonuses from Memadu / Fuse
  weaponSockets: Partial<Record<WeaponItemId, MaterialId[]>>;
  armorSockets: Partial<Record<ArmorId, MaterialId[]>>;
  // Upgrade materials & charms bag
  materials: Partial<Record<MaterialId, number>>;
  // Expedition stage cleared (0..5)
  expeditionCleared: number;
  // Daily attendance & quests
  lastCheckinDate: string;
  checkinStreak: number;
  claimedQuests: string[];
  // 3 chosen battle loadout items
  loadoutItems: ItemId[];
  // Legacy compat fields (optional when migrating old save)
  stones?: number;
  forgeLevel?: number;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  damage: number;
  blastRadius: number;
  craterRadius: number;
  splits: number;
  color: string;
  icon: string;
  desc: string;
}

export interface AttackModeDef {
  id: AttackModeId;
  name: string;
  shortLabel: string;
  energyCost: number;
  damageMul: number;
  shots: number;
  simultaneous: number;
  spreadDeg: number;
  icon: string;
  accent: string;
  desc: string;
}

export interface ItemDef {
  id: ItemId;
  name: string;
  shortLabel: string;
  hotkey: string;
  energyCost: number;
  icon: string;
  color: string;
}

export interface AntConfig {
  id: string;
  name: string;
  team: 0 | 1;
  isBot: boolean;
  isBoss?: boolean;
  bossKind?: BossKind;
  botDifficulty: BotDifficulty;
  color: string;
  hatColor: string;
  weaponItem?: WeaponItemId;
  armorItem?: ArmorId;
  pantsItem?: PantsId;
  hat?: HatId;
  glasses?: GlassesId;
  eyeStyle?: EyeStyleId;
  earStyle?: EarStyleId;
  mouth?: MouthId;
  bubble?: BubbleId;
  wing?: WingId;
  pet?: PetId;
  forgeLevel?: number;
  armorLevel?: number;
  atkBonus?: number;
  defBonus?: number;
  maxHp?: number;
}

export interface AntState {
  id: string;
  name: string;
  team: 0 | 1;
  seatIndex: number;
  isBot: boolean;
  isBoss: boolean;
  bossKind?: BossKind;
  botDifficulty: BotDifficulty;
  color: string;
  hatColor: string;
  weaponItem: WeaponItemId;
  armorItem: ArmorId;
  pantsItem: PantsId;
  hat: HatId;
  glasses: GlassesId;
  eyeStyle: EyeStyleId;
  earStyle: EarStyleId;
  mouth: MouthId;
  bubble: BubbleId;
  wing: WingId;
  pet: PetId;
  chatText?: string;
  chatTimer?: number;
  forgeLevel: number;
  armorLevel: number;
  atkBonus: number;
  defBonus: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  walking: boolean;
  walkPhase: number;
  facing: 1 | -1;
  angle: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  energy: number;
  maxEnergy: number;
  rage: number;
  powActive: boolean;
  weapon: WeaponId;
  attackMode: AttackModeId;
  attackCombo: AttackModeId[];
  lastPower: number | null;
  lastAngle: number | null;
  dropping?: boolean;
  usedItems: ItemId[];
  teleportActive: boolean;
  nukeActive?: boolean;
  shieldActive?: boolean;
  noWindShot?: boolean;
  damageDealt?: number;
  hurtTimer: number;
  expr: AntExpression;
  exprTimer: number;
  squash: number;
  healCharges: number;
  connected: boolean;
}

export interface ShotCommand {
  playerId: string;
  x: number;
  y: number;
  facing: 1 | -1;
  angle: number;
  power: number;
  weapon: WeaponId;
  weaponItem?: WeaponItemId;
  bossKind?: BossKind;
  attackMode: AttackModeId;
  attackCombo?: AttackModeId[];
  isTeleport: boolean;
  isNuke?: boolean;
  noWind?: boolean;
  isPow: boolean;
  forgeLevel: number;
  atkBonus?: number;
  petBonus: boolean;
}

export interface LobbyPlayer {
  id: string;
  name: string;
  isHost: boolean;
  isBot: boolean;
  botDifficulty: BotDifficulty;
  team: 0 | 1;
  color: string;
  connected: boolean;
  config?: AntConfig;
}

export interface MatchResult {
  winningTeam: 0 | 1 | 'draw';
  winnerNames: string[];
  turns: number;
  rewardCoins?: number;
  rewardGems?: number;
  rewardStones?: MaterialId[];
  rewardXp?: number;
  leveledUp?: boolean;
  newLevel?: number;
  isBossBattle?: boolean;
  stageNum?: number;
}

export type ArenaNetMessage =
  | { type: 'HELLO'; playerId: string; name: string; color: string; config?: AntConfig }
  | { type: 'LOBBY_SYNC'; roomCode: string; mapId: MapId; mode: OnlineMode; stageNum: number; players: LobbyPlayer[]; hostId: string; started: boolean }
  | { type: 'START_MATCH'; mapId: MapId; mode: OnlineMode; stageNum?: number; seed: number; ants: AntConfig[] }
  | { type: 'MOVE_UPDATE'; playerId: string; x: number; y: number; facing: 1 | -1; angle: number; energy: number }
  | { type: 'USE_ITEM'; playerId: string; itemId: ItemId }
  | { type: 'SET_WEAPON'; playerId: string; weapon: WeaponId }
  | { type: 'SET_MODE'; playerId: string; mode: AttackModeId }
  | { type: 'FIRE'; shot: ShotCommand }
  | { type: 'TURN_SYNC'; activeSeat: number; wind: number; turnNumber: number; ants: AntState[] }
  | { type: 'CHAT'; playerId: string; text: string; bubble: BubbleId }
  | { type: 'KICKED'; reason: string };
