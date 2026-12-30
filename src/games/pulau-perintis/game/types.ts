export type ResourceType = 'wood' | 'brick' | 'sheep' | 'wheat' | 'ore';
export type TerrainType = ResourceType | 'desert';
export type HarborKind = 'any' | ResourceType;
export type DevCardType = 'knight' | 'vp' | 'road_building' | 'year_of_plenty' | 'monopoly';
export type BotDifficulty = 'easy' | 'normal' | 'hard';

export const RESOURCES: ResourceType[] = ['wood', 'brick', 'sheep', 'wheat', 'ore'];

export const RESOURCE_META: Record<ResourceType, { label: string; short: string; emoji: string; color: string; bg: string }> = {
  wood: { label: 'Kayu', short: 'Kayu', emoji: '🌴', color: '#15803d', bg: '#dcfce7' },
  brick: { label: 'Bata', short: 'Bata', emoji: '🧱', color: '#c2410c', bg: '#ffedd5' },
  sheep: { label: 'Domba', short: 'Domba', emoji: '🐑', color: '#65a30d', bg: '#ecfccb' },
  wheat: { label: 'Gandum', short: 'Gandum', emoji: '🌾', color: '#ca8a04', bg: '#fef9c3' },
  ore: { label: 'Biji Besi', short: 'Biji', emoji: '⛰️', color: '#475569', bg: '#e2e8f0' },
};

export const DEV_META: Record<DevCardType, { label: string; emoji: string; desc: string }> = {
  knight: { label: 'Kesatria', emoji: '⚔️', desc: 'Pindahkan Perampok & curi 1 kartu lawan.' },
  vp: { label: 'Monumen Pulau', emoji: '🏆', desc: 'Rahasia +1 Poin Kemenangan (VP).' },
  road_building: { label: 'Buka Jalan', emoji: '🛤️', desc: 'Bangun 2 Jalan gratis sekarang!' },
  year_of_plenty: { label: 'Panen Raya', emoji: '🎁', desc: 'Ambil 2 resource bebas dari bank.' },
  monopoly: { label: 'Monopoli', emoji: '💎', desc: 'Ambil semua 1 jenis resource milik lawan.' },
};

export const BUILDING_COSTS: Record<'road' | 'settlement' | 'city' | 'dev', Partial<Record<ResourceType, number>>> = {
  road: { wood: 1, brick: 1 },
  settlement: { wood: 1, brick: 1, sheep: 1, wheat: 1 },
  city: { wheat: 2, ore: 3 },
  dev: { sheep: 1, wheat: 1, ore: 1 },
};

export const MAX_PIECES = {
  roads: 15,
  settlements: 5,
  cities: 4,
};

export const PLAYER_COLORS = ['#ef4444', '#0284c7', '#f59e0b', '#10b981'];

export interface HexTile {
  id: number;
  q: number;
  r: number;
  cx: number;
  cy: number;
  terrain: TerrainType;
  token: number | null; // 2..12 except 7; null for desert
  vertexIds: number[];
  edgeIds: number[];
}

export interface VertexNode {
  id: number;
  x: number;
  y: number;
  hexIds: number[];
  edgeIds: number[];
  adjVertexIds: number[];
  harborKind: HarborKind | null;
  building: { ownerId: string; kind: 'settlement' | 'city' } | null;
}

export interface EdgeNode {
  id: number;
  v1: number;
  v2: number;
  hexIds: number[];
  ownerId: string | null;
}

export interface Harbor {
  id: number;
  edgeId: number;
  kind: HarborKind;
  x: number; // outer sea anchor for badge rendering
  y: number;
  v1: number;
  v2: number;
}

export interface PlayerDevCard {
  id: string;
  type: DevCardType;
  boughtTurn: number;
}

export interface PlayerState {
  id: string;
  name: string;
  color: string;
  isBot: boolean;
  botDifficulty: BotDifficulty;
  resources: Record<ResourceType, number>;
  devCards: PlayerDevCard[];
  knightsPlayed: number;
  roadsPlaced: number;
  settlementsPlaced: number;
  citiesPlaced: number;
  connected: boolean;
}

export interface TradeOffer {
  id: string;
  fromId: string;
  give: Partial<Record<ResourceType, number>>;
  want: Partial<Record<ResourceType, number>>;
  responses: Record<string, 'pending' | 'accepted' | 'declined'>;
}

export type GamePhase =
  | 'setup1'
  | 'setup2'
  | 'roll'
  | 'discard'
  | 'robber'
  | 'steal'
  | 'road_building'
  | 'main'
  | 'ended';

export interface ActionBanner {
  id: number;
  actor: string;
  color: string;
  icon: string;
  text: string;
}

export interface CatanState {
  seed: number;
  turnNumber: number;
  activeIdx: number;
  setupOrder: number[]; // snake draft indices [0,1,2,3,3,2,1,0]
  setupStep: number;
  setupNeedRoadFrom: number | null; // vertex id of just-placed settlement
  phase: GamePhase;
  dice: [number, number] | null;
  hexes: HexTile[];
  vertices: VertexNode[];
  edges: EdgeNode[];
  harbors: Harbor[];
  robberHexId: number;
  players: PlayerState[];
  devDeck: DevCardType[];
  devPlayedThisTurn: boolean;
  roadBuildingLeft: number;
  pendingDiscards: Record<string, number>; // playerId -> remaining cards to discard
  stealCandidates: string[];
  activeTrade: TradeOffer | null;
  longestRoadHolder: string | null;
  longestRoadLen: number;
  largestArmyHolder: string | null;
  largestArmyCount: number;
  winnerId: string | null;
  actionSeq: number;
  lastAction: ActionBanner | null;
  log: string[];
}

export type CatanAction =
  | { type: 'PLACE_SETTLEMENT'; playerId: string; vertexId: number }
  | { type: 'PLACE_ROAD'; playerId: string; edgeId: number }
  | { type: 'PLACE_CITY'; playerId: string; vertexId: number }
  | { type: 'ROLL_DICE'; playerId: string }
  | { type: 'DISCARD'; playerId: string; cards: Partial<Record<ResourceType, number>> }
  | { type: 'MOVE_ROBBER'; playerId: string; hexId: number }
  | { type: 'STEAL'; playerId: string; targetId: string }
  | { type: 'BANK_TRADE'; playerId: string; give: ResourceType; receive: ResourceType }
  | { type: 'OFFER_TRADE'; playerId: string; give: Partial<Record<ResourceType, number>>; want: Partial<Record<ResourceType, number>> }
  | { type: 'RESPOND_TRADE'; playerId: string; accept: boolean }
  | { type: 'ACCEPT_TRADE_PARTNER'; playerId: string; partnerId: string }
  | { type: 'CANCEL_TRADE'; playerId: string }
  | { type: 'BUY_DEV'; playerId: string }
  | { type: 'PLAY_DEV'; playerId: string; cardId: string; resource?: ResourceType; resource2?: ResourceType }
  | { type: 'END_TURN'; playerId: string };

export interface CatanLobbyPlayer {
  id: string;
  name: string;
  color: string;
  isHost: boolean;
  isBot: boolean;
  botDifficulty: BotDifficulty;
  connected: boolean;
}

export type CatanNetMessage =
  | { type: 'HELLO'; playerId: string; name: string; color: string }
  | { type: 'LOBBY_SYNC'; roomCode: string; players: CatanLobbyPlayer[]; hostId: string; started: boolean }
  | { type: 'GAME_START'; state: CatanState }
  | { type: 'STATE_SYNC'; state: CatanState }
  | { type: 'ACTION_REQUEST'; action: CatanAction }
  | { type: 'ACTION_REJECTED'; reason: string }
  | { type: 'KICKED'; reason: string };
