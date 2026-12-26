export type GameStatus = 'live' | 'coming-soon';

export type GameCategory = 'Strategi' | 'Kartu & Engine' | 'Keluarga';

export interface GameCatalogEntry {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  status: GameStatus;
  players: string;
  duration: string;
  categories: GameCategory[];
  features: string[];
  accent: string;
  /** Optional artwork path under /art/... */
  coverImage?: string;
  /** Emoji emblem used for placeholder cards without custom image */
  emblem?: string;
  route?: string;
  onlineRoute?: string;
}
