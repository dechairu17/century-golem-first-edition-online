import {
  CRYSTAL_LABEL,
  CRYSTAL_NEXT,
  CRYSTALS,
  type ActionEvent,
  type BotDifficulty,
  type Crystal,
  type CrystalPool,
  type GameAction,
  type GameState,
  type LobbyPlayer,
  type MerchantCard,
  type PlayerConfig,
  type PlayerState,
} from '../game/types';
import { addPools, canAfford, emptyPool, subPools, totalCrystals } from '../game/cards';
import {
  CARAVAN_LIMIT,
  applyAction,
  applyUpgradeSteps,
  createInitialState,
  getMaxTradeRepeats,
  getSlotBonusCoin,
  liveScore,
} from '../game/engine';
import { chooseBotAction, pickCheapestPayments, pickExcessDiscard } from '../game/ai';
import { isMuted, loadMutedPref, setMuted, sfx } from '../game/sound';
import { AuthService, getDisplayNameFromUser, isProtectedTab } from '../../../auth/auth';
import { MultiplayerClient, getTransportLabel, isSupabaseConfigured, normalizeRoomCode } from '../net/multiplayer';
import {
  AVATAR_COLORS,
  coinSvg,
  crystalSvg,
  golemArtUrl,
  renderCrystalCluster,
  renderCrystalCompact,
  renderMerchantEffect,
} from './crystals';

type ScreenMode = 'lobby' | 'game';
type LobbyTab = 'local' | 'host' | 'join';
type AuthFormMode = 'login' | 'signup' | 'forgot';
type SpeedMode = 'slow' | 'normal' | 'fast';
type ModalState =
  | null
  | { type: 'upgrade'; cardId: string; steps: Crystal[] }
  | { type: 'trade'; cardId: string; times: number }
  | { type: 'acquire'; marketIndex: number; payments: Crystal[] }
  | { type: 'claim'; golemIndex: number }
  | { type: 'discard'; drops: CrystalPool }
  | { type: 'rules' }
  | { type: 'claimed'; playerId: string };

const EMOTES = ['🔥', '💎', '👏', '😂', '😱', '⚡'];

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getOrCreatePlayerId(): string {
  try {
    const existing = sessionStorage.getItem('cgfe_pid');
    if (existing) return existing;
    const id = `p-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem('cgfe_pid', id);
    return id;
  } catch {
    return `p-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function loadPlayerName(): string {
  try {
    return localStorage.getItem('cgfe_name') || 'Pemain 1';
  } catch {
    return 'Pemain 1';
  }
}

function savePlayerName(name: string) {
  try {
    localStorage.setItem('cgfe_name', name);
  } catch {
    // ignore
  }
}

export class App {
  private root: HTMLElement;
  private screen: ScreenMode = 'lobby';
  private lobbyTab: LobbyTab = 'local';
  private modal: ModalState = null;
  private logOpen = false;
  private toast: { text: string; isError: boolean } | null = null;
  private toastTimer: number | null = null;
  private emoteFloat: { name: string; emoji: string; key: number } | null = null;
  private botTimer: number | null = null;
  private popupTimer: number | null = null;
  private actionPopup: { event: ActionEvent; durationMs: number; key: number } | null = null;
  private lastShownEventId = 0;
  private speedMode: SpeedMode = 'normal';

  // Player identity
  private myPlayerId = getOrCreatePlayerId();
  private myName = loadPlayerName();
  private myColor = AVATAR_COLORS[0];

  // Local setup seats (2-5 players)
  private localSeats: PlayerConfig[] = [
    { id: 'local-1', name: 'Pemain 1', isBot: false, botDifficulty: 'normal', avatarColor: AVATAR_COLORS[0] },
    { id: 'local-2', name: 'Bot Citrine', isBot: true, botDifficulty: 'normal', avatarColor: AVATAR_COLORS[1] },
    { id: 'local-3', name: 'Bot Zamrud', isBot: true, botDifficulty: 'normal', avatarColor: AVATAR_COLORS[2] },
  ];

  // Online multiplayer state
  private mp: MultiplayerClient;
  private netStatus: 'idle' | 'connecting' | 'connected' | 'error' = 'idle';
  private netMessage = '';
  private onlineRoomCode = '';
  private onlineHostId = '';
  private onlineLobbyPlayers: LobbyPlayer[] = [];
  private joinCodeInput = '';
  private isOnlineGame = false;

  // Supabase Auth & protected route state
  private auth: AuthService;
  private ownsAuth = false;
  private onBackToHub?: () => void;
  private onHashChangeBound = () => this.syncRouteFromHash();
  private authLoading = true;
  private authRecovery = false;
  private authUserEmail = '';
  private authUserId: string | null = null;
  private authFormMode: AuthFormMode = 'login';
  private authEmailInput = '';
  private authPasswordInput = '';
  private authNameInput = '';
  private authNewPasswordInput = '';
  private authMessage = '';
  private authMessageIsError = false;
  private authSubmitting = false;

  // Game state
  private state: GameState | null = null;
  private prevActivePlayerId: string | null = null;
  private prevActionId = 0;

  constructor(
    root: HTMLElement,
    options?: {
      auth?: AuthService;
      initialTab?: LobbyTab;
      onBackToHub?: () => void;
    },
  ) {
    this.root = root;
    this.onBackToHub = options?.onBackToHub;
    loadMutedPref();
    this.localSeats[0].name = this.myName;

    // Check URL invite param ?room=XXXXX or explicit initial tab / hash route
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      this.joinCodeInput = normalizeRoomCode(roomParam);
      this.lobbyTab = 'join';
    } else if (options?.initialTab) {
      this.lobbyTab = options.initialTab;
    } else {
      const h = window.location.hash;
      if (h.includes('online/host')) this.lobbyTab = 'host';
      else if (h.includes('online/join')) this.lobbyTab = 'join';
    }

    if (options?.auth) {
      this.auth = options.auth;
      this.ownsAuth = false;
      this.authLoading = options.auth.loading;
      this.authRecovery = options.auth.isRecovery;
      if (options.auth.user) {
        this.authUserId = options.auth.user.id;
        this.authUserEmail = options.auth.user.email ?? '';
        this.myPlayerId = options.auth.user.id;
        const displayName = getDisplayNameFromUser(options.auth.user);
        if (displayName && (!this.myName || this.myName === 'Pemain 1' || this.myName === 'Host')) {
          this.myName = displayName;
          savePlayerName(displayName);
        }
      }
    } else {
      this.ownsAuth = true;
      this.auth = new AuthService((snap) => {
        this.handleAuthSnapshot(snap.user, snap.loading, snap.isRecovery);
      });
    }

    this.mp = new MultiplayerClient({
      onStatus: (status, message) => {
        this.netStatus = status;
        this.netMessage = message ?? '';
        this.render();
      },
      onLobbySync: (roomCode, players, hostId, started) => {
        this.onlineRoomCode = roomCode;
        this.onlineLobbyPlayers = players;
        this.onlineHostId = hostId;
        if (!started && this.screen === 'game') {
          this.screen = 'lobby';
          this.state = null;
        }
        this.render();
      },
      onGameStart: (state) => {
        this.isOnlineGame = true;
        this.screen = 'game';
        this.modal = null;
        this.setGameState(state);
      },
      onStateSync: (state) => {
        this.setGameState(state);
      },
      onActionRequest: (action) => {
        if (this.mp.role !== 'host' || !this.state) return;
        this.handleHostApplyAction(action);
      },
      onActionRejected: (reason) => {
        sfx.error();
        this.showToast(reason, true);
      },
      onEmote: (_playerId, name, emoji) => {
        this.emoteFloat = { name, emoji, key: Date.now() };
        this.render();
        window.setTimeout(() => {
          if (this.emoteFloat && Date.now() - this.emoteFloat.key >= 2200) {
            this.emoteFloat = null;
            this.render();
          }
        }, 2350);
      },
      onGuestConnected: (playerId, name, avatarColor) => {
        if (this.mp.role !== 'host') return;
        const existing = this.onlineLobbyPlayers.find((p) => p.id === playerId);
        if (existing) {
          existing.connected = true;
          existing.name = name || existing.name;
          existing.avatarColor = avatarColor || existing.avatarColor;
          this.showToast(`${existing.name} terhubung kembali!`);
        } else {
          if (this.onlineLobbyPlayers.length >= 5) {
            this.mp.kickGuest(playerId, 'Room sudah penuh (maks 5 pemain).');
            return;
          }
          const usedColors = new Set(this.onlineLobbyPlayers.map((p) => p.avatarColor));
          const fallbackColor = AVATAR_COLORS.find((c) => !usedColors.has(c)) ?? AVATAR_COLORS[0];
          this.onlineLobbyPlayers.push({
            id: playerId,
            name: name || `Pemain ${this.onlineLobbyPlayers.length + 1}`,
            isHost: false,
            isBot: false,
            botDifficulty: 'normal',
            avatarColor: usedColors.has(avatarColor) ? fallbackColor : avatarColor || fallbackColor,
            connected: true,
          });
          this.showToast(`${name} bergabung ke room!`);
        }
        this.syncOnlineLobby();
        if (this.state) {
          const gp = this.state.players.find((p) => p.id === playerId);
          if (gp) gp.connected = true;
          this.mp.sendToPlayer(playerId, { type: 'STATE_SYNC', state: this.state });
          this.mp.broadcast({ type: 'STATE_SYNC', state: this.state });
          this.render();
        }
      },
      onGuestDisconnected: (playerId) => {
        if (this.mp.role !== 'host') return;
        const lp = this.onlineLobbyPlayers.find((p) => p.id === playerId);
        if (lp) {
          lp.connected = false;
          this.showToast(`${lp.name} terputus sementara.`, true);
        }
        if (this.state) {
          const gp = this.state.players.find((p) => p.id === playerId);
          if (gp) gp.connected = false;
          this.mp.broadcast({ type: 'STATE_SYNC', state: this.state });
        }
        this.syncOnlineLobby();
        this.render();
      },
      onKicked: (reason) => {
        this.screen = 'lobby';
        this.state = null;
        this.onlineRoomCode = '';
        this.onlineLobbyPlayers = [];
        this.showToast(reason, true);
        this.render();
      },
    });
  }

  public handleAuthSnapshot(
    user: import('@supabase/supabase-js').User | null,
    loading: boolean,
    isRecovery: boolean,
  ) {
    this.authLoading = loading;
    this.authRecovery = isRecovery;
    if (user) {
      this.authUserId = user.id;
      this.authUserEmail = user.email ?? '';
      this.myPlayerId = user.id;
      const displayName = getDisplayNameFromUser(user);
      if (displayName && (!this.myName || this.myName === 'Pemain 1' || this.myName === 'Host')) {
        this.myName = displayName;
        savePlayerName(displayName);
      }
    } else {
      this.authUserId = null;
      this.authUserEmail = '';
      this.myPlayerId = getOrCreatePlayerId();
      if (this.isOnlineGame && isSupabaseConfigured()) {
        this.mp.destroy();
        this.isOnlineGame = false;
        this.onlineRoomCode = '';
        this.onlineLobbyPlayers = [];
        this.state = null;
        this.screen = 'lobby';
      }
    }
    this.render();
  }

  public mount() {
    this.ensureAmbientMotes();
    window.addEventListener('hashchange', this.onHashChangeBound);
    if (this.ownsAuth) {
      this.auth.init().catch(() => {
        this.authLoading = false;
        this.render();
      });
    }
    this.render();
  }

  public unmount() {
    window.removeEventListener('hashchange', this.onHashChangeBound);
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.popupTimer !== null) {
      window.clearTimeout(this.popupTimer);
      this.popupTimer = null;
    }
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.mp.destroy();
    if (this.ownsAuth) {
      this.auth.destroy();
    }
  }

  private syncRouteFromHash() {
    const h = window.location.hash;
    if (h.includes('online/host')) this.lobbyTab = 'host';
    else if (h.includes('online/join')) this.lobbyTab = 'join';
    else if (h.includes('/local') || h === '#local') this.lobbyTab = 'local';
    this.render();
  }

  private setLobbyTab(tab: LobbyTab) {
    this.lobbyTab = tab;
    this.authMessage = '';
    const nextHash =
      tab === 'host'
        ? '#/play/century-golem/online/host'
        : tab === 'join'
          ? '#/play/century-golem/online/join'
          : '#/play/century-golem';
    if (window.location.hash !== nextHash) {
      history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
    }
    // Re-verify session with Supabase Auth server when entering protected online routes
    if (isProtectedTab(tab) && isSupabaseConfigured()) {
      this.auth.verifyUser().catch(() => {});
    }
    this.render();
  }

  private async ensureOnlineAuth(): Promise<boolean> {
    if (!isSupabaseConfigured()) {
      this.showToast('Supabase belum dihubungkan — lihat panduan setup di tab Online.', true);
      return false;
    }
    const verified = await this.auth.verifyUser();
    if (!verified) {
      this.authMessage = 'Sesi login diperlukan untuk masuk ke Online Multiplayer.';
      this.authMessageIsError = true;
      this.render();
      this.showToast('Silakan masuk akun terlebih dahulu.', true);
      return false;
    }
    this.myPlayerId = verified.id;
    return true;
  }

  private ensureAmbientMotes() {
    if (document.querySelector('.ambient-motes')) return;
    const wrap = document.createElement('div');
    wrap.className = 'ambient-motes';
    for (let i = 0; i < 18; i++) {
      const m = document.createElement('span');
      m.className = 'mote';
      m.style.left = `${Math.random() * 100}%`;
      m.style.animationDuration = `${12 + Math.random() * 14}s`;
      m.style.animationDelay = `${-Math.random() * 20}s`;
      const size = 2.5 + Math.random() * 3.5;
      m.style.width = `${size}px`;
      m.style.height = `${size}px`;
      wrap.appendChild(m);
    }
    document.body.prepend(wrap);
  }

  private showToast(text: string, isError = false) {
    this.toast = { text, isError };
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.render();
    this.toastTimer = window.setTimeout(() => {
      this.toast = null;
      this.render();
    }, 3000);
  }

  private syncOnlineLobby() {
    this.mp.broadcast({
      type: 'LOBBY_SYNC',
      roomCode: this.onlineRoomCode,
      players: this.onlineLobbyPlayers,
      hostId: this.onlineHostId,
      started: this.screen === 'game',
    });
  }

  private getTurnDelayMs(extraClaimBonus = false): number {
    const base = this.speedMode === 'slow' ? 3200 : this.speedMode === 'normal' ? 2200 : 1200;
    return base + (extraClaimBonus ? 650 : 0);
  }

  private getSpeedLabel(): string {
    return this.speedMode === 'slow' ? 'Lambat' : this.speedMode === 'normal' ? 'Normal' : 'Cepat';
  }

  private showActionPopup(event: ActionEvent) {
    const durationMs = this.getTurnDelayMs(event.kind === 'claim');
    if (this.popupTimer !== null) {
      window.clearTimeout(this.popupTimer);
      this.popupTimer = null;
    }
    this.actionPopup = { event, durationMs, key: Date.now() };
    this.popupTimer = window.setTimeout(() => {
      this.actionPopup = null;
      this.popupTimer = null;
      this.render();
    }, durationMs);
  }

  private setGameState(next: GameState) {
    const prevAction = this.prevActionId;
    const prevActive = this.prevActivePlayerId;
    this.state = next;
    this.prevActionId = next.lastActionId;
    const active = next.players[next.activePlayerIndex];
    this.prevActivePlayerId = active?.id ?? null;

    // Show rich visual action pop-up for EVERY human & bot action
    if (next.lastEvent && next.lastEvent.id > this.lastShownEventId) {
      this.lastShownEventId = next.lastEvent.id;
      this.showActionPopup(next.lastEvent);
    }

    // Sound feedback for state transitions
    if (next.lastActionId > prevAction) {
      const latest = next.log[0];
      if (latest) {
        if (latest.kind === 'claim') sfx.claim();
        else if (latest.kind === 'acquire') sfx.acquire();
        else if (latest.kind === 'rest') sfx.rest();
        else if (latest.kind === 'play') sfx.crystal();
        else if (latest.kind === 'end') sfx.victory();
      }
      if (next.phase !== 'finished' && active && active.id !== prevActive && this.isMyTurn()) {
        sfx.yourTurn();
      }
    }

    // Open discard modal automatically if it's our turn and we exceed 10 crystals
    if (next.phase === 'discarding' && this.isMyTurn()) {
      if (!this.modal || this.modal.type !== 'discard') {
        this.modal = { type: 'discard', drops: emptyPool() };
      }
    } else if (this.modal?.type === 'discard') {
      this.modal = null;
    }

    this.render();
    this.scheduleBotIfNeeded();
  }

  private getViewerPlayer(): PlayerState | null {
    if (!this.state) return null;
    if (this.isOnlineGame) {
      return this.state.players.find((p) => p.id === this.myPlayerId) ?? this.state.players[0];
    }
    // Local / Pass-and-play: show the active player if human, otherwise first human player
    const active = this.state.players[this.state.activePlayerIndex];
    if (active && !active.isBot) return active;
    return this.state.players.find((p) => !p.isBot) ?? active;
  }

  private isMyTurn(): boolean {
    if (!this.state || this.state.phase === 'finished') return false;
    const active = this.state.players[this.state.activePlayerIndex];
    if (!active) return false;
    if (this.isOnlineGame) return active.id === this.myPlayerId;
    return !active.isBot;
  }

  private canControlGame(): boolean {
    return !this.isOnlineGame || this.mp.role === 'host';
  }

  private scheduleBotIfNeeded() {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (!this.state || this.state.phase === 'finished') return;
    if (!this.canControlGame()) return;

    const active = this.state.players[this.state.activePlayerIndex];
    if (!active || !active.isBot) return;

    const delay = this.getTurnDelayMs(this.state.lastEvent?.kind === 'claim');
    this.botTimer = window.setTimeout(() => {
      if (!this.state || this.state.phase === 'finished') return;
      const cur = this.state.players[this.state.activePlayerIndex];
      if (!cur || !cur.isBot) return;
      const action = chooseBotAction(this.state, cur);
      this.handleHostApplyAction(action);
    }, delay);
  }

  private dispatchAction(action: GameAction) {
    if (!this.state) return;
    if (this.isOnlineGame && this.mp.role === 'guest') {
      this.mp.sendToHost({ type: 'ACTION_REQUEST', action });
      this.modal = null;
      this.render();
      return;
    }
    this.handleHostApplyAction(action);
  }

  private handleHostApplyAction(action: GameAction) {
    if (!this.state) return;
    const res = applyAction(this.state, action);
    if (!res.ok) {
      if (this.isOnlineGame && action.playerId !== this.myPlayerId) {
        this.mp.sendToPlayer(action.playerId, { type: 'ACTION_REJECTED', reason: res.reason });
      } else {
        sfx.error();
        this.showToast(res.reason, true);
      }
      return;
    }
    if (action.playerId === this.myPlayerId || !this.isOnlineGame) {
      this.modal = null;
    }
    this.setGameState(res.state);
    if (this.isOnlineGame && this.mp.role === 'host') {
      this.mp.broadcast({ type: 'STATE_SYNC', state: res.state });
    }
  }

  // ==================== LOBBY ACTIONS ====================
  private startLocalGame() {
    if (this.localSeats.length < 2 || this.localSeats.length > 5) {
      this.showToast('Jumlah pemain harus antara 2 sampai 5.', true);
      return;
    }
    const configs = this.localSeats.map((s, i) => ({
      ...s,
      name: s.name.trim() || `Pemain ${i + 1}`,
    }));
    savePlayerName(configs[0].name);
    this.myName = configs[0].name;
    this.isOnlineGame = false;
    this.screen = 'game';
    this.modal = null;
    this.lastShownEventId = 0;
    this.actionPopup = null;
    const state = createInitialState(configs);
    sfx.coin();
    this.setGameState(state);
  }

  private async createOnlineRoom() {
    if (!(await this.ensureOnlineAuth())) return;
    const cleanName = this.myName.trim() || 'Host';
    savePlayerName(cleanName);
    this.myName = cleanName;
    try {
      const code = await this.mp.hostRoom(this.myPlayerId, undefined, cleanName, this.myColor);
      this.onlineRoomCode = code;
      this.onlineHostId = this.myPlayerId;
      this.onlineLobbyPlayers = [
        {
          id: this.myPlayerId,
          name: cleanName,
          isHost: true,
          isBot: false,
          botDifficulty: 'normal',
          avatarColor: this.myColor,
          connected: true,
        },
      ];
      this.showToast(`Room ${code} berhasil dibuat!`);
      this.render();
    } catch (e) {
      this.showToast((e as Error).message, true);
    }
  }

  private async joinOnlineRoom() {
    if (!(await this.ensureOnlineAuth())) return;
    const cleanName = this.myName.trim() || 'Tamu';
    savePlayerName(cleanName);
    this.myName = cleanName;
    const code = normalizeRoomCode(this.joinCodeInput);
    if (!code) {
      this.showToast('Masukkan kode room terlebih dahulu.', true);
      return;
    }
    try {
      await this.mp.joinRoom(code, this.myPlayerId, cleanName, this.myColor);
      this.onlineRoomCode = code;
      this.showToast(`Berhasil bergabung ke room ${code}!`);
      this.render();
    } catch (e) {
      this.showToast((e as Error).message, true);
    }
  }

  private async startOnlineGame() {
    if (this.mp.role !== 'host') return;
    if (!(await this.ensureOnlineAuth())) return;
    if (this.onlineLobbyPlayers.length < 2 || this.onlineLobbyPlayers.length > 5) {
      this.showToast('Minimal 2 pemain (bisa tambah Bot AI).', true);
      return;
    }
    const configs: PlayerConfig[] = this.onlineLobbyPlayers.map((lp) => ({
      id: lp.id,
      name: lp.name,
      isBot: lp.isBot,
      botDifficulty: lp.botDifficulty,
      avatarColor: lp.avatarColor,
    }));
    const state = createInitialState(configs);
    this.isOnlineGame = true;
    this.screen = 'game';
    this.modal = null;
    this.mp.broadcast({ type: 'START_GAME', state });
    this.syncOnlineLobby();
    sfx.coin();
    this.setGameState(state);
  }

  private restartGame() {
    if (!this.state) return;
    if (this.isOnlineGame) {
      if (this.mp.role !== 'host') {
        this.showToast('Hanya host yang dapat memulai ulang permainan.', true);
        return;
      }
      const configs: PlayerConfig[] = this.state.players.map((p) => ({
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        botDifficulty: p.botDifficulty,
        avatarColor: p.avatarColor,
      }));
      const next = createInitialState(configs);
      this.modal = null;
      this.mp.broadcast({ type: 'STATE_SYNC', state: next });
      sfx.coin();
      this.setGameState(next);
      return;
    }
    const configs: PlayerConfig[] = this.state.players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      botDifficulty: p.botDifficulty,
      avatarColor: p.avatarColor,
    }));
    this.modal = null;
    sfx.coin();
    this.setGameState(createInitialState(configs));
  }

  private leaveToLobby() {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.isOnlineGame) {
      this.mp.destroy();
      this.onlineRoomCode = '';
      this.onlineLobbyPlayers = [];
      this.isOnlineGame = false;
    }
    this.state = null;
    this.modal = null;
    this.logOpen = false;
    this.actionPopup = null;
    this.lastShownEventId = 0;
    if (this.popupTimer !== null) {
      window.clearTimeout(this.popupTimer);
      this.popupTimer = null;
    }
    this.screen = 'lobby';
    this.render();
  }

  private copyInviteLink() {
    const code = this.onlineRoomCode;
    if (!code) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${code}`;
    navigator.clipboard
      ?.writeText(url)
      .then(() => this.showToast(`Link undangan room ${code} disalin!`))
      .catch(() => this.showToast(`Kode Room: ${code}`));
  }

  // ==================== RENDERING ====================
  private render() {
    const html = `
      ${this.screen === 'lobby' ? this.renderLobby() : this.renderGame()}
      ${this.renderActionPopup()}
      ${this.renderModal()}
      ${this.screen === 'game' && this.logOpen ? this.renderLogDrawer() : ''}
      ${this.emoteFloat ? `<div class="emote-float" data-key="${this.emoteFloat.key}"><span>${this.emoteFloat.emoji}</span><span>${escapeHtml(this.emoteFloat.name)}</span></div>` : ''}
      ${this.toast ? `<div class="toast ${this.toast.isError ? 'error' : ''}">${escapeHtml(this.toast.text)}</div>` : ''}
    `;
    this.root.innerHTML = html;
    this.bindEvents();
  }

  private renderLobby(): string {
    const previewGolems = ['yellow', 'green', 'blue', 'pink', 'prism'] as const;
    const accountChip = this.authUserId
      ? `<div class="account-pill">
          <span>👤 <b>${escapeHtml(this.myName)}</b> <small>(${escapeHtml(this.authUserEmail)})</small></span>
          <button class="btn-secondary btn-sm" data-action="auth-signout">Keluar Akun</button>
        </div>`
      : '';
    return `
      <div class="lobby-wrap">
        <div class="lobby-hero">
          <div class="hero-badge">Board Game Digital · 2–5 Pemain</div>
          <h1 class="hero-title">CENTURY</h1>
          <div class="hero-subtitle">Golem First Edition</div>
          <div class="hero-golems">
            ${previewGolems.map((k) => `<img class="hero-golem-thumb" src="${golemArtUrl(k)}" alt="Golem ${k}" />`).join('')}
          </div>
          ${accountChip}
        </div>

        <div class="lobby-card">
          <div class="lobby-tabs">
            <button class="lobby-tab ${this.lobbyTab === 'local' ? 'active' : ''}" data-action="tab" data-tab="local">
              🎮 Lokal + Bot AI
            </button>
            <button class="lobby-tab ${this.lobbyTab === 'host' ? 'active' : ''}" data-action="tab" data-tab="host">
              🔒 Buat Room Online
            </button>
            <button class="lobby-tab ${this.lobbyTab === 'join' ? 'active' : ''}" data-action="tab" data-tab="join">
              🔒 Gabung Room
            </button>
          </div>
          <div class="lobby-body">
            ${this.authRecovery ? this.renderPasswordRecoveryCard() : ''}
            ${!this.authRecovery && this.lobbyTab === 'local' ? this.renderLocalTab() : ''}
            ${!this.authRecovery && isProtectedTab(this.lobbyTab) ? this.renderProtectedOnlineView(this.lobbyTab) : ''}
            ${
              this.netMessage && this.lobbyTab !== 'local' && this.authUserId
                ? `<div class="status-banner ${this.netStatus === 'error' ? 'error' : ''}">${escapeHtml(this.netMessage)}</div>`
                : ''
            }
          </div>
        </div>

        <div class="lobby-footer-links">
          ${this.onBackToHub ? `<button class="btn-icon" data-action="back-to-hub">🏠 Katalog Game</button>` : ''}
          <button class="btn-icon" data-action="open-rules">📖 Panduan Main</button>
          <button class="btn-icon" data-action="toggle-mute">${isMuted() ? '🔇 Suara Mati' : '🔊 Suara Nyala'}</button>
        </div>
      </div>
    `;
  }

  private renderLocalTab(): string {
    return `
      <p class="lobby-section-note">
        Main bergantian di 1 perangkat bersama teman dan/atau lawan <b>Bot AI</b>. Standar <b>2–5 pemain</b> (2–3 pemain: 6 Golem, 4–5 pemain: 5 Golem).
      </p>
      <div class="seat-list">
        ${this.localSeats
          .map(
            (seat, idx) => `
          <div class="seat-row">
            <button class="seat-avatar" style="background:${seat.avatarColor}" data-action="cycle-local-color" data-idx="${idx}" title="Ganti warna">
              ${escapeHtml((seat.name[0] || 'P').toUpperCase())}
            </button>
            <input class="seat-input" data-local-name="${idx}" value="${escapeHtml(seat.name)}" maxlength="18" placeholder="Nama pemain" />
            <select class="field-select" data-local-type="${idx}">
              <option value="human" ${!seat.isBot ? 'selected' : ''}>Manusia</option>
              <option value="bot-easy" ${seat.isBot && seat.botDifficulty === 'easy' ? 'selected' : ''}>Bot Mudah</option>
              <option value="bot-normal" ${seat.isBot && seat.botDifficulty === 'normal' ? 'selected' : ''}>Bot Normal</option>
              <option value="bot-hard" ${seat.isBot && seat.botDifficulty === 'hard' ? 'selected' : ''}>Bot Sulit</option>
            </select>
            ${
              this.localSeats.length > 2
                ? `<button class="btn-danger btn-sm" data-action="remove-local-seat" data-idx="${idx}">✕</button>`
                : ''
            }
          </div>`,
          )
          .join('')}
      </div>
      <div class="lobby-actions-row">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${this.localSeats.length < 5 ? `<button class="btn-secondary btn-sm" data-action="add-local-human">+ Pemain</button>` : ''}
          ${this.localSeats.length < 5 ? `<button class="btn-secondary btn-sm" data-action="add-local-bot">+ Bot AI</button>` : ''}
        </div>
        <button class="btn-gold" data-action="start-local">Mulai Permainan ▶</button>
      </div>
    `;
  }

  private renderProtectedOnlineView(tab: 'host' | 'join'): string {
    if (!isSupabaseConfigured()) {
      return `
        <div class="auth-gate">
          <div class="auth-lock-icon">🛠️</div>
          <h3>Hubungkan Supabase Dulu untuk Online Multiplayer</h3>
          <p class="lobby-section-note" style="text-align:center;margin-bottom:10px">
            Rute <b>${tab === 'host' ? 'Buat Room' : 'Gabung Room'}</b> dilindungi <b>Supabase Auth</b> dan memakai <b>Supabase Realtime</b>.
            Tambahkan variabel berikut di <b>Vercel → Settings → Environment Variables</b> lalu <b>Redeploy</b>:
          </p>
          <div class="env-code-box">
            <div><code>VITE_SUPABASE_URL</code> = Project URL Supabase</div>
            <div><code>VITE_SUPABASE_PUBLISHABLE_KEY</code> = <code>sb_publishable_...</code></div>
          </div>
          <p class="lobby-section-note" style="text-align:center;margin-top:10px;margin-bottom:12px">
            Sementara itu, kamu tetap bisa langsung main <b>Lokal + Bot AI</b> tanpa login!
          </p>
          <button class="btn-gold" data-action="tab" data-tab="local">🎮 Main Lokal + Bot AI</button>
        </div>
      `;
    }

    if (this.authLoading) {
      return `
        <div class="auth-gate">
          <div class="auth-lock-icon">⏳</div>
          <h3>Memverifikasi Sesi Login...</h3>
          <p class="lobby-section-note" style="text-align:center">Tunggu sebentar, mengecek status akun ke Supabase Auth.</p>
        </div>
      `;
    }

    if (!this.authUserId) {
      return this.renderAuthGate(tab);
    }

    return tab === 'host' ? this.renderHostTab() : this.renderJoinTab();
  }

  private renderAuthGate(targetTab: 'host' | 'join'): string {
    const mode = this.authFormMode;
    const heading =
      mode === 'login'
        ? 'Masuk untuk Online Multiplayer'
        : mode === 'signup'
          ? 'Daftar Akun Pemain'
          : 'Reset Password Akun';
    const roomHint =
      targetTab === 'join' && this.joinCodeInput
        ? `<div class="status-banner" style="margin-top:0;margin-bottom:12px">🔗 Kode room <b>${escapeHtml(this.joinCodeInput)}</b> siap — masuk dulu agar langsung terhubung!</div>`
        : '';

    return `
      <div class="auth-gate-form">
        <div class="auth-header">
          <span class="auth-badge">🔒 Rute Terlindungi · Supabase Auth</span>
          <h3>${heading}</h3>
          <p class="lobby-section-note" style="margin-bottom:10px">
            Hanya pemain yang sudah login yang bisa membuat atau bergabung ke room online. Mode <b>Lokal + Bot AI</b> tetap terbuka tanpa login.
          </p>
        </div>
        ${roomHint}
        <div class="auth-mode-switch">
          <button class="auth-mode-btn ${mode === 'login' ? 'active' : ''}" data-action="auth-mode" data-mode="login">Masuk</button>
          <button class="auth-mode-btn ${mode === 'signup' ? 'active' : ''}" data-action="auth-mode" data-mode="signup">Daftar</button>
          <button class="auth-mode-btn ${mode === 'forgot' ? 'active' : ''}" data-action="auth-mode" data-mode="forgot">Lupa Password</button>
        </div>
        <form class="form-grid" id="auth-form">
          ${
            mode === 'signup'
              ? `<label class="field-label">
                  Nama Tampilan
                  <input class="field-input" id="auth-name-input" type="text" maxlength="18" value="${escapeHtml(this.authNameInput)}" placeholder="Contoh: Raka" />
                </label>`
              : ''
          }
          <label class="field-label">
            Email
            <input class="field-input" id="auth-email-input" type="email" required autocomplete="email" value="${escapeHtml(this.authEmailInput)}" placeholder="nama@email.com" />
          </label>
          ${
            mode !== 'forgot'
              ? `<label class="field-label">
                  Password
                  <input class="field-input" id="auth-password-input" type="password" required minlength="6" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" value="${escapeHtml(this.authPasswordInput)}" placeholder="Minimal 6 karakter" />
                </label>`
              : ''
          }
          ${
            this.authMessage
              ? `<div class="status-banner ${this.authMessageIsError ? 'error' : ''}" style="margin-top:0">${escapeHtml(this.authMessage)}</div>`
              : ''
          }
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:4px">
            ${
              mode === 'login' && this.authMessageIsError && this.authMessage.includes('belum dikonfirmasi')
                ? `<button type="button" class="btn-secondary btn-sm" data-action="auth-resend">Kirim Ulang Konfirmasi</button>`
                : `<button type="button" class="btn-secondary btn-sm" data-action="tab" data-tab="local">← Main Lokal</button>`
            }
            <button type="submit" class="btn-gold" ${this.authSubmitting ? 'disabled' : ''}>
              ${
                this.authSubmitting
                  ? 'Memproses...'
                  : mode === 'login'
                    ? 'Masuk Sekarang →'
                    : mode === 'signup'
                      ? 'Daftar Akun ✨'
                      : 'Kirim Link Reset'
              }
            </button>
          </div>
        </form>
      </div>
    `;
  }

  private renderPasswordRecoveryCard(): string {
    return `
      <div class="auth-gate-form">
        <div class="auth-header">
          <span class="auth-badge">🔑 Pemulihan Akun</span>
          <h3>Buat Password Baru</h3>
          <p class="lobby-section-note" style="margin-bottom:10px">Masukkan password baru minimal 6 karakter untuk akunmu.</p>
        </div>
        <form class="form-grid" id="recovery-form">
          <label class="field-label">
            Password Baru
            <input class="field-input" id="auth-new-password-input" type="password" required minlength="6" autocomplete="new-password" value="${escapeHtml(this.authNewPasswordInput)}" placeholder="Minimal 6 karakter" />
          </label>
          ${
            this.authMessage
              ? `<div class="status-banner ${this.authMessageIsError ? 'error' : ''}" style="margin-top:0">${escapeHtml(this.authMessage)}</div>`
              : ''
          }
          <div style="display:flex;justify-content:flex-end">
            <button type="submit" class="btn-gold" ${this.authSubmitting ? 'disabled' : ''}>
              ${this.authSubmitting ? 'Menyimpan...' : 'Simpan Password Baru'}
            </button>
          </div>
        </form>
      </div>
    `;
  }

  private renderActionPopup(): string {
    if (this.screen !== 'game' || !this.actionPopup) return '';
    const { event, durationMs } = this.actionPopup;

    let bodyHtml = '';
    if (event.kind === 'produce' && event.gain) {
      bodyHtml = `
        <div class="ap-detail">
          <span class="ap-card-name">${escapeHtml(event.cardName ?? '')}</span>
          <div class="ap-crystals"><span class="ap-plus">+</span>${renderCrystalCluster(event.gain, 24)}</div>
        </div>
      `;
    } else if (event.kind === 'upgrade' && event.steps) {
      bodyHtml = `
        <div class="ap-detail">
          <span class="ap-card-name">${escapeHtml(event.cardName ?? '')}</span>
          <div class="ap-steps">
            ${
              event.steps.length > 0
                ? event.steps
                    .map(
                      (c) => `<span class="ap-step-chip">${crystalSvg(c, 19)} ➜ ${crystalSvg(CRYSTAL_NEXT[c]!, 19)}</span>`,
                    )
                    .join('')
                : '<span>Tanpa upgrade</span>'
            }
          </div>
        </div>
      `;
    } else if (event.kind === 'trade' && event.cost && event.gain) {
      const t = event.times ?? 1;
      const paid = {
        yellow: (event.cost.yellow ?? 0) * t,
        green: (event.cost.green ?? 0) * t,
        blue: (event.cost.blue ?? 0) * t,
        pink: (event.cost.pink ?? 0) * t,
      };
      const got = {
        yellow: (event.gain.yellow ?? 0) * t,
        green: (event.gain.green ?? 0) * t,
        blue: (event.gain.blue ?? 0) * t,
        pink: (event.gain.pink ?? 0) * t,
      };
      bodyHtml = `
        <div class="ap-detail">
          <span class="ap-card-name">${escapeHtml(event.cardName ?? '')} ${t > 1 ? `(${t}×)` : ''}</span>
          <div class="ap-crystals">
            ${renderCrystalCluster(paid, 20)}
            <span class="ap-arrow">➜</span>
            ${renderCrystalCluster(got, 22)}
          </div>
        </div>
      `;
    } else if (event.kind === 'acquire') {
      bodyHtml = `
        <div class="ap-detail">
          <span class="ap-card-name">“${escapeHtml(event.cardName ?? '')}”</span>
          <div class="ap-meta-row">
            ${event.cost ? `<span class="ap-tag-pay">Bayar: ${renderCrystalCluster(event.cost, 16)}</span>` : '<span class="ap-tag-free">Gratis!</span>'}
            ${event.bonus ? `<span class="ap-tag-bonus">Bonus: +${renderCrystalCluster(event.bonus, 16)}</span>` : ''}
          </div>
        </div>
      `;
    } else if (event.kind === 'rest') {
      bodyHtml = `
        <div class="ap-detail">
          <div class="ap-rest-line">🔄 Menarik kembali <b>${event.restCount ?? 0} kartu</b> ke tangan</div>
        </div>
      `;
    } else if (event.kind === 'claim') {
      bodyHtml = `
        <div class="ap-golem-row">
          ${event.golemArt ? `<img class="ap-golem-img" src="${golemArtUrl(event.golemArt)}" alt="${escapeHtml(event.cardName ?? 'Golem')}" />` : ''}
          <div class="ap-detail" style="align-items:flex-start;text-align:left">
            <span class="ap-card-name">“${escapeHtml(event.cardName ?? '')}”</span>
            <div class="ap-golem-vp">
              <span class="ap-vp-pill">+${event.golemPoints ?? 0}★</span>
              ${event.coin ? `<span class="ap-coin-pill">${coinSvg(event.coin, 22)} +${event.coin === 'copper' ? 3 : 1}★</span>` : ''}
            </div>
            ${event.cost ? `<div class="ap-crystals" style="gap:2px">${renderCrystalCluster(event.cost, 16)}</div>` : ''}
            ${event.triggersFinalRound ? `<div class="ap-final-alert">🔥 Putaran Terakhir Dimulai!</div>` : ''}
          </div>
        </div>
      `;
    } else if (event.kind === 'discard' && event.cost) {
      bodyHtml = `
        <div class="ap-detail">
          <div class="ap-crystals"><span class="ap-minus">−</span>${renderCrystalCluster(event.cost, 20)}</div>
          <span class="ap-sub">Kelebihan batas karavan (maks 10)</span>
        </div>
      `;
    }

    return `
      <div class="action-popup action-popup-${event.kind}" data-action="dismiss-popup" role="status" aria-live="polite" title="Klik untuk menutup">
        <div class="ap-head">
          <div class="ap-avatar" style="background:${event.playerColor}">${escapeHtml((event.playerName[0] || 'P').toUpperCase())}</div>
          <div class="ap-who">
            <span class="ap-name">${escapeHtml(event.playerName)} ${event.isBot ? '<small class="ap-bot-tag">BOT</small>' : ''}</span>
            <span class="ap-badge ap-badge-${event.kind}">${escapeHtml(event.badge)}</span>
          </div>
          <span class="ap-close">✕</span>
        </div>
        ${bodyHtml}
        <div class="ap-timer-bar" style="animation-duration:${durationMs}ms"></div>
      </div>
    `;
  }

  private renderHostTab(): string {
    const transportInfo = isSupabaseConfigured()
      ? `<div class="transport-badge transport-supabase">🟢 Server: <b>${getTransportLabel()}</b> — stabil di semua jaringan!</div>`
      : `<div class="transport-badge transport-peerjs">🟡 Mode: <b>${getTransportLabel()}</b> — tambahkan env Supabase di Vercel agar anti error host tidak ditemukan.</div>`;

    if (!this.onlineRoomCode || this.mp.role !== 'host') {
      return `
        ${transportInfo}
        <p class="lobby-section-note">
          Buat ruang online dengan <b>kode room</b> & link undangan yang bisa dibuka langsung oleh teman dari HP maupun laptop.
        </p>
        <div class="form-grid">
          <label class="field-label">
            Nama Kamu (Host)
            <input class="field-input" id="host-name-input" value="${escapeHtml(this.myName)}" maxlength="18" placeholder="Nama kamu" />
          </label>
          <div style="display:flex;justify-content:flex-end;margin-top:4px">
            <button class="btn-gold" data-action="create-room" ${this.netStatus === 'connecting' ? 'disabled' : ''}>
              ${this.netStatus === 'connecting' ? 'Membuat Room...' : 'Buat Room Sekarang ✨'}
            </button>
          </div>
        </div>
      `;
    }

    return `
      <div class="room-code-box">
        <div>
          <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.12em">Kode Room</div>
          <div class="room-code-val">${escapeHtml(this.onlineRoomCode)}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn-secondary btn-sm" data-action="copy-invite">📋 Salin Link</button>
          <button class="btn-danger btn-sm" data-action="leave-room">Tutup Room</button>
        </div>
      </div>

      <div class="seat-list">
        ${this.onlineLobbyPlayers
          .map(
            (p) => `
          <div class="seat-row">
            <div class="seat-avatar" style="background:${p.avatarColor};cursor:default">
              ${escapeHtml((p.name[0] || 'P').toUpperCase())}
            </div>
            <div style="flex:1;font-weight:700">${escapeHtml(p.name)}</div>
            ${p.isHost ? '<span class="seat-tag">Host</span>' : ''}
            ${p.isBot ? `<span class="seat-tag seat-tag-bot">Bot ${p.botDifficulty}</span>` : ''}
            ${!p.isBot && !p.connected ? '<span class="seat-tag seat-tag-offline">Offline</span>' : ''}
            ${!p.isHost ? `<button class="btn-danger btn-sm" data-action="kick-online" data-id="${escapeHtml(p.id)}">✕</button>` : ''}
          </div>`,
          )
          .join('')}
      </div>

      <div class="lobby-actions-row">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${this.onlineLobbyPlayers.length < 5 ? `<button class="btn-secondary btn-sm" data-action="add-online-bot" data-diff="normal">+ Bot Normal</button>` : ''}
          ${this.onlineLobbyPlayers.length < 5 ? `<button class="btn-secondary btn-sm" data-action="add-online-bot" data-diff="hard">+ Bot Sulit</button>` : ''}
        </div>
        <button class="btn-gold" data-action="start-online" ${this.onlineLobbyPlayers.length < 2 ? 'disabled' : ''}>
          Mulai (${this.onlineLobbyPlayers.length}/5) ▶
        </button>
      </div>
    `;
  }

  private renderJoinTab(): string {
    if (this.mp.role === 'guest' && this.onlineLobbyPlayers.length > 0) {
      return `
        <div class="room-code-box">
          <div>
            <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.12em">Di dalam Room</div>
            <div class="room-code-val">${escapeHtml(this.onlineRoomCode)}</div>
          </div>
          <button class="btn-danger btn-sm" data-action="leave-room">Keluar</button>
        </div>
        <div class="seat-list">
          ${this.onlineLobbyPlayers
            .map(
              (p) => `
            <div class="seat-row">
              <div class="seat-avatar" style="background:${p.avatarColor};cursor:default">
                ${escapeHtml((p.name[0] || 'P').toUpperCase())}
              </div>
              <div style="flex:1;font-weight:700">${escapeHtml(p.name)} ${p.id === this.myPlayerId ? '(Kamu)' : ''}</div>
              ${p.isHost ? '<span class="seat-tag">Host</span>' : ''}
              ${p.isBot ? `<span class="seat-tag seat-tag-bot">Bot ${p.botDifficulty}</span>` : ''}
            </div>`,
            )
            .join('')}
        </div>
        <p class="lobby-section-note" style="text-align:center;margin-bottom:0">
          Menunggu host memulai permainan...
        </p>
      `;
    }

    const transportInfo = isSupabaseConfigured()
      ? `<div class="transport-badge transport-supabase">🟢 Server: <b>${getTransportLabel()}</b> — stabil di semua jaringan!</div>`
      : `<div class="transport-badge transport-peerjs">🟡 Mode: <b>${getTransportLabel()}</b> — tambahkan env Supabase di Vercel agar anti error host tidak ditemukan.</div>`;

    return `
      ${transportInfo}
      <p class="lobby-section-note">
        Masukkan kode room dari temanmu (atau langsung buka link undangan yang dikirim).
      </p>
      <div class="form-grid">
        <label class="field-label">
          Nama Kamu
          <input class="field-input" id="join-name-input" value="${escapeHtml(this.myName)}" maxlength="18" placeholder="Nama kamu" />
        </label>
        <label class="field-label">
          Kode Room
          <input class="field-input" id="join-code-input" value="${escapeHtml(this.joinCodeInput)}" maxlength="8" placeholder="Contoh: G7K2P" style="text-transform:uppercase;letter-spacing:0.16em;font-weight:800" />
        </label>
        <div style="display:flex;justify-content:flex-end;margin-top:4px">
          <button class="btn-gold" data-action="join-room" ${this.netStatus === 'connecting' ? 'disabled' : ''}>
            ${this.netStatus === 'connecting' ? 'Menghubungkan...' : 'Gabung Room →'}
          </button>
        </div>
      </div>
    `;
  }

  // ==================== GAME BOARD RENDER ====================
  private renderGame(): string {
    const s = this.state;
    if (!s) return '';
    const active = s.players[s.activePlayerIndex];
    const viewer = this.getViewerPlayer()!;
    const myTurn = this.isMyTurn() && s.phase === 'playing';
    const targetGolems = s.targetGolemCount;

    return `
      <div class="board-shell">
        <header class="hud-bar">
          <div class="hud-left">
            ${this.onBackToHub ? `<button class="btn-icon btn-sm" data-action="back-to-hub" title="Kembali ke katalog Boardgame Digital">🏠 Katalog</button>` : ''}
            <span class="hud-title">CENTURY · GOLEM</span>
            <span class="hud-pill">Ronde ${s.round}</span>
            <span class="hud-pill">Target ${targetGolems} Golem</span>
            ${
              s.finalRoundTriggered
                ? `<span class="hud-pill hud-pill-final">🔥 Putaran Terakhir!</span>`
                : ''
            }
            ${
              this.isOnlineGame && this.onlineRoomCode
                ? `<button class="hud-pill hud-room" data-action="copy-invite" title="Salin link undangan">Room ${escapeHtml(this.onlineRoomCode)} 📋</button>`
                : ''
            }
          </div>
          <div class="hud-right">
            <button class="btn-icon" data-action="cycle-speed" title="Atur kecepatan jeda giliran & pop-up">⏱ ${this.getSpeedLabel()}</button>
            <button class="btn-icon" data-action="toggle-log">📜 Log</button>
            <button class="btn-icon" data-action="open-rules">📖 Aturan</button>
            <button class="btn-icon" data-action="toggle-mute">${isMuted() ? '🔇' : '🔊'}</button>
            <button class="btn-icon" data-action="leave-game">🚪 Keluar</button>
          </div>
        </header>

        <!-- Players Strip -->
        <section class="players-strip">
          ${s.players
            .map((p) => {
              const isAct = p.id === active.id;
              const isView = p.id === viewer.id;
              return `
                <div class="p-chip ${isAct ? 'active' : ''} ${isView ? 'is-me' : ''}" data-action="view-claimed" data-player-id="${escapeHtml(p.id)}" style="cursor:pointer" title="Lihat Golem milik ${escapeHtml(p.name)}">
                  <div class="p-chip-top">
                    <div class="p-dot" style="background:${p.avatarColor}">${escapeHtml((p.name[0] || 'P').toUpperCase())}</div>
                    <div class="p-name">${escapeHtml(p.name)} ${p.isBot ? '🤖' : ''} ${isView && this.isOnlineGame ? '<small>(Kamu)</small>' : ''}</div>
                    <div class="p-score">${liveScore(p)}★</div>
                  </div>
                  <div class="p-chip-meta">
                    <div class="p-stats">
                      <span>🗿 ${p.claimedGolems.length}/${targetGolems}</span>
                      <span>🃏 ${p.hand.length}/${p.hand.length + p.discard.length}</span>
                      ${p.copperCoins > 0 ? `<span title="Koin Tembaga (3★)">${coinSvg('copper', 16)}×${p.copperCoins}</span>` : ''}
                      ${p.silverCoins > 0 ? `<span title="Koin Perak (1★)">${coinSvg('silver', 16)}×${p.silverCoins}</span>` : ''}
                    </div>
                    <span>${totalCrystals(p.caravan)}/10</span>
                  </div>
                  <div class="p-cry-row">${renderCrystalCompact(p.caravan, 14)}</div>
                </div>
              `;
            })
            .join('')}
        </section>

        <!-- Golem Shrine Row -->
        <section class="zone-panel">
          <div class="zone-header">
            <div class="zone-title">🗿 Altar Golem</div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <span class="coin-pill copper">${coinSvg('copper', 18)} Stok ${s.copperSupply}</span>
              <span class="coin-pill silver">${coinSvg('silver', 18)} Stok ${s.silverSupply}</span>
              <span class="zone-deck">Dek: ${s.golemDeck.length}</span>
            </div>
          </div>
          <div class="golem-row">
            ${s.golemDisplay
              .map((g, idx) => {
                const coin = getSlotBonusCoin(s, idx);
                const affordable = myTurn && canAfford(viewer.caravan, g.cost);
                return `
                  <div class="golem-slot">
                    <div class="coin-badge-bar">
                      ${
                        coin === 'copper'
                          ? `<span class="coin-pill copper">${coinSvg('copper', 18)} +3★</span>`
                          : coin === 'silver'
                            ? `<span class="coin-pill silver">${coinSvg('silver', 18)} +1★</span>`
                            : ''
                      }
                    </div>
                    <button class="golem-card ${affordable ? 'affordable' : ''}" data-action="claim-golem" data-idx="${idx}" ${affordable ? '' : 'disabled'}>
                      <div class="golem-art-wrap">
                        <img class="golem-art" src="${golemArtUrl(g.art)}" alt="${escapeHtml(g.name)}" loading="lazy" />
                        <div class="golem-vp">${g.points}</div>
                        ${affordable ? '<div class="golem-claim-tag">Klaim!</div>' : ''}
                      </div>
                      <div class="golem-body">
                        <div class="golem-name">${escapeHtml(g.name)}</div>
                        <div class="golem-cost">${renderCrystalCluster(g.cost, 19)}</div>
                      </div>
                    </button>
                  </div>
                `;
              })
              .join('')}
          </div>
        </section>

        <!-- Merchant Market Row -->
        <section class="zone-panel">
          <div class="zone-header">
            <div class="zone-title">🃏 Pasar Kartu Pedagang</div>
            <div style="display:flex;gap:8px;align-items:center">
              <span class="zone-deck">Taruh 1 kristal di tiap kartu yang dilewati · Dek: ${s.merchantDeck.length}</span>
            </div>
          </div>
          <div class="market-row">
            ${s.market
              .map((slot, idx) => {
                const canBuy = myTurn && totalCrystals(viewer.caravan) >= idx;
                const bonusCount = totalCrystals(slot.crystals);
                return `
                  <div class="merchant-slot">
                    <div class="slot-cost-bar">
                      <span class="slot-fee-badge ${idx === 0 ? 'free' : ''}">
                        ${idx === 0 ? 'Gratis' : `Bayar ${idx}`}
                      </span>
                      ${
                        bonusCount > 0
                          ? `<span class="slot-bonus" title="Bonus kristal di atas kartu">${renderCrystalCluster(slot.crystals, 13)}</span>`
                          : ''
                      }
                    </div>
                    <button class="m-card m-card-${slot.card.kind} ${canBuy ? 'clickable' : ''}" data-action="acquire-market" data-idx="${idx}" ${canBuy ? '' : 'disabled'}>
                      <span class="m-card-kind">${slot.card.kind === 'produce' ? 'Hasil' : slot.card.kind === 'upgrade' ? 'Upgrade' : 'Tukar'}</span>
                      ${renderMerchantEffect(slot.card)}
                      <span class="m-card-name">${escapeHtml(slot.card.name)}</span>
                    </button>
                  </div>
                `;
              })
              .join('')}
          </div>
        </section>

        <!-- Active / Viewer Player Dock -->
        <section class="player-dock">
          <div class="dock-top">
            <div class="turn-banner">
              <div class="turn-dot" style="background:${active.avatarColor}">${escapeHtml((active.name[0] || 'P').toUpperCase())}</div>
              <div>
                <div class="turn-label">
                  ${
                    s.phase === 'finished'
                      ? 'Permainan Selesai!'
                      : this.isMyTurn()
                        ? this.isOnlineGame
                          ? 'Giliranmu!'
                          : `Giliran ${escapeHtml(active.name)}`
                        : `Menunggu ${escapeHtml(active.name)}${active.isBot ? ' berpikir...' : '...'}`
                  }
                </div>
                <div class="turn-hint">
                  ${
                    s.phase === 'discarding'
                      ? `Karavan melebihi ${CARAVAN_LIMIT} kristal — buang kelebihannya!`
                      : this.isMyTurn()
                        ? 'Pilih 1 aksi: mainkan kartu tangan, ambil kartu pasar, istirahat, atau klaim Golem.'
                        : 'Pantau papan sambil menunggu giliran berikutnya.'
                  }
                </div>
              </div>
            </div>

            ${this.renderCaravanBar(viewer)}

            <div class="dock-controls">
              <button class="btn-secondary btn-sm" data-action="rest" ${myTurn && viewer.discard.length > 0 ? '' : 'disabled'}>
                🔄 Istirahat (${viewer.discard.length})
              </button>
              <button class="btn-secondary btn-sm" data-action="view-claimed" data-player-id="${escapeHtml(viewer.id)}">
                🗿 Golem (${viewer.claimedGolems.length})
              </button>
              <div class="emote-bar">
                ${EMOTES.map((e) => `<button class="emote-btn" data-action="emote" data-emoji="${e}" title="Kirim reaksi">${e}</button>`).join('')}
              </div>
            </div>
          </div>

          <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.1em;margin-bottom:7px">
            Tangan ${escapeHtml(viewer.name)} (${viewer.hand.length} kartu)
          </div>
          <div class="hand-grid">
            ${
              viewer.hand.length > 0
                ? viewer.hand
                    .map((card) => {
                      const playable = this.canPlayCard(viewer, card) && myTurn;
                      return `
                        <button class="m-card m-card-${card.kind} ${card.isStarter ? 'starter' : ''} ${playable ? 'clickable playable' : ''}" data-action="play-card" data-card-id="${escapeHtml(card.id)}" ${playable ? '' : 'disabled'}>
                          <span class="m-card-kind">${card.kind === 'produce' ? 'Hasil' : card.kind === 'upgrade' ? 'Upgrade' : 'Tukar'}</span>
                          ${renderMerchantEffect(card)}
                          <span class="m-card-name">${escapeHtml(card.name)}</span>
                        </button>
                      `;
                    })
                    .join('')
                : `<div style="color:var(--text-muted);font-size:13px;padding:12px 0">Tangan kosong — klik <b>Istirahat</b> untuk menarik kembali semua kartu!</div>`
            }
          </div>

          ${
            viewer.discard.length > 0
              ? `<div class="discard-strip">
                  <span>Sudah dimainkan:</span>
                  ${viewer.discard.map((c) => `<span class="discard-pill">${escapeHtml(c.name)}</span>`).join('')}
                </div>`
              : ''
          }
        </section>
      </div>
    `;
  }

  private renderCaravanBar(player: PlayerState): string {
    const crystalsList: Crystal[] = [];
    for (const c of CRYSTALS) {
      for (let i = 0; i < player.caravan[c]; i++) crystalsList.push(c);
    }
    const count = crystalsList.length;
    const totalSlots = Math.max(CARAVAN_LIMIT, count);

    return `
      <div class="caravan-box">
        <span class="caravan-label ${count > CARAVAN_LIMIT ? 'over' : ''}">Karavan ${count}/${CARAVAN_LIMIT}</span>
        <div class="caravan-slots">
          ${Array.from({ length: totalSlots })
            .map((_, i) => {
              const cry = crystalsList[i];
              const isOver = i >= CARAVAN_LIMIT;
              return `<div class="caravan-slot ${cry ? 'filled' : ''} ${isOver ? 'overflow' : ''}">${cry ? crystalSvg(cry, 19) : ''}</div>`;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  private canPlayCard(player: PlayerState, card: MerchantCard): boolean {
    if (card.kind === 'produce') return true;
    if (card.kind === 'upgrade') {
      return player.caravan.yellow + player.caravan.green + player.caravan.blue > 0;
    }
    if (card.kind === 'trade') {
      return getMaxTradeRepeats(player.caravan, card) >= 1;
    }
    return false;
  }

  private renderLogDrawer(): string {
    const s = this.state;
    if (!s) return '';
    return `
      <aside class="log-drawer">
        <div class="log-head">
          <h3>📜 Riwayat Aksi</h3>
          <button class="btn-icon btn-sm" data-action="toggle-log">✕</button>
        </div>
        <div class="log-list">
          ${s.log
            .map(
              (entry) => `
            <div class="log-item kind-${entry.kind}">
              <b style="color:${entry.playerColor}">${escapeHtml(entry.playerName)}</b> ${escapeHtml(entry.text)}
            </div>`,
            )
            .join('')}
        </div>
      </aside>
    `;
  }

  // ==================== MODALS ====================
  private renderModal(): string {
    // End game podium overrides non-rules modals
    if (this.screen === 'game' && this.state?.phase === 'finished' && this.state.scores && this.modal?.type !== 'rules') {
      return this.renderEndGameModal();
    }

    if (!this.modal) return '';

    switch (this.modal.type) {
      case 'rules':
        return this.renderRulesModal();
      case 'upgrade':
        return this.renderUpgradeModal(this.modal.cardId, this.modal.steps);
      case 'trade':
        return this.renderTradeModal(this.modal.cardId, this.modal.times);
      case 'acquire':
        return this.renderAcquireModal(this.modal.marketIndex, this.modal.payments);
      case 'claim':
        return this.renderClaimModal(this.modal.golemIndex);
      case 'discard':
        return this.renderDiscardModal(this.modal.drops);
      case 'claimed':
        return this.renderClaimedGolemsModal(this.modal.playerId);
    }
  }

  private renderUpgradeModal(cardId: string, steps: Crystal[]): string {
    const viewer = this.getViewerPlayer();
    if (!viewer) return '';
    const card = viewer.hand.find((c) => c.id === cardId);
    if (!card || !card.upgradeSteps) return '';
    const max = card.upgradeSteps;
    const remaining = max - steps.length;
    const res = applyUpgradeSteps(viewer.caravan, steps);
    const working = res.ok ? res.next : viewer.caravan;

    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <h2>Upgrade Kristal (${escapeHtml(card.name)})</h2>
          <p class="modal-sub">
            Klik kristal untuk menaikkan 1 tingkat (<b>Kuning → Hijau → Biru → Pink</b>). Sisa langkah: <b>${remaining}</b> dari ${max}.
          </p>
          <div class="modal-preview">
            ${renderCrystalCompact(working, 22)}
          </div>
          <div class="picker-grid">
            ${(['yellow', 'green', 'blue'] as Crystal[])
              .map((c) => {
                const avail = working[c];
                const next = CRYSTAL_NEXT[c]!;
                return `
                  <button class="picker-btn" data-action="upgrade-pick" data-crystal="${c}" ${remaining <= 0 || avail <= 0 ? 'disabled' : ''}>
                    ${crystalSvg(c, 20)} → ${crystalSvg(next, 20)} <span>(${avail})</span>
                  </button>
                `;
              })
              .join('')}
          </div>
          ${
            steps.length > 0
              ? `<div class="step-list">
                  ${steps
                    .map(
                      (c, i) => `
                    <div class="step-row">
                      <span>Langkah ${i + 1}: ${CRYSTAL_LABEL[c]} → ${CRYSTAL_LABEL[CRYSTAL_NEXT[c]!]}</span>
                      <span>${crystalSvg(c, 16)} → ${crystalSvg(CRYSTAL_NEXT[c]!, 16)}</span>
                    </div>`,
                    )
                    .join('')}
                </div>`
              : ''
          }
          <div class="modal-actions">
            <button class="btn-secondary" data-action="upgrade-undo" ${steps.length === 0 ? 'disabled' : ''}>↩ Undo</button>
            <button class="btn-secondary" data-action="close-modal">Batal</button>
            <button class="btn-gold" data-action="upgrade-confirm">Konfirmasi Upgrade</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderTradeModal(cardId: string, times: number): string {
    const viewer = this.getViewerPlayer();
    if (!viewer) return '';
    const card = viewer.hand.find((c) => c.id === cardId);
    if (!card || !card.from || !card.to) return '';
    const maxTimes = getMaxTradeRepeats(viewer.caravan, card);
    const safeTimes = Math.min(Math.max(1, times), Math.max(1, maxTimes));
    const after = addPools(subPools(viewer.caravan, card.from, safeTimes), card.to, safeTimes);
    const afterTotal = totalCrystals(after);

    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <h2>Tukar Kristal (${escapeHtml(card.name)})</h2>
          <p class="modal-sub">
            Pilih berapa kali ingin mengulang penukaran ini (maksimal <b>${maxTimes}×</b>).
          </p>
          <div class="repeat-pills">
            ${Array.from({ length: maxTimes })
              .map(
                (_, i) =>
                  `<button class="repeat-pill ${safeTimes === i + 1 ? 'active' : ''}" data-action="trade-times" data-times="${i + 1}">${i + 1}×</button>`,
              )
              .join('')}
          </div>
          <div class="modal-preview" style="flex-direction:column;gap:8px">
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center">
              ${renderCrystalCluster(
                {
                  yellow: (card.from.yellow ?? 0) * safeTimes,
                  green: (card.from.green ?? 0) * safeTimes,
                  blue: (card.from.blue ?? 0) * safeTimes,
                  pink: (card.from.pink ?? 0) * safeTimes,
                },
                22,
              )}
              <span style="font-size:18px;color:var(--gold-light);font-weight:800">➔</span>
              ${renderCrystalCluster(
                {
                  yellow: (card.to.yellow ?? 0) * safeTimes,
                  green: (card.to.green ?? 0) * safeTimes,
                  blue: (card.to.blue ?? 0) * safeTimes,
                  pink: (card.to.pink ?? 0) * safeTimes,
                },
                22,
              )}
            </div>
            <div style="font-size:12px;color:${afterTotal > CARAVAN_LIMIT ? 'var(--danger)' : 'var(--text-muted)'}">
              Total karavan setelah tukar: <b>${afterTotal}/${CARAVAN_LIMIT}</b>
              ${afterTotal > CARAVAN_LIMIT ? ' (perlu buang kelebihan)' : ''}
            </div>
          </div>
          <div class="modal-actions">
            <button class="btn-secondary" data-action="close-modal">Batal</button>
            <button class="btn-gold" data-action="trade-confirm">Tukar ${safeTimes}×</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderAcquireModal(marketIndex: number, payments: Crystal[]): string {
    const s = this.state;
    const viewer = this.getViewerPlayer();
    if (!s || !viewer) return '';
    const slot = s.market[marketIndex];
    if (!slot) return '';

    const paidPool = emptyPool();
    payments.forEach((c) => (paidPool[c] += 1));
    const remainingPool = subPools(viewer.caravan, paidPool);
    const needMore = marketIndex - payments.length;
    const bonusTotal = totalCrystals(slot.crystals);

    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <h2>Ambil "${escapeHtml(slot.card.name)}"</h2>
          <p class="modal-sub">
            Taruh 1 kristal di setiap kartu yang dilewati (${marketIndex} kristal).
            ${bonusTotal > 0 ? `Kamu juga mendapatkan <b>+${bonusTotal} bonus kristal</b> di atas kartu ini!` : ''}
          </p>
          <div class="modal-preview">
            ${renderMerchantEffect(slot.card)}
            ${
              bonusTotal > 0
                ? `<div style="border-left:1.5px solid rgba(30,41,82,0.14);padding-left:12px">
                    <div style="font-size:11px;color:var(--gold-light);margin-bottom:4px">Bonus:</div>
                    ${renderCrystalCluster(slot.crystals, 18)}
                  </div>`
                : ''
            }
          </div>

          <div class="step-list">
            ${Array.from({ length: marketIndex })
              .map((_, i) => {
                const chosen = payments[i];
                const skipped = s.market[i].card;
                return `
                  <div class="step-row">
                    <span>Slot ${i + 1}: <b>${escapeHtml(skipped.name)}</b></span>
                    <span>${chosen ? `${crystalSvg(chosen, 18)} ${CRYSTAL_LABEL[chosen]}` : '<i style="color:var(--text-muted)">Belum dipilih</i>'}</span>
                  </div>
                `;
              })
              .join('')}
          </div>

          ${
            needMore > 0
              ? `
                <div style="text-align:center;font-size:12px;color:var(--gold-light);margin-bottom:8px">
                  Pilih kristal untuk Slot ${payments.length + 1}:
                </div>
                <div class="picker-grid">
                  ${CRYSTALS.map(
                    (c) => `
                    <button class="picker-btn" data-action="acq-pick" data-crystal="${c}" ${remainingPool[c] <= 0 ? 'disabled' : ''}>
                      ${crystalSvg(c, 20)} ${CRYSTAL_LABEL[c]} (${remainingPool[c]})
                    </button>`,
                  ).join('')}
                </div>
              `
              : `<div style="text-align:center;color:#047857;font-size:13px;font-weight:800">✓ Semua pembayaran sudah dipilih!</div>`
          }

          <div class="modal-actions">
            <button class="btn-secondary" data-action="acq-auto">⚡ Isi Termurah</button>
            <button class="btn-secondary" data-action="acq-undo" ${payments.length === 0 ? 'disabled' : ''}>↩ Undo</button>
            <button class="btn-secondary" data-action="close-modal">Batal</button>
            <button class="btn-gold" data-action="acq-confirm" ${needMore > 0 ? 'disabled' : ''}>Ambil Kartu</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderClaimModal(golemIndex: number): string {
    const s = this.state;
    const viewer = this.getViewerPlayer();
    if (!s || !viewer) return '';
    const golem = s.golemDisplay[golemIndex];
    if (!golem) return '';
    const coin = getSlotBonusCoin(s, golemIndex);
    const triggersEnd =
      viewer.claimedGolems.length + 1 >= s.targetGolemCount && !s.finalRoundTriggered;

    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <h2>Klaim Golem "${escapeHtml(golem.name)}"?</h2>
          <p class="modal-sub">
            Kamu akan membayar kristal di bawah ini untuk mendapatkan <b>${golem.points} poin</b>${coin === 'copper' ? ' + <b>Koin Tembaga (+3★)</b>' : coin === 'silver' ? ' + <b>Koin Perak (+1★)</b>' : ''}.
          </p>
          <div class="modal-preview">
            <img src="${golemArtUrl(golem.art)}" alt="${escapeHtml(golem.name)}" style="width:110px;height:110px;object-fit:cover;border-radius:12px;border:2px solid var(--gold)" />
            <div style="display:flex;flex-direction:column;gap:8px;align-items:center">
              <div style="font-family:var(--font-display);font-size:26px;font-weight:800;color:var(--gold-light)">${golem.points}★</div>
              <div>${renderCrystalCluster(golem.cost, 22)}</div>
              ${coin ? `<div>${coinSvg(coin, 30)} <b style="font-size:12px">+${coin === 'copper' ? 3 : 1}★ Bonus</b></div>` : ''}
            </div>
          </div>
          ${
            triggersEnd
              ? `<div class="status-banner" style="background:#fce7f3;border-color:#ec4899;color:#9d174d">
                  🔥 Ini adalah Golem ke-${s.targetGolemCount} kamu dan akan memicu <b>putaran terakhir</b>!
                </div>`
              : ''
          }
          <div class="modal-actions">
            <button class="btn-secondary" data-action="close-modal">Batal</button>
            <button class="btn-gold" data-action="claim-confirm">Klaim Sekarang ✨</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderDiscardModal(drops: CrystalPool): string {
    const viewer = this.getViewerPlayer();
    if (!viewer) return '';
    const excess = totalCrystals(viewer.caravan) - CARAVAN_LIMIT;
    const dropped = totalCrystals(drops);
    const leftToDrop = excess - dropped;
    const remaining = subPools(viewer.caravan, drops);

    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <h2>Batas Karavan 10 Kristal</h2>
          <p class="modal-sub">
            Kamu memiliki <b>${totalCrystals(viewer.caravan)}</b> kristal. Buang tepat <b>${excess}</b> kristal (sisa harus dibuang: <b>${leftToDrop}</b>).
          </p>
          <div class="picker-grid">
            ${CRYSTALS.map(
              (c) => `
              <button class="picker-btn" data-action="discard-pick" data-crystal="${c}" ${leftToDrop <= 0 || remaining[c] <= 0 ? 'disabled' : ''}>
                ${crystalSvg(c, 22)} ${CRYSTAL_LABEL[c]} (${remaining[c]})
              </button>`,
            ).join('')}
          </div>
          ${
            dropped > 0
              ? `<div class="modal-preview">
                  <span style="font-size:12px;color:var(--danger)">Akan dibuang:</span>
                  ${renderCrystalCluster(drops, 20)}
                </div>`
              : ''
          }
          <div class="modal-actions">
            <button class="btn-secondary" data-action="discard-auto">⚡ Buang Termurah</button>
            <button class="btn-secondary" data-action="discard-reset" ${dropped === 0 ? 'disabled' : ''}>Reset</button>
            <button class="btn-gold" data-action="discard-confirm" ${leftToDrop !== 0 ? 'disabled' : ''}>Buang & Selesai Giliran</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderClaimedGolemsModal(playerId: string): string {
    const s = this.state;
    if (!s) return '';
    const p = s.players.find((pl) => pl.id === playerId);
    if (!p) return '';

    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="modal-card" style="max-width:600px">
          <h2>Golem Milik ${escapeHtml(p.name)}</h2>
          <p class="modal-sub">
            Total <b>${p.claimedGolems.length}/${s.targetGolemCount}</b> Golem · Skor saat ini <b>${liveScore(p)}★</b>
            ${p.copperCoins > 0 ? ` · ${coinSvg('copper', 16)}×${p.copperCoins}` : ''}
            ${p.silverCoins > 0 ? ` · ${coinSvg('silver', 16)}×${p.silverCoins}` : ''}
          </p>
          ${
            p.claimedGolems.length > 0
              ? `<div class="claimed-grid">
                  ${p.claimedGolems
                    .map(
                      (g) => `
                    <div class="golem-card">
                      <div class="golem-art-wrap">
                        <img class="golem-art" src="${golemArtUrl(g.art)}" alt="${escapeHtml(g.name)}" />
                        <div class="golem-vp">${g.points}</div>
                      </div>
                      <div class="golem-body">
                        <div class="golem-name">${escapeHtml(g.name)}</div>
                      </div>
                    </div>`,
                    )
                    .join('')}
                </div>`
              : `<div style="text-align:center;color:var(--text-muted);padding:16px 0">Belum ada Golem yang diklaim.</div>`
          }
          <div class="modal-actions">
            <button class="btn-gold" data-action="close-modal">Tutup</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderEndGameModal(): string {
    const s = this.state;
    if (!s || !s.scores) return '';
    const winner = s.scores[0];
    const isTie = s.scores.length > 1 && s.scores[0].total === s.scores[1].total;

    return `
      <div class="modal-backdrop">
        <div class="modal-card" style="max-width:560px">
          <div style="text-align:center;margin-bottom:8px">
            <div style="font-size:38px">🏆</div>
            <h2 style="font-size:24px">${escapeHtml(winner.name)} Menang!</h2>
            <p class="modal-sub" style="margin-bottom:0">
              ${isTie ? 'Skor seri — pemenang ditentukan dari giliran yang lebih belakang.' : `Total ${winner.total} poin dengan ${winner.golemCount} Golem!`}
            </p>
          </div>
          <div class="podium-list">
            ${s.scores
              .map(
                (sc) => `
              <div class="podium-row rank-${sc.rank}">
                <div class="podium-rank">${sc.rank === 1 ? '🥇' : sc.rank === 2 ? '🥈' : sc.rank === 3 ? '🥉' : `#${sc.rank}`}</div>
                <div class="podium-info">
                  <div class="podium-name">${escapeHtml(sc.name)} ${sc.isBot ? '🤖' : ''}</div>
                  <div class="podium-break">
                    Golem: ${sc.golemPoints} · Tembaga: ${sc.copperPoints} · Perak: ${sc.silverPoints} · Kristal: ${sc.crystalPoints}
                  </div>
                </div>
                <div class="podium-total">${sc.total}★</div>
              </div>`,
              )
              .join('')}
          </div>
          <div class="modal-actions">
            <button class="btn-secondary" data-action="leave-game">Kembali ke Lobi</button>
            ${
              this.canControlGame()
                ? `<button class="btn-gold" data-action="restart-game">🔄 Main Lagi</button>`
                : `<span style="font-size:12px;color:var(--text-muted);align-self:center">Menunggu host memulai ulang...</span>`
            }
          </div>
        </div>
      </div>
    `;
  }

  private renderRulesModal(): string {
    return `
      <div class="modal-backdrop" data-action="close-modal-backdrop">
        <div class="modal-card" style="max-width:580px">
          <h2>📖 Panduan Century: Golem First Edition</h2>
          <p class="modal-sub">Setiap pemain bergantian memilih tepat <b>1 dari 4 aksi</b> di setiap giliran.</p>
          <div class="rules-list">
            <div class="rule-box">
              <b>Kristal (dari rendah ke tinggi):</b><br/>
              ${crystalSvg('yellow', 16)} Kuning (0★ akhir) → ${crystalSvg('green', 16)} Hijau (1★) → ${crystalSvg('blue', 16)} Biru (1★) → ${crystalSvg('pink', 16)} Pink (1★).<br/>
              Batas maksimal karavan: <b>10 kristal</b>. Kelebihan wajib dibuang di akhir giliran.
            </div>
            <div class="rule-box"><b>1. Mainkan Kartu (Play):</b> Hasilkan kristal, upgrade kristal (boleh dibagi), atau tukar kristal (bisa diulang selama cukup).</div>
            <div class="rule-box"><b>2. Ambil Kartu Pasar (Acquire):</b> Kartu paling kiri gratis. Untuk melewati kartu, taruh 1 kristal di setiap kartu yang dilewati. Semua kristal di atas kartu yang diambil jadi milikmu!</div>
            <div class="rule-box"><b>3. Istirahat (Rest):</b> Tarik kembali semua kartu pedagang yang sudah dimainkan ke tangan.</div>
            <div class="rule-box"><b>4. Klaim Golem (Claim):</b> Bayar kristal yang diminta. Slot 1 dapat bonus <b>Koin Tembaga (+3★)</b>, slot 2 dapat <b>Koin Perak (+1★)</b>.</div>
            <div class="rule-box"><b>Akhir Permainan:</b> Terpicu saat pemain mencapai <b>6 Golem</b> (2–3 pemain) atau <b>5 Golem</b> (4–5 pemain). Selesaikan putaran agar semua adil, lalu hitung skor akhir. Seri dimenangkan pemain yang gilirannya lebih belakang.</div>
          </div>
          <div class="modal-actions">
            <button class="btn-gold" data-action="close-modal">Mengerti!</button>
          </div>
        </div>
      </div>
    `;
  }

  // ==================== EVENT BINDING ====================
  private bindEvents() {
    // Inputs (sync values live without rerendering)
    this.root.querySelectorAll<HTMLInputElement>('[data-local-name]').forEach((el) => {
      el.addEventListener('input', () => {
        const idx = Number(el.dataset.localName);
        this.localSeats[idx].name = el.value;
      });
    });

    this.root.querySelectorAll<HTMLSelectElement>('[data-local-type]').forEach((el) => {
      el.addEventListener('change', () => {
        const idx = Number(el.dataset.localType);
        const val = el.value;
        if (val === 'human') {
          this.localSeats[idx].isBot = false;
        } else {
          this.localSeats[idx].isBot = true;
          this.localSeats[idx].botDifficulty = val.replace('bot-', '') as BotDifficulty;
        }
        this.render();
      });
    });

    const hostNameInput = this.root.querySelector<HTMLInputElement>('#host-name-input');
    hostNameInput?.addEventListener('input', () => {
      this.myName = hostNameInput.value;
    });
    const joinNameInput = this.root.querySelector<HTMLInputElement>('#join-name-input');
    joinNameInput?.addEventListener('input', () => {
      this.myName = joinNameInput.value;
    });
    const joinCodeInput = this.root.querySelector<HTMLInputElement>('#join-code-input');
    joinCodeInput?.addEventListener('input', () => {
      this.joinCodeInput = joinCodeInput.value.toUpperCase();
    });

    // Auth inputs
    const authNameInput = this.root.querySelector<HTMLInputElement>('#auth-name-input');
    authNameInput?.addEventListener('input', () => {
      this.authNameInput = authNameInput.value;
    });
    const authEmailInput = this.root.querySelector<HTMLInputElement>('#auth-email-input');
    authEmailInput?.addEventListener('input', () => {
      this.authEmailInput = authEmailInput.value;
    });
    const authPasswordInput = this.root.querySelector<HTMLInputElement>('#auth-password-input');
    authPasswordInput?.addEventListener('input', () => {
      this.authPasswordInput = authPasswordInput.value;
    });
    const authNewPasswordInput = this.root.querySelector<HTMLInputElement>('#auth-new-password-input');
    authNewPasswordInput?.addEventListener('input', () => {
      this.authNewPasswordInput = authNewPasswordInput.value;
    });

    const authForm = this.root.querySelector<HTMLFormElement>('#auth-form');
    authForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await this.handleAuthSubmit();
    });

    const recoveryForm = this.root.querySelector<HTMLFormElement>('#recovery-form');
    recoveryForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      await this.handleRecoverySubmit();
    });

    // Click actions
    this.root.querySelectorAll<HTMLElement>('[data-action]').forEach((el) => {
      el.addEventListener('click', (e) => {
        const action = el.dataset.action;
        if (!action) return;
        if (action === 'close-modal-backdrop' && e.target !== el) return;
        e.stopPropagation();
        this.handleUiAction(action, el);
      });
    });
  }

  private handleUiAction(action: string, el: HTMLElement) {
    switch (action) {
      case 'back-to-hub': {
        this.onBackToHub?.();
        return;
      }
      case 'tab': {
        this.setLobbyTab(el.dataset.tab as LobbyTab);
        return;
      }
      case 'auth-mode': {
        this.authFormMode = el.dataset.mode as AuthFormMode;
        this.authMessage = '';
        this.render();
        return;
      }
      case 'auth-signout': {
        this.auth.signOut().then(() => {
          this.showToast('Berhasil keluar dari akun.');
        });
        return;
      }
      case 'auth-resend': {
        this.handleResendConfirmation();
        return;
      }
      case 'cycle-speed': {
        this.speedMode = this.speedMode === 'normal' ? 'slow' : this.speedMode === 'slow' ? 'fast' : 'normal';
        this.showToast(`Kecepatan permainan: ${this.getSpeedLabel()} (${(this.getTurnDelayMs() / 1000).toFixed(1)}d)`);
        return;
      }
      case 'dismiss-popup': {
        if (this.popupTimer !== null) {
          window.clearTimeout(this.popupTimer);
          this.popupTimer = null;
        }
        this.actionPopup = null;
        this.render();
        return;
      }
      case 'open-rules':
        this.modal = { type: 'rules' };
        this.render();
        return;
      case 'toggle-mute':
        setMuted(!isMuted());
        if (!isMuted()) sfx.crystal();
        this.render();
        return;
      case 'toggle-log':
        this.logOpen = !this.logOpen;
        this.render();
        return;
      case 'close-modal':
      case 'close-modal-backdrop':
        this.modal = null;
        this.render();
        return;

      // Local lobby
      case 'cycle-local-color': {
        const idx = Number(el.dataset.idx);
        const cur = AVATAR_COLORS.indexOf(this.localSeats[idx].avatarColor);
        this.localSeats[idx].avatarColor = AVATAR_COLORS[(cur + 1) % AVATAR_COLORS.length];
        this.render();
        return;
      }
      case 'add-local-human': {
        if (this.localSeats.length >= 5) return;
        const n = this.localSeats.length + 1;
        this.localSeats.push({
          id: `local-${Date.now()}-${n}`,
          name: `Pemain ${n}`,
          isBot: false,
          botDifficulty: 'normal',
          avatarColor: AVATAR_COLORS[(n - 1) % AVATAR_COLORS.length],
        });
        this.render();
        return;
      }
      case 'add-local-bot': {
        if (this.localSeats.length >= 5) return;
        const botNames = ['Bot Citrine', 'Bot Zamrud', 'Bot Safir', 'Bot Kuarsa', 'Bot Prisma'];
        const n = this.localSeats.length;
        this.localSeats.push({
          id: `bot-${Date.now()}-${n}`,
          name: botNames[n % botNames.length],
          isBot: true,
          botDifficulty: 'normal',
          avatarColor: AVATAR_COLORS[n % AVATAR_COLORS.length],
        });
        this.render();
        return;
      }
      case 'remove-local-seat': {
        if (this.localSeats.length <= 2) return;
        this.localSeats.splice(Number(el.dataset.idx), 1);
        this.render();
        return;
      }
      case 'start-local':
        this.startLocalGame();
        return;

      // Online lobby
      case 'create-room':
        this.createOnlineRoom();
        return;
      case 'join-room':
        this.joinOnlineRoom();
        return;
      case 'copy-invite':
        this.copyInviteLink();
        return;
      case 'leave-room':
        this.mp.destroy();
        this.onlineRoomCode = '';
        this.onlineLobbyPlayers = [];
        this.render();
        return;
      case 'add-online-bot': {
        if (this.mp.role !== 'host' || this.onlineLobbyPlayers.length >= 5) return;
        const diff = (el.dataset.diff as BotDifficulty) || 'normal';
        const used = new Set(this.onlineLobbyPlayers.map((p) => p.avatarColor));
        const color = AVATAR_COLORS.find((c) => !used.has(c)) ?? AVATAR_COLORS[0];
        const botNames = ['Bot Citrine', 'Bot Zamrud', 'Bot Safir', 'Bot Kuarsa', 'Bot Prisma'];
        const name = botNames[this.onlineLobbyPlayers.length % botNames.length];
        this.onlineLobbyPlayers.push({
          id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name,
          isHost: false,
          isBot: true,
          botDifficulty: diff,
          avatarColor: color,
          connected: true,
        });
        this.syncOnlineLobby();
        this.render();
        return;
      }
      case 'kick-online': {
        const pid = el.dataset.id!;
        this.onlineLobbyPlayers = this.onlineLobbyPlayers.filter((p) => p.id !== pid);
        this.mp.kickGuest(pid);
        this.syncOnlineLobby();
        this.render();
        return;
      }
      case 'start-online':
        this.startOnlineGame();
        return;

      // Game HUD
      case 'leave-game':
        this.leaveToLobby();
        return;
      case 'restart-game':
        this.lastShownEventId = 0;
        this.actionPopup = null;
        this.restartGame();
        return;
      case 'emote': {
        const emoji = el.dataset.emoji!;
        const viewer = this.getViewerPlayer();
        this.mp.sendEmote(viewer?.id ?? this.myPlayerId, viewer?.name ?? this.myName, emoji);
        return;
      }
      case 'view-claimed': {
        this.modal = { type: 'claimed', playerId: el.dataset.playerId! };
        this.render();
        return;
      }

      // Gameplay actions
      case 'rest': {
        const viewer = this.getViewerPlayer();
        if (!viewer || !this.isMyTurn()) return;
        this.dispatchAction({ type: 'REST', playerId: viewer.id });
        return;
      }
      case 'play-card': {
        const viewer = this.getViewerPlayer();
        if (!viewer || !this.isMyTurn()) return;
        const card = viewer.hand.find((c) => c.id === el.dataset.cardId);
        if (!card) return;
        if (card.kind === 'produce') {
          this.dispatchAction({ type: 'PLAY_PRODUCE', playerId: viewer.id, cardId: card.id });
        } else if (card.kind === 'upgrade') {
          this.modal = { type: 'upgrade', cardId: card.id, steps: [] };
          this.render();
        } else if (card.kind === 'trade') {
          this.modal = { type: 'trade', cardId: card.id, times: 1 };
          this.render();
        }
        return;
      }
      case 'upgrade-pick': {
        if (this.modal?.type !== 'upgrade') return;
        this.modal.steps.push(el.dataset.crystal as Crystal);
        sfx.crystal();
        this.render();
        return;
      }
      case 'upgrade-undo': {
        if (this.modal?.type !== 'upgrade') return;
        this.modal.steps.pop();
        this.render();
        return;
      }
      case 'upgrade-confirm': {
        const viewer = this.getViewerPlayer();
        if (!viewer || this.modal?.type !== 'upgrade') return;
        this.dispatchAction({
          type: 'PLAY_UPGRADE',
          playerId: viewer.id,
          cardId: this.modal.cardId,
          steps: [...this.modal.steps],
        });
        return;
      }
      case 'trade-times': {
        if (this.modal?.type !== 'trade') return;
        this.modal.times = Number(el.dataset.times);
        this.render();
        return;
      }
      case 'trade-confirm': {
        const viewer = this.getViewerPlayer();
        if (!viewer || this.modal?.type !== 'trade') return;
        this.dispatchAction({
          type: 'PLAY_TRADE',
          playerId: viewer.id,
          cardId: this.modal.cardId,
          times: this.modal.times,
        });
        return;
      }
      case 'acquire-market': {
        const viewer = this.getViewerPlayer();
        if (!viewer || !this.isMyTurn()) return;
        const marketIndex = Number(el.dataset.idx);
        if (marketIndex === 0) {
          this.dispatchAction({
            type: 'ACQUIRE_MERCHANT',
            playerId: viewer.id,
            marketIndex: 0,
            payments: [],
          });
        } else {
          this.modal = { type: 'acquire', marketIndex, payments: [] };
          this.render();
        }
        return;
      }
      case 'acq-pick': {
        if (this.modal?.type !== 'acquire') return;
        this.modal.payments.push(el.dataset.crystal as Crystal);
        sfx.crystal();
        this.render();
        return;
      }
      case 'acq-undo': {
        if (this.modal?.type !== 'acquire') return;
        this.modal.payments.pop();
        this.render();
        return;
      }
      case 'acq-auto': {
        const viewer = this.getViewerPlayer();
        if (!viewer || this.modal?.type !== 'acquire') return;
        const pay = pickCheapestPayments(viewer.caravan, this.modal.marketIndex);
        if (pay) this.modal.payments = pay;
        this.render();
        return;
      }
      case 'acq-confirm': {
        const viewer = this.getViewerPlayer();
        if (!viewer || this.modal?.type !== 'acquire') return;
        this.dispatchAction({
          type: 'ACQUIRE_MERCHANT',
          playerId: viewer.id,
          marketIndex: this.modal.marketIndex,
          payments: [...this.modal.payments],
        });
        return;
      }
      case 'claim-golem': {
        const viewer = this.getViewerPlayer();
        if (!viewer || !this.isMyTurn()) return;
        this.modal = { type: 'claim', golemIndex: Number(el.dataset.idx) };
        this.render();
        return;
      }
      case 'claim-confirm': {
        const viewer = this.getViewerPlayer();
        if (!viewer || this.modal?.type !== 'claim') return;
        this.dispatchAction({
          type: 'CLAIM_GOLEM',
          playerId: viewer.id,
          golemIndex: this.modal.golemIndex,
        });
        return;
      }
      case 'discard-pick': {
        if (this.modal?.type !== 'discard') return;
        this.modal.drops[el.dataset.crystal as Crystal] += 1;
        this.render();
        return;
      }
      case 'discard-reset': {
        if (this.modal?.type !== 'discard') return;
        this.modal.drops = emptyPool();
        this.render();
        return;
      }
      case 'discard-auto': {
        const viewer = this.getViewerPlayer();
        if (!viewer || this.modal?.type !== 'discard') return;
        this.modal.drops = pickExcessDiscard(viewer.caravan);
        this.render();
        return;
      }
      case 'discard-confirm': {
        const viewer = this.getViewerPlayer();
        if (!viewer || this.modal?.type !== 'discard') return;
        this.dispatchAction({
          type: 'DISCARD_EXCESS',
          playerId: viewer.id,
          crystals: { ...this.modal.drops },
        });
        return;
      }
    }
  }

  private async handleAuthSubmit() {
    if (this.authSubmitting) return;
    this.authSubmitting = true;
    this.authMessage = '';
    this.render();

    try {
      if (this.authFormMode === 'login') {
        const res = await this.auth.signIn(this.authEmailInput, this.authPasswordInput);
        if (!res.ok) {
          this.authMessage = res.error;
          this.authMessageIsError = true;
        } else {
          this.authPasswordInput = '';
          this.showToast(`Selamat datang, ${getDisplayNameFromUser(res.user)}!`);
        }
      } else if (this.authFormMode === 'signup') {
        const res = await this.auth.signUp(
          this.authEmailInput,
          this.authPasswordInput,
          this.authNameInput,
        );
        if (!res.ok) {
          this.authMessage = res.error;
          this.authMessageIsError = true;
        } else if (res.needsConfirmation) {
          this.authMessage =
            'Akun berhasil dibuat! Cek email kamu (termasuk folder Spam) untuk konfirmasi, lalu masuk.';
          this.authMessageIsError = false;
          this.authFormMode = 'login';
          this.authPasswordInput = '';
        } else {
          this.authPasswordInput = '';
          this.showToast('Akun terdaftar & langsung masuk!');
        }
      } else {
        const res = await this.auth.resetPassword(this.authEmailInput);
        if (!res.ok) {
          this.authMessage = res.error;
          this.authMessageIsError = true;
        } else {
          this.authMessage =
            'Jika email terdaftar, link reset password sudah dikirim. Cek kotak masuk & folder Spam.';
          this.authMessageIsError = false;
        }
      }
    } finally {
      this.authSubmitting = false;
      this.render();
    }
  }

  private async handleResendConfirmation() {
    if (!this.authEmailInput.trim()) {
      this.authMessage = 'Isi email kamu terlebih dahulu.';
      this.authMessageIsError = true;
      this.render();
      return;
    }
    const res = await this.auth.resendConfirmation(this.authEmailInput);
    if (!res.ok) {
      this.authMessage = res.error;
      this.authMessageIsError = true;
    } else {
      this.authMessage = 'Email konfirmasi baru telah dikirim!';
      this.authMessageIsError = false;
    }
    this.render();
  }

  private async handleRecoverySubmit() {
    if (this.authSubmitting) return;
    this.authSubmitting = true;
    this.authMessage = '';
    this.render();

    try {
      const res = await this.auth.updatePassword(this.authNewPasswordInput);
      if (!res.ok) {
        this.authMessage = res.error;
        this.authMessageIsError = true;
      } else {
        this.authNewPasswordInput = '';
        this.showToast('Password berhasil diperbarui!');
        this.setLobbyTab('host');
      }
    } finally {
      this.authSubmitting = false;
      this.render();
    }
  }
}
