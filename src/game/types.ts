export type Crystal = 'yellow' | 'green' | 'blue' | 'pink';

export const CRYSTALS: readonly Crystal[] = ['yellow', 'green', 'blue', 'pink'] as const;

export const CRYSTAL_VALUE: Record<Crystal, number> = {
  yellow: 1,
  green: 2,
  blue: 3,
  pink: 4,
};

export const CRYSTAL_LABEL: Record<Crystal, string> = {
  yellow: 'Kuning',
  green: 'Hijau',
  blue: 'Biru',
  pink: 'Pink',
};

export const CRYSTAL_NEXT: Partial<Record<Crystal, Crystal>> = {
  yellow: 'green',
  green: 'blue',
  blue: 'pink',
};

export type CrystalPool = Record<Crystal, number>;

export type MerchantKind = 'produce' | 'upgrade' | 'trade';

export interface MerchantCard {
  id: string;
  name: string;
  kind: MerchantKind;
  isStarter?: boolean;
  /** Produced crystals (kind === 'produce') */
  gain?: Partial<CrystalPool>;
  /** Number of upgrade steps (kind === 'upgrade') */
  upgradeSteps?: number;
  /** Trade recipe (kind === 'trade') */
  from?: Partial<CrystalPool>;
  to?: Partial<CrystalPool>;
}

export interface MarketSlot {
  card: MerchantCard;
  crystals: CrystalPool;
}

export type GolemArtKey = 'yellow' | 'green' | 'blue' | 'pink' | 'prism';

export interface GolemCard {
  id: string;
  name: string;
  points: number;
  cost: CrystalPool;
  art: GolemArtKey;
}

export type BotDifficulty = 'easy' | 'normal' | 'hard';

export interface PlayerConfig {
  id: string;
  name: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
  avatarColor: string;
}

export interface PlayerState {
  id: string;
  name: string;
  seatIndex: number;
  isBot: boolean;
  botDifficulty: BotDifficulty;
  avatarColor: string;
  caravan: CrystalPool;
  hand: MerchantCard[];
  discard: MerchantCard[];
  claimedGolems: GolemCard[];
  copperCoins: number; // 3 VP each (placed on slot 0)
  silverCoins: number; // 1 VP each (placed on slot 1)
  connected: boolean;
}

export interface LogEntry {
  id: number;
  turn: number;
  playerId: string;
  playerName: string;
  playerColor: string;
  text: string;
  kind: 'play' | 'acquire' | 'rest' | 'claim' | 'discard' | 'system' | 'end';
}

export type GamePhase = 'playing' | 'discarding' | 'finished';

export interface ScoreBreakdown {
  playerId: string;
  name: string;
  avatarColor: string;
  isBot: boolean;
  seatIndex: number;
  golemPoints: number;
  copperPoints: number;
  silverPoints: number;
  crystalPoints: number; // green, blue, pink count (1 VP each)
  total: number;
  golemCount: number;
  rank: number;
}

export interface ActionEvent {
  id: number;
  turn: number;
  playerId: string;
  playerName: string;
  playerColor: string;
  isBot: boolean;
  kind: 'produce' | 'upgrade' | 'trade' | 'acquire' | 'rest' | 'claim' | 'discard';
  badge: string;
  cardName?: string;
  gain?: Partial<CrystalPool>;
  cost?: Partial<CrystalPool>;
  bonus?: Partial<CrystalPool>;
  steps?: Crystal[];
  times?: number;
  restCount?: number;
  golemArt?: GolemArtKey;
  golemPoints?: number;
  coin?: 'copper' | 'silver' | null;
  triggersFinalRound?: boolean;
}

export interface GameState {
  id: string;
  phase: GamePhase;
  round: number;
  turnNumber: number;
  activePlayerIndex: number;
  targetGolemCount: number; // 6 for 2-3 players, 5 for 4-5 players
  finalRoundTriggered: boolean;
  finalRoundTriggeredBy: string | null;
  merchantDeck: MerchantCard[];
  market: MarketSlot[]; // up to 6
  golemDeck: GolemCard[];
  golemDisplay: GolemCard[]; // up to 5
  copperSupply: number; // above slot 0 (3 VP)
  silverSupply: number; // above slot 1 (1 VP)
  players: PlayerState[];
  log: LogEntry[];
  scores: ScoreBreakdown[] | null;
  winnerId: string | null;
  lastActionId: number;
  lastEvent?: ActionEvent | null;
  lastHighlight?: {
    type: 'market' | 'golem' | 'player';
    index?: number;
    playerId?: string;
    label?: string;
  } | null;
}

export type GameAction =
  | {
      type: 'PLAY_PRODUCE';
      playerId: string;
      cardId: string;
    }
  | {
      type: 'PLAY_UPGRADE';
      playerId: string;
      cardId: string;
      /** Sequence of crystals upgraded, each stepped up 1 tier */
      steps: Crystal[];
    }
  | {
      type: 'PLAY_TRADE';
      playerId: string;
      cardId: string;
      times: number;
    }
  | {
      type: 'ACQUIRE_MERCHANT';
      playerId: string;
      marketIndex: number;
      /** Crystal placed on each skipped card from index 0 .. marketIndex - 1 */
      payments: Crystal[];
    }
  | {
      type: 'REST';
      playerId: string;
    }
  | {
      type: 'CLAIM_GOLEM';
      playerId: string;
      golemIndex: number;
    }
  | {
      type: 'DISCARD_EXCESS';
      playerId: string;
      crystals: CrystalPool;
    };

export interface LobbyPlayer {
  id: string;
  name: string;
  isHost: boolean;
  isBot: boolean;
  botDifficulty: BotDifficulty;
  avatarColor: string;
  connected: boolean;
}

export type NetMessage =
  | { type: 'HELLO'; playerId: string; name: string; avatarColor: string }
  | { type: 'LOBBY_SYNC'; roomCode: string; players: LobbyPlayer[]; hostId: string; started: boolean }
  | { type: 'START_GAME'; state: GameState }
  | { type: 'STATE_SYNC'; state: GameState }
  | { type: 'ACTION_REQUEST'; action: GameAction }
  | { type: 'ACTION_REJECTED'; reason: string }
  | { type: 'EMOTE'; playerId: string; name: string; emoji: string }
  | { type: 'PING' }
  | { type: 'PONG' }
  | { type: 'KICKED'; reason: string };
