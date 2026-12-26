export type MapId = 'meadow' | 'canyon' | 'mushroom';

export type WeaponId = 'bazooka' | 'mortar' | 'cluster';

export type ItemId = 'plus1' | 'plus2' | 'dmg50' | 'teleport' | 'heal';

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export type HatId = 'explorer' | 'crown' | 'wizard' | 'bandana';
export type WingId = 'none' | 'fairy' | 'angel' | 'fire';
export type PetId = 'none' | 'ladybug' | 'bee' | 'firefly';

export interface PlayerProfile {
  level: number;
  xp: number;
  coins: number;
  stones: number; // Batu Tempa
  forgeLevel: number; // 0..12
  wins: number;
  bossWins: number;
  hat: HatId;
  wing: WingId;
  pet: PetId;
  bodyColor: string;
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
  botDifficulty: BotDifficulty;
  color: string;
  hatColor: string;
  hat?: HatId;
  wing?: WingId;
  pet?: PetId;
  forgeLevel?: number;
  maxHp?: number;
}

export interface AntState {
  id: string;
  name: string;
  team: 0 | 1;
  seatIndex: number;
  isBot: boolean;
  isBoss: boolean;
  botDifficulty: BotDifficulty;
  color: string;
  hatColor: string;
  hat: HatId;
  wing: WingId;
  pet: PetId;
  forgeLevel: number;
  x: number;
  y: number;
  facing: 1 | -1;
  angle: number; // 5..85 degrees above horizontal
  hp: number;
  maxHp: number;
  alive: boolean;
  stamina: number;
  maxStamina: number;
  energy: number;
  maxEnergy: number;
  rage: number; // 0..100 for POW Super Skill!
  powActive: boolean;
  weapon: WeaponId;
  lastPower: number | null;
  usedItems: ItemId[];
  pendingShots: number;
  dmgMultiplier: number;
  teleportActive: boolean;
  hurtTimer: number;
  healCharges: number;
  connected: boolean;
}

export interface ShotCommand {
  playerId: string;
  x: number;
  y: number;
  facing: 1 | -1;
  angle: number;
  power: number; // 10..100
  weapon: WeaponId;
  extraShots: number;
  dmgMultiplier: number;
  isTeleport: boolean;
  isPow: boolean;
  forgeLevel: number;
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
}

export interface MatchResult {
  winningTeam: 0 | 1 | 'draw';
  winnerNames: string[];
  turns: number;
  rewardCoins?: number;
  rewardStones?: number;
  rewardXp?: number;
  isBossBattle?: boolean;
}

export type ArenaNetMessage =
  | { type: 'HELLO'; playerId: string; name: string; color: string }
  | { type: 'LOBBY_SYNC'; roomCode: string; mapId: MapId; players: LobbyPlayer[]; hostId: string; started: boolean }
  | { type: 'START_MATCH'; mapId: MapId; seed: number; ants: AntConfig[] }
  | { type: 'MOVE_UPDATE'; playerId: string; x: number; y: number; facing: 1 | -1; angle: number; stamina: number }
  | { type: 'USE_ITEM'; playerId: string; itemId: ItemId }
  | { type: 'SET_WEAPON'; playerId: string; weapon: WeaponId }
  | { type: 'FIRE'; shot: ShotCommand }
  | { type: 'TURN_SYNC'; activeSeat: number; wind: number; turnNumber: number; ants: AntState[] }
  | { type: 'KICKED'; reason: string };
