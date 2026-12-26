export type TileSuit = 'dots' | 'bamboo' | 'chars' | 'wind' | 'dragon';

export type WindValue = 'E' | 'S' | 'W' | 'N';
export type DragonValue = 'R' | 'G' | 'W';

export interface TileDef {
  id: string;
  suit: TileSuit;
  /** 1-9 for numbered suits; 1-4 for winds (E,S,W,N); 1-3 for dragons (R,G,W) */
  rank: number;
  /** Canonical key for matching identical tiles, e.g. 'dots-3', 'wind-1', 'dragon-1' */
  key: string;
  label: string;
}

export type MeldKind = 'chow' | 'pung' | 'kong' | 'an-kong';

export interface Meld {
  kind: MeldKind;
  tiles: TileDef[];
  fromSeat?: number;
}

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export interface MahjongPlayerConfig {
  id: string;
  name: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  avatarColor: string;
}

export interface MahjongPlayerState {
  id: string;
  name: string;
  seatIndex: number; // 0=East, 1=South, 2=West, 3=North
  wind: WindValue;
  isBot: boolean;
  botDifficulty: BotDifficulty;
  avatarColor: string;
  hand: TileDef[];
  melds: Meld[];
  discards: TileDef[];
  score: number;
  connected: boolean;
}

export interface PendingClaimOffer {
  seatIndex: number;
  canHu: boolean;
  canKong: boolean;
  canPung: boolean;
  chowOptions: Array<[string, string]>; // pairs of tile keys from player's hand to form chow
  responded: boolean;
  choice?: 'pass' | 'hu' | 'kong' | 'pung' | 'chow';
  chowKeys?: [string, string];
}

export interface MahjongWinSummary {
  winnerSeat: number;
  winnerName: string;
  isSelfDraw: boolean;
  fromSeat?: number;
  winningTile: TileDef;
  fan: number;
  fanBreakdown: Array<{ label: string; fan: number }>;
  pointsWon: number;
}

export interface MahjongActionEvent {
  id: number;
  playerId: string;
  playerName: string;
  playerColor: string;
  isBot: boolean;
  kind: 'draw' | 'discard' | 'chow' | 'pung' | 'kong' | 'hu' | 'round-draw';
  badge: string;
  tiles?: TileDef[];
  note?: string;
}

export interface MahjongLogEntry {
  id: number;
  text: string;
  playerName: string;
  playerColor: string;
  kind: 'play' | 'claim' | 'win' | 'system';
}

export type MahjongPhase = 'playing' | 'claiming' | 'finished';

export interface MahjongState {
  id: string;
  phase: MahjongPhase;
  roundNumber: number;
  dealerSeat: number;
  activeSeat: number;
  wall: TileDef[];
  lastDrawnTileId: string | null;
  lastDiscard: { seatIndex: number; tile: TileDef } | null;
  pendingClaims: PendingClaimOffer[];
  winSummary: MahjongWinSummary | null;
  players: [MahjongPlayerState, MahjongPlayerState, MahjongPlayerState, MahjongPlayerState];
  log: MahjongLogEntry[];
  lastEvent: MahjongActionEvent | null;
  lastActionId: number;
}

export type MahjongAction =
  | { type: 'DISCARD'; playerId: string; tileId: string }
  | { type: 'SELF_HU'; playerId: string }
  | { type: 'AN_KONG'; playerId: string; tileKey: string }
  | { type: 'BU_KONG'; playerId: string; tileId: string }
  | {
      type: 'CLAIM_RESPONSE';
      playerId: string;
      choice: 'pass' | 'hu' | 'kong' | 'pung' | 'chow';
      chowKeys?: [string, string];
    };

export interface MahjongLobbyPlayer {
  id: string;
  name: string;
  isHost: boolean;
  isBot: boolean;
  botDifficulty: BotDifficulty;
  avatarColor: string;
  connected: boolean;
}

export type MahjongNetMessage =
  | { type: 'HELLO'; playerId: string; name: string; avatarColor: string }
  | { type: 'LOBBY_SYNC'; roomCode: string; players: MahjongLobbyPlayer[]; hostId: string; started: boolean }
  | { type: 'START_GAME'; state: MahjongState }
  | { type: 'STATE_SYNC'; state: MahjongState }
  | { type: 'ACTION_REQUEST'; action: MahjongAction }
  | { type: 'ACTION_REJECTED'; reason: string }
  | { type: 'KICKED'; reason: string };
