export type Cell = [row: number, col: number];

export type FabricPattern = 'plaid' | 'dots' | 'stripes' | 'floral' | 'check' | 'denim' | 'quilt';

export interface PatchDef {
  id: string;
  name: string;
  cells: Cell[];
  buttonCost: number;
  timeCost: number;
  buttonIncome: number;
  color: string;
  accent: string;
  pattern: FabricPattern;
  isSmallStarter?: boolean;
  isLeather?: boolean;
}

export interface GridCell {
  patchId: string;
  color: string;
  accent: string;
  pattern: FabricPattern;
  isLeather?: boolean;
}

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export interface PatchworkPlayerConfig {
  id: string;
  name: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  avatarColor: string;
}

export interface PatchworkPlayerState {
  id: string;
  name: string;
  seatIndex: 0 | 1;
  isBot: boolean;
  botDifficulty: BotDifficulty;
  avatarColor: string;
  buttons: number;
  position: number; // 0..53
  finishedAtAction: number | null;
  grid: Array<Array<GridCell | null>>; // 9x9
  buttonIncomeTotal: number;
  has7x7Bonus: boolean;
  pendingLeathers: number;
  patchCount: number;
  connected: boolean;
}

export interface PatchworkLogEntry {
  id: number;
  playerId: string;
  playerName: string;
  playerColor: string;
  text: string;
  kind: 'advance' | 'buy' | 'leather' | 'income' | 'bonus' | 'end' | 'system';
}

export interface PatchworkActionEvent {
  id: number;
  playerId: string;
  playerName: string;
  playerColor: string;
  isBot: boolean;
  kind: 'advance' | 'buy' | 'leather';
  badge: string;
  patchName?: string;
  patchColor?: string;
  steps?: number;
  buttonsDelta?: number;
  incomeGained?: number;
  leathersGained?: number;
  got7x7?: boolean;
}

export interface PatchworkScore {
  playerId: string;
  name: string;
  avatarColor: string;
  isBot: boolean;
  buttons: number;
  bonus7x7: number;
  emptySquares: number;
  emptyPenalty: number;
  total: number;
  rank: number;
  reachedFinishFirst: boolean;
}

export type PatchworkPhase = 'playing' | 'placing-leather' | 'finished';

export interface PatchworkState {
  id: string;
  phase: PatchworkPhase;
  actionCount: number;
  /** Index 0 or 1 of the player currently acting */
  activeSeat: 0 | 1;
  /** Player who arrived on the current tied space most recently (sits on top & plays first) */
  topSeat: 0 | 1;
  /** Circular list of remaining patches */
  ring: PatchDef[];
  /** Index in `ring` representing the patch immediately clockwise AFTER the neutral spool */
  spoolIndex: number;
  /** Remaining leather patch triggers on the time track (spaces crossed) */
  leatherTriggers: number[];
  /** Whether the 7x7 bonus tile (+7) is still available */
  bonus7x7Available: boolean;
  players: [PatchworkPlayerState, PatchworkPlayerState];
  log: PatchworkLogEntry[];
  lastEvent: PatchworkActionEvent | null;
  lastActionId: number;
  scores: PatchworkScore[] | null;
  winnerId: string | null;
}

export type PatchworkAction =
  | { type: 'ADVANCE'; playerId: string }
  | {
      type: 'BUY_PATCH';
      playerId: string;
      /** 0, 1, or 2 — offset clockwise from spoolIndex */
      choiceIndex: 0 | 1 | 2;
      rotation: 0 | 1 | 2 | 3;
      flipped: boolean;
      row: number;
      col: number;
    }
  | {
      type: 'PLACE_LEATHER';
      playerId: string;
      row: number;
      col: number;
    };

export interface PatchworkLobbyPlayer {
  id: string;
  name: string;
  isHost: boolean;
  isBot: boolean;
  botDifficulty: BotDifficulty;
  avatarColor: string;
  connected: boolean;
}

export type PatchworkNetMessage =
  | { type: 'HELLO'; playerId: string; name: string; avatarColor: string }
  | { type: 'LOBBY_SYNC'; roomCode: string; players: PatchworkLobbyPlayer[]; hostId: string; started: boolean }
  | { type: 'START_GAME'; state: PatchworkState }
  | { type: 'STATE_SYNC'; state: PatchworkState }
  | { type: 'ACTION_REQUEST'; action: PatchworkAction }
  | { type: 'ACTION_REJECTED'; reason: string }
  | { type: 'EMOTE'; playerId: string; name: string; emoji: string }
  | { type: 'KICKED'; reason: string };
