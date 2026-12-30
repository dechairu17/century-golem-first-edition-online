import type { User } from '@supabase/supabase-js';
import type { AuthService } from '../../../auth/auth';
import { HEX_RADIUS, hexPolygonPoints, pipsForToken, totalResources } from '../game/board';
import { computeBotAction } from '../game/bot';
import {
  applyAction,
  canAfford,
  canPlaceCity,
  canPlaceRoad,
  canPlaceSettlement,
  computeLongestRoad,
  createInitialState,
  getPlayerTradeRate,
  getPublicVP,
  getTotalVP,
} from '../game/engine';
import { catanSfx, isCatanMuted, setCatanMuted } from '../game/sound';
import {
  BUILDING_COSTS,
  DEV_META,
  PLAYER_COLORS,
  RESOURCES,
  RESOURCE_META,
  type BotDifficulty,
  type CatanAction,
  type CatanLobbyPlayer,
  type CatanState,
  type Harbor,
  type HexTile,
  type PlayerDevCard,
  type PlayerState,
  type ResourceType,
} from '../game/types';
import { CatanMultiplayer, isSupabaseConfigured, normalizeRoomCode } from '../net/multiplayer';

type BuildMode = 'none' | 'road' | 'settlement' | 'city';
type LobbyTab = 'local' | 'host' | 'join';
type SideTab = 'trade' | 'log';

const BOT_NAMES = ['Raja Karang', 'Kapten Ombak', 'Putri Pasir', 'Nakhoda Senja'];

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function emptyResMap(): Record<ResourceType, number> {
  return { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
}

function formatCost(cost: Partial<Record<ResourceType, number>>): string {
  return RESOURCES.filter((r) => (cost[r] ?? 0) > 0)
    .map((r) => `${cost[r]}${RESOURCE_META[r].emoji}`)
    .join(' ');
}

function phaseLabel(state: CatanState): string {
  switch (state.phase) {
    case 'setup1':
      return state.setupNeedRoadFrom !== null ? 'Setup #1 · Bangun Jalan' : 'Setup #1 · Pilih Pemukiman';
    case 'setup2':
      return state.setupNeedRoadFrom !== null ? 'Setup #2 · Bangun Jalan' : 'Setup #2 · Pilih Pemukiman';
    case 'roll':
      return 'Lempar Dadu';
    case 'discard':
      return 'Buang Kartu (>7)';
    case 'robber':
      return 'Pindahkan Perampok';
    case 'steal':
      return 'Curi 1 Kartu';
    case 'road_building':
      return `Buka Jalan (${state.roadBuildingLeft} sisa)`;
    case 'main':
      return 'Aksi / Barter / Bangun';
    case 'ended':
      return 'Permainan Selesai';
  }
}

export class PulauPerintisApp {
  private root: HTMLElement;
  private auth: AuthService;
  private onBackToHub: () => void;

  private mode: 'lobby' | 'game' = 'lobby';
  private lobbyTab: LobbyTab;
  private playerCount = 4;
  private localSeats: Array<{ name: string; isBot: boolean; difficulty: BotDifficulty }> = [
    { name: 'Kamu', isBot: false, difficulty: 'normal' },
    { name: BOT_NAMES[0], isBot: true, difficulty: 'normal' },
    { name: BOT_NAMES[1], isBot: true, difficulty: 'normal' },
    { name: BOT_NAMES[2], isBot: true, difficulty: 'hard' },
  ];

  // Online state
  private mp: CatanMultiplayer;
  private myPlayerId: string;
  private myName = 'Perintis';
  private joinCode = '';
  private onlineStatus = '';
  private onlineError = '';
  private isConnecting = false;
  private lobbyPlayers: CatanLobbyPlayer[] = [];
  private hostId = '';

  // Active game state
  private state: CatanState | null = null;
  private buildMode: BuildMode = 'none';
  private sideTab: SideTab = 'trade';
  private bankGive: ResourceType = 'wood';
  private bankRecv: ResourceType = 'brick';
  private offerGive: Record<ResourceType, number> = emptyResMap();
  private offerWant: Record<ResourceType, number> = emptyResMap();
  private discardPick: Record<ResourceType, number> = emptyResMap();
  private pendingDevCard: PlayerDevCard | null = null;
  private devRes1: ResourceType = 'wheat';
  private devRes2: ResourceType = 'ore';

  private toastMsg = '';
  private toastTimer: number | null = null;
  private botTimer: number | null = null;
  private lastBannerSeq = 0;

  constructor(
    root: HTMLElement,
    options: { auth: AuthService; initialTab?: LobbyTab; onBackToHub: () => void },
  ) {
    this.root = root;
    this.auth = options.auth;
    this.lobbyTab = options.initialTab ?? 'local';
    this.onBackToHub = options.onBackToHub;
    this.myPlayerId = `p-${Math.random().toString(36).slice(2, 9)}`;

    const user = this.auth.user;
    if (user) {
      const display =
        (user.user_metadata?.full_name as string | undefined) ||
        (user.user_metadata?.name as string | undefined) ||
        user.email?.split('@')[0] ||
        'Perintis';
      this.myName = display.slice(0, 18);
      this.localSeats[0].name = this.myName;
    }

    this.mp = new CatanMultiplayer({
      onStatus: (status, message) => {
        this.isConnecting = status === 'connecting';
        this.onlineStatus = message ?? '';
        if (status === 'error') this.onlineError = message ?? 'Koneksi bermasalah.';
        else this.onlineError = '';
        this.render();
      },
      onLobbySync: (_code, players, hostId, started) => {
        this.lobbyPlayers = players;
        this.hostId = hostId;
        if (!started && this.mode === 'game') this.mode = 'lobby';
        this.render();
      },
      onGameStart: (state) => {
        this.state = state;
        this.mode = 'game';
        this.buildMode = 'none';
        this.pendingDevCard = null;
        this.lastBannerSeq = 0;
        catanSfx.dice();
        this.render();
      },
      onStateSync: (state) => {
        this.applyIncomingState(state);
      },
      onActionRequest: (action, _fromId) => {
        if (this.mp.role !== 'host' || !this.state) return;
        const res = applyAction(this.state, action);
        if (!res.ok) {
          this.mp.send({ type: 'ACTION_REJECTED', reason: res.error }, action.playerId);
          return;
        }
        this.applyIncomingState(res.state, true);
        this.scheduleBotIfNeeded();
      },
      onActionRejected: (reason) => {
        this.showToast(reason);
      },
      onGuestConnected: (playerId, name, color) => {
        if (this.mp.role !== 'host') return;
        if (this.mode === 'game') {
          this.mp.send({ type: 'KICKED', reason: 'Permainan sudah dimulai.' }, playerId);
          return;
        }
        const existing = this.lobbyPlayers.find((p) => p.id === playerId);
        if (existing) {
          existing.connected = true;
          existing.name = name;
        } else if (this.lobbyPlayers.length < 4) {
          const used = new Set(this.lobbyPlayers.map((p) => p.color));
          const freeColor = !used.has(color) ? color : PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0];
          this.lobbyPlayers.push({
            id: playerId,
            name,
            color: freeColor,
            isHost: false,
            isBot: false,
            botDifficulty: 'normal',
            connected: true,
          });
        } else {
          this.mp.send({ type: 'KICKED', reason: 'Room sudah penuh (maks 4 pemain).' }, playerId);
          return;
        }
        this.broadcastLobby();
        this.render();
      },
      onGuestDisconnected: (playerId) => {
        if (this.mp.role !== 'host') return;
        if (this.mode === 'lobby') {
          this.lobbyPlayers = this.lobbyPlayers.filter((p) => p.id !== playerId);
          this.broadcastLobby();
        } else if (this.state) {
          const p = this.state.players.find((x) => x.id === playerId);
          if (p) p.connected = false;
          this.broadcastState();
        }
        this.render();
      },
      onKicked: (reason) => {
        this.mode = 'lobby';
        this.state = null;
        this.onlineError = reason;
        this.lobbyPlayers = [];
        this.render();
      },
    });
  }

  public mount() {
    this.render();
  }

  public handleAuthUpdate(user: User | null) {
    if (user) {
      const display =
        (user.user_metadata?.full_name as string | undefined) ||
        (user.user_metadata?.name as string | undefined) ||
        user.email?.split('@')[0] ||
        'Perintis';
      if (this.myName === 'Perintis') {
        this.myName = display.slice(0, 18);
        this.localSeats[0].name = this.myName;
      }
      if (this.mode === 'lobby') this.render();
    }
  }

  public unmount() {
    this.clearTimers();
    this.mp.destroy();
  }

  private clearTimers() {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
  }

  private showToast(msg: string) {
    this.toastMsg = msg;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastMsg = '';
      this.render();
    }, 3200);
    this.render();
  }

  private isOnline(): boolean {
    return this.mp.role === 'host' || this.mp.role === 'guest';
  }

  private isLocalSoloVsBots(): boolean {
    if (!this.state || this.isOnline()) return false;
    return this.state.players.filter((p) => !p.isBot).length === 1;
  }

  /** Which player's hand & perspective we show right now. */
  private getViewerId(): string | null {
    const s = this.state;
    if (!s) return null;
    if (this.isOnline()) return this.myPlayerId;
    const humans = s.players.filter((p) => !p.isBot);
    if (humans.length === 1) return humans[0].id;
    // Pass-and-play: prioritize any human pending discard, then pending trade responder, then active player
    const discardHuman = humans.find((h) => (s.pendingDiscards[h.id] ?? 0) > 0);
    if (s.phase === 'discard' && discardHuman) return discardHuman.id;
    if (s.activeTrade) {
      const respHuman = humans.find((h) => h.id !== s.activeTrade!.fromId && s.activeTrade!.responses[h.id] === 'pending');
      if (respHuman) return respHuman.id;
    }
    const active = s.players[s.activeIdx];
    return active.isBot ? (humans[0]?.id ?? active.id) : active.id;
  }

  private broadcastLobby() {
    if (this.mp.role !== 'host') return;
    this.mp.send({
      type: 'LOBBY_SYNC',
      roomCode: this.mp.roomCode,
      players: this.lobbyPlayers,
      hostId: this.hostId,
      started: this.mode === 'game',
    });
  }

  private broadcastState() {
    if (this.mp.role !== 'host' || !this.state) return;
    this.mp.send({ type: 'STATE_SYNC', state: this.state });
  }

  private applyIncomingState(next: CatanState, broadcast = false) {
    const prevSeq = this.state?.actionSeq ?? 0;
    const prevPhase = this.state?.phase;
    this.state = next;

    // Reset transient UI pickers when phase changes
    if (prevPhase !== next.phase) {
      if (next.phase !== 'main') this.buildMode = 'none';
      if (next.phase === 'discard') this.discardPick = emptyResMap();
    }

    if (next.actionSeq > prevSeq) {
      const txt = next.lastAction?.text ?? '';
      if (next.phase === 'ended') catanSfx.win();
      else if (txt.includes('Dadu')) catanSfx.dice();
      else if (txt.includes('barter') || txt.includes('Barter')) catanSfx.trade();
      else if (txt.includes('Perampok') || txt.includes('mencuri') || txt.includes('membuang')) catanSfx.robber();
      else catanSfx.build();
    }

    if (broadcast && this.mp.role === 'host') {
      this.broadcastState();
    }
    this.render();
  }

  private dispatch(action: CatanAction) {
    if (!this.state) return;
    if (this.mp.role === 'guest') {
      this.mp.send({ type: 'ACTION_REQUEST', action });
      return;
    }
    const res = applyAction(this.state, action);
    if (!res.ok) {
      this.showToast(res.error);
      return;
    }
    if (action.type === 'PLACE_ROAD' || action.type === 'PLACE_SETTLEMENT' || action.type === 'PLACE_CITY') {
      this.buildMode = 'none';
    }
    if (action.type === 'OFFER_TRADE') {
      this.offerGive = emptyResMap();
      this.offerWant = emptyResMap();
    }
    this.applyIncomingState(res.state, true);
    this.scheduleBotIfNeeded();
  }

  private scheduleBotIfNeeded() {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    const s = this.state;
    if (!s || s.phase === 'ended') return;
    if (this.mp.role === 'guest') return; // Only host/local drives Bot AI!

    let botId: string | null = null;
    // 1. Bot pending discard
    if (s.phase === 'discard') {
      const dBot = s.players.find((p) => p.isBot && (s.pendingDiscards[p.id] ?? 0) > 0);
      if (dBot) botId = dBot.id;
    }
    // 2. Bot pending trade response
    if (!botId && s.activeTrade) {
      const tBot = s.players.find(
        (p) => p.isBot && p.id !== s.activeTrade!.fromId && s.activeTrade!.responses[p.id] === 'pending',
      );
      if (tBot) botId = tBot.id;
    }
    // 3. Active turn bot
    if (!botId && s.players[s.activeIdx].isBot) {
      botId = s.players[s.activeIdx].id;
    }
    if (!botId) return;

    const chosenBotId = botId;
    const delay = s.phase === 'discard' || s.activeTrade ? 680 : 880;
    this.botTimer = window.setTimeout(() => {
      this.botTimer = null;
      if (!this.state || this.state.phase === 'ended') return;
      const botAction = computeBotAction(this.state, chosenBotId);
      if (!botAction) return;
      this.dispatch(botAction);
    }, delay);
  }

  private startLocalGame() {
    const seats = this.localSeats.slice(0, this.playerCount).map((s, i) => ({
      id: `local-${i}`,
      name: s.name.trim() || (s.isBot ? BOT_NAMES[i % BOT_NAMES.length] : `Pemain ${i + 1}`),
      color: PLAYER_COLORS[i],
      isBot: s.isBot,
      botDifficulty: s.difficulty,
    }));
    if (seats.length < 3) return;
    this.state = createInitialState(seats);
    this.mode = 'game';
    this.buildMode = 'none';
    this.pendingDevCard = null;
    this.offerGive = emptyResMap();
    this.offerWant = emptyResMap();
    this.discardPick = emptyResMap();
    this.lastBannerSeq = 0;
    catanSfx.dice();
    this.render();
    this.scheduleBotIfNeeded();
  }

  private async handleHostRoom() {
    if (!isSupabaseConfigured()) {
      this.onlineError = 'Supabase belum dikonfigurasi di environment ini.';
      this.render();
      return;
    }
    this.onlineError = '';
    const cleanName = this.myName.trim() || 'Host';
    try {
      await this.mp.hostRoom(this.myPlayerId, cleanName, PLAYER_COLORS[0]);
      this.hostId = this.myPlayerId;
      this.lobbyPlayers = [
        {
          id: this.myPlayerId,
          name: cleanName,
          color: PLAYER_COLORS[0],
          isHost: true,
          isBot: false,
          botDifficulty: 'normal',
          connected: true,
        },
        {
          id: `bot-${Date.now()}-1`,
          name: BOT_NAMES[0],
          color: PLAYER_COLORS[1],
          isHost: false,
          isBot: true,
          botDifficulty: 'normal',
          connected: true,
        },
        {
          id: `bot-${Date.now()}-2`,
          name: BOT_NAMES[1],
          color: PLAYER_COLORS[2],
          isHost: false,
          isBot: true,
          botDifficulty: 'normal',
          connected: true,
        },
      ];
      this.broadcastLobby();
      this.render();
    } catch (err) {
      this.onlineError = err instanceof Error ? err.message : 'Gagal membuat room.';
      this.isConnecting = false;
      this.render();
    }
  }

  private async handleJoinRoom() {
    if (!isSupabaseConfigured()) {
      this.onlineError = 'Supabase belum dikonfigurasi di environment ini.';
      this.render();
      return;
    }
    const cleanCode = normalizeRoomCode(this.joinCode);
    if (cleanCode.length < 4) {
      this.onlineError = 'Masukkan kode room (min 4 karakter).';
      this.render();
      return;
    }
    this.onlineError = '';
    try {
      const color = PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)];
      await this.mp.joinRoom(cleanCode, this.myPlayerId, this.myName.trim() || 'Tamu', color);
      this.render();
    } catch (err) {
      this.onlineError = err instanceof Error ? err.message : 'Gagal gabung room.';
      this.isConnecting = false;
      this.render();
    }
  }

  private startOnlineGame() {
    if (this.mp.role !== 'host' || this.lobbyPlayers.length < 3) return;
    const state = createInitialState(
      this.lobbyPlayers.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        isBot: p.isBot,
        botDifficulty: p.botDifficulty,
      })),
    );
    this.state = state;
    this.mode = 'game';
    this.buildMode = 'none';
    this.pendingDevCard = null;
    this.lastBannerSeq = 0;
    this.mp.send({ type: 'GAME_START', state });
    catanSfx.dice();
    this.render();
    this.scheduleBotIfNeeded();
  }

  private addOnlineBot() {
    if (this.mp.role !== 'host' || this.lobbyPlayers.length >= 4) return;
    const used = new Set(this.lobbyPlayers.map((p) => p.color));
    const color = PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[0];
    const botIdx = this.lobbyPlayers.filter((p) => p.isBot).length;
    this.lobbyPlayers.push({
      id: `bot-${Date.now()}-${botIdx}`,
      name: BOT_NAMES[botIdx % BOT_NAMES.length],
      color,
      isHost: false,
      isBot: true,
      botDifficulty: 'normal',
      connected: true,
    });
    this.broadcastLobby();
    this.render();
  }

  private exitToLobby() {
    this.clearTimers();
    this.state = null;
    this.mode = 'lobby';
    this.buildMode = 'none';
    this.pendingDevCard = null;
    if (this.mp.role === 'host') this.broadcastLobby();
    else if (this.mp.role === 'guest') {
      this.mp.destroy();
      this.lobbyPlayers = [];
    }
    this.render();
  }

  // ===== Rendering =====
  private render() {
    if (this.mode === 'lobby' || !this.state) {
      this.root.innerHTML = `<div class="pp-root">${this.renderLobby()}${this.toastMsg ? `<div class="pp-toast-err">${esc(this.toastMsg)}</div>` : ''}</div>`;
      this.bindLobbyEvents();
      return;
    }

    this.root.innerHTML = `<div class="pp-root">${this.renderGame(this.state)}${this.renderModals(this.state)}${this.toastMsg ? `<div class="pp-toast-err">${esc(this.toastMsg)}</div>` : ''}</div>`;
    this.bindGameEvents();
  }

  private renderLobby(): string {
    const canHost = isSupabaseConfigured();
    const isHostConnected = this.mp.role === 'host' && this.mp.roomCode !== '';
    const isGuestConnected = this.mp.role === 'guest' && this.mp.roomCode !== '';

    return `
      <div class="pp-lobby-shell">
        <div class="pp-lobby-topbar">
          <button class="pp-btn pp-btn-ghost" data-act="back-hub">← Kembali ke Hub</button>
          <span class="pp-pill">🏝️ Kepulauan Tropis · 3–4 Pemain</span>
        </div>

        <section class="pp-hero">
          <img src="/art/cover_pulau_perintis.jpg" alt="Pulau Perintis" />
          <div class="pp-hero-scrim">
            <span class="pp-hero-badge">★ Baru · Strategi & Barter Hex</span>
            <h1>Pulau Perintis</h1>
            <p>Bangun Pemukiman, Jalan, dan Kota di kepulauan tropis yang cerah. Barter hasil panen di pelabuhan, klaim Jalan Terpanjang & Tentara Terbesar, dan raih 10 VP pertama!</p>
          </div>
        </section>

        <section class="pp-card">
          <div class="pp-tabs">
            <button class="pp-tab ${this.lobbyTab === 'local' ? 'is-active' : ''}" data-tab="local">🏝️ Lokal (vs Bot / Pass & Play)</button>
            <button class="pp-tab ${this.lobbyTab === 'host' ? 'is-active' : ''}" data-tab="host">🌐 Buat Room Online</button>
            <button class="pp-tab ${this.lobbyTab === 'join' ? 'is-active' : ''}" data-tab="join">🔑 Gabung Room</button>
          </div>

          ${
            this.lobbyTab === 'local'
              ? this.renderLocalTab()
              : this.lobbyTab === 'host'
                ? this.renderHostTab(canHost, isHostConnected)
                : this.renderJoinTab(canHost, isGuestConnected)
          }

          ${this.onlineStatus && !this.onlineError && this.lobbyTab !== 'local' ? `<div class="pp-notice is-ok">${esc(this.onlineStatus)}</div>` : ''}
          ${this.onlineError ? `<div class="pp-notice is-error">${esc(this.onlineError)}</div>` : ''}

          <div class="pp-rules-strip">
            <div class="pp-rule-pill"><strong>🎯 Tujuan 10 VP</strong>Pemukiman (1), Kota (2), Jalan Terpanjang ≥5 (+2), Tentara Terbesar ≥3 (+2), Monumen Rahasia (+1).</div>
            <div class="pp-rule-pill"><strong>🏝️ Peta Modular</strong>19 petak hex tropis acak (tanpa 6 & 8 bersebelahan) + 9 pelabuhan 3:1 & 2:1.</div>
            <div class="pp-rule-pill"><strong>☠️ Dadu 7 & Perampok</strong>Pemegang &gt;7 kartu buang separuh. Pindahkan Perampok untuk blokir produksi & curi 1 kartu!</div>
            <div class="pp-rule-pill"><strong>🤝 Barter & Kartu Dev</strong>Barter bank/pelabuhan atau tawar pemain lain (Bot AI menilai secara adil!).</div>
          </div>
        </section>
      </div>
    `;
  }

  private renderLocalTab(): string {
    const seats = this.localSeats.slice(0, this.playerCount);
    return `
      <div class="pp-row" style="justify-content: space-between; margin-bottom: 8px;">
        <div class="pp-row">
          <strong style="font-size:13.5px; color:#0c4a6e;">Jumlah Pemain:</strong>
          <button class="pp-btn pp-btn-sm ${this.playerCount === 3 ? 'pp-btn-amber' : ''}" data-pcount="3">3 Pemain</button>
          <button class="pp-btn pp-btn-sm ${this.playerCount === 4 ? 'pp-btn-amber' : ''}" data-pcount="4">4 Pemain</button>
        </div>
        <button class="pp-btn pp-btn-primary" data-act="start-local">Mulai Petualangan ⛵</button>
      </div>

      <div class="pp-seat-grid">
        ${seats
          .map(
            (seat, i) => `
            <div class="pp-seat-card">
              <div class="pp-seat-head">
                <div class="pp-row" style="gap:6px;">
                  <span class="pp-dot" style="background:${PLAYER_COLORS[i]}"></span>
                  <strong style="font-size:12.5px;">Kursi ${i + 1}</strong>
                </div>
                <button class="pp-btn pp-btn-sm" data-toggle-bot="${i}">
                  ${seat.isBot ? '🤖 Bot' : '👤 Manusia'}
                </button>
              </div>
              <input class="pp-input" data-seat-name="${i}" maxlength="18" value="${esc(seat.name)}" placeholder="Nama pemain" />
              ${
                seat.isBot
                  ? `<select class="pp-select" data-seat-diff="${i}">
                      <option value="easy" ${seat.difficulty === 'easy' ? 'selected' : ''}>Bot Mudah</option>
                      <option value="normal" ${seat.difficulty === 'normal' ? 'selected' : ''}>Bot Normal</option>
                      <option value="hard" ${seat.difficulty === 'hard' ? 'selected' : ''}>Bot Sulit</option>
                    </select>`
                  : `<div style="font-size:11.5px; color:#64748b; font-weight:700;">Main langsung di perangkat ini</div>`
              }
            </div>`,
          )
          .join('')}
      </div>
    `;
  }

  private renderHostTab(canHost: boolean, connected: boolean): string {
    if (!canHost) {
      return `<div class="pp-notice is-error">Supabase Realtime belum dikonfigurasi pada build ini. Gunakan tab Lokal untuk bermain sekarang.</div>`;
    }
    if (!connected) {
      return `
        <div class="pp-row" style="max-width:480px;">
          <input class="pp-input" style="flex:1; min-width:180px;" data-field="my-name" maxlength="18" value="${esc(this.myName)}" placeholder="Namamu..." />
          <button class="pp-btn pp-btn-primary" data-act="host-room" ${this.isConnecting ? 'disabled' : ''}>
            ${this.isConnecting ? 'Membuat...' : 'Buat Room Realtime 🌐'}
          </button>
        </div>
      `;
    }
    return `
      <div class="pp-room-box">
        <div>
          <div style="font-size:11.5px; font-weight:800; color:#0e7490;">KODE ROOM ONLINE</div>
          <div class="pp-room-code">${esc(this.mp.roomCode)}</div>
        </div>
        <div class="pp-row">
          <button class="pp-btn pp-btn-sky pp-btn-sm" data-act="copy-code">📋 Salin Kode</button>
          <button class="pp-btn pp-btn-sm" data-act="add-bot" ${this.lobbyPlayers.length >= 4 ? 'disabled' : ''}>+ Tambah Bot</button>
          <button class="pp-btn pp-btn-primary" data-act="start-online" ${this.lobbyPlayers.length < 3 ? 'disabled' : ''}>Mulai Game (${this.lobbyPlayers.length}/4)</button>
        </div>
      </div>
      <div class="pp-seat-grid">
        ${this.lobbyPlayers
          .map(
            (p) => `
            <div class="pp-seat-card">
              <div class="pp-seat-head">
                <div class="pp-row" style="gap:6px;">
                  <span class="pp-dot" style="background:${p.color}"></span>
                  <strong>${esc(p.name)}</strong>
                </div>
                ${
                  p.isHost
                    ? `<span class="pp-pill" style="padding:2px 8px;">Host</span>`
                    : `<button class="pp-btn pp-btn-sm" data-kick="${esc(p.id)}">✕</button>`
                }
              </div>
              <div style="font-size:11.5px; color:#64748b; font-weight:700;">
                ${p.isBot ? `🤖 Bot (${p.botDifficulty})` : p.connected ? '🟢 Online' : '⚪ Terputus'}
              </div>
            </div>`,
          )
          .join('')}
      </div>
      <button class="pp-btn pp-btn-sm" data-act="leave-room">Tutup Room</button>
    `;
  }

  private renderJoinTab(canHost: boolean, connected: boolean): string {
    if (!canHost) {
      return `<div class="pp-notice is-error">Supabase Realtime belum dikonfigurasi pada build ini. Gunakan tab Lokal untuk bermain sekarang.</div>`;
    }
    if (!connected) {
      return `
        <div class="pp-row" style="max-width:560px;">
          <input class="pp-input" style="flex:1; min-width:150px;" data-field="my-name" maxlength="18" value="${esc(this.myName)}" placeholder="Namamu..." />
          <input class="pp-input" style="width:150px; text-transform:uppercase; letter-spacing:0.12em;" data-field="join-code" maxlength="8" value="${esc(this.joinCode)}" placeholder="KODE" />
          <button class="pp-btn pp-btn-sky" data-act="join-room" ${this.isConnecting ? 'disabled' : ''}>
            ${this.isConnecting ? 'Menghubungkan...' : 'Gabung Room'}
          </button>
        </div>
      `;
    }
    return `
      <div class="pp-room-box">
        <div>
          <div style="font-size:11.5px; font-weight:800; color:#0e7490;">MENUNGGU HOST MEMULAI</div>
          <div class="pp-room-code">${esc(this.mp.roomCode)}</div>
        </div>
        <button class="pp-btn pp-btn-sm" data-act="leave-room">Keluar Room</button>
      </div>
      <div class="pp-seat-grid">
        ${this.lobbyPlayers
          .map(
            (p) => `
            <div class="pp-seat-card">
              <div class="pp-row" style="gap:6px;">
                <span class="pp-dot" style="background:${p.color}"></span>
                <strong>${esc(p.name)}</strong>
              </div>
              <div style="font-size:11.5px; color:#64748b; font-weight:700;">
                ${p.isHost ? '👑 Host' : p.isBot ? '🤖 Bot' : '👤 Pemain'}
              </div>
            </div>`,
          )
          .join('')}
      </div>
    `;
  }

  private renderGame(s: CatanState): string {
    const active = s.players[s.activeIdx];
    const viewerId = this.getViewerId();
    const viewer = s.players.find((p) => p.id === viewerId) ?? active;
    const isMyTurn = active.id === viewer.id;
    const soloMode = this.isLocalSoloVsBots();
    const banner = s.lastAction;
    const animateBanner = banner && banner.id !== this.lastBannerSeq;
    if (banner) this.lastBannerSeq = banner.id;

    let modeToast = '';
    if (isMyTurn) {
      if (s.phase === 'setup1' || s.phase === 'setup2') {
        modeToast =
          s.setupNeedRoadFrom !== null
            ? '🛣️ Klik ruas jalan menyala di sebelah pemukiman barumu!'
            : '🏡 Klik titik sudut menyala untuk mendirikan Pemukiman!';
      } else if (s.phase === 'robber') {
        modeToast = '🏴‍☠️ Klik salah satu petak hex untuk memindahkan Perampok!';
      } else if (s.phase === 'road_building') {
        modeToast = `🛤️ Klik ruas jalan menyala (${s.roadBuildingLeft} Jalan gratis tersisa)!`;
      } else if (this.buildMode === 'road') {
        modeToast = '🛣️ Pilih ruas jalan menyala di papan';
      } else if (this.buildMode === 'settlement') {
        modeToast = '🏡 Pilih titik sudut menyala di papan';
      } else if (this.buildMode === 'city') {
        modeToast = '🏰 Pilih pemukiman milikmu untuk di-upgrade jadi Kota';
      }
    }

    return `
      <div class="pp-game-shell">
        <header class="pp-topbar">
          <div class="pp-title-group">
            <button class="pp-btn pp-btn-sm" data-act="back-lobby">← Lobby</button>
            <span class="pp-game-title">🏝️ Pulau Perintis</span>
            <span class="pp-pill">Giliran #${s.turnNumber}</span>
            <span class="pp-pill pp-pill-phase">${esc(phaseLabel(s))}</span>
            ${this.isOnline() ? `<span class="pp-pill" style="cursor:pointer;" data-act="copy-code">Room: ${esc(this.mp.roomCode)} 📋</span>` : ''}
          </div>
          <div class="pp-row">
            ${
              s.dice
                ? `<div class="pp-dice-badge">
                    <span class="pp-die">${s.dice[0]}</span>
                    <span class="pp-die">${s.dice[1]}</span>
                    <span>= ${s.dice[0] + s.dice[1]}</span>
                  </div>`
                : ''
            }
            <span class="pp-pill" title="Sisa Kartu Perkembangan">🃏 ${s.devDeck.length}</span>
            <button class="pp-btn pp-btn-sm" data-act="toggle-mute">${isCatanMuted() ? '🔇 Bisu' : '🔊 Suara'}</button>
            <button class="pp-btn pp-btn-sm" data-act="back-hub">Hub</button>
          </div>
        </header>

        <div class="pp-layout">
          <main class="pp-main-col">
            <div class="pp-banner" style="${animateBanner ? '' : 'animation:none;'}">
              <span class="pp-banner-icon">${banner?.icon ?? '🏝️'}</span>
              <span class="pp-banner-actor" style="background:${banner?.color ?? '#0284c7'}">${esc(banner?.actor ?? 'Pulau')}</span>
              <span class="pp-banner-text">${esc(banner?.text ?? '')}</span>
            </div>

            <div class="pp-board-card">
              ${
                modeToast
                  ? `<div class="pp-mode-toast">
                      <span>${modeToast}</span>
                      ${this.buildMode !== 'none' ? `<button class="pp-btn pp-btn-sm" data-act="cancel-build">Batal</button>` : ''}
                    </div>`
                  : ''
              }
              ${this.renderBoardSvg(s, viewer, isMyTurn)}
            </div>

            ${this.renderDock(s, viewer, isMyTurn, soloMode)}
          </main>

          <aside class="pp-side-col">
            <section class="pp-card" style="padding:12px;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                <strong style="color:#0c4a6e; font-size:13.5px;">👥 Pemain & Skor (Target 10 VP)</strong>
                ${
                  s.longestRoadHolder
                    ? `<span class="pp-award-tag">🛣️ ${s.longestRoadLen}</span>`
                    : ''
                }
              </div>
              <div class="pp-players">
                ${s.players
                  .map((p, idx) => {
                    const isAct = idx === s.activeIdx;
                    const showSecret = p.id === viewer.id || s.phase === 'ended';
                    const vp = showSecret ? getTotalVP(s, p.id) : getPublicVP(s, p.id);
                    const roadLen = computeLongestRoad(s, p.id);
                    return `
                      <div class="pp-player-row ${isAct ? 'is-active' : ''}">
                        <div class="pp-player-top">
                          <div class="pp-player-name">
                            <span class="pp-dot" style="background:${p.color}"></span>
                            <span>${esc(p.name)}</span>
                            ${p.isBot ? `<span style="font-size:10.5px; color:#64748b;">🤖</span>` : ''}
                            ${isAct ? `<span style="font-size:10.5px; color:#d97706;">◀ Giliran</span>` : ''}
                          </div>
                          <span class="pp-vp-badge">${vp}${showSecret && vp !== getPublicVP(s, p.id) ? '*' : ''} VP</span>
                        </div>
                        <div class="pp-player-stats">
                          <span>🎴 ${totalResources(p.resources)}</span>
                          <span>🃏 ${p.devCards.length}</span>
                          <span>⚔️ ${p.knightsPlayed}</span>
                          <span>🛣️ ${roadLen}</span>
                          <span>🏡 ${p.settlementsPlaced}/5</span>
                          <span>🏰 ${p.citiesPlaced}/4</span>
                          ${s.longestRoadHolder === p.id ? `<span class="pp-award-tag">Jalan Terpanjang +2</span>` : ''}
                          ${s.largestArmyHolder === p.id ? `<span class="pp-award-tag">Tentara Terbesar +2</span>` : ''}
                        </div>
                      </div>`;
                  })
                  .join('')}
              </div>
            </section>

            <section class="pp-card" style="padding:12px;">
              <div class="pp-tabs" style="margin-bottom:10px;">
                <button class="pp-tab ${this.sideTab === 'trade' ? 'is-active' : ''}" data-stab="trade">🤝 Barter</button>
                <button class="pp-tab ${this.sideTab === 'log' ? 'is-active' : ''}" data-stab="log">📜 Log (${s.log.length})</button>
              </div>
              ${this.sideTab === 'trade' ? this.renderTradePanel(s, viewer, isMyTurn) : this.renderLog(s)}
            </section>
          </aside>
        </div>
      </div>
    `;
  }

  private renderDock(s: CatanState, viewer: PlayerState, isMyTurn: boolean, soloMode: boolean): string {
    const ownerLabel = soloMode || this.isOnline() ? `Kartu Kamu (${esc(viewer.name)})` : `Giliran ${esc(viewer.name)}`;
    const canRoll = isMyTurn && s.phase === 'roll';
    const canEnd = isMyTurn && s.phase === 'main' && !s.activeTrade;
    const canBuyRoad =
      isMyTurn && s.phase === 'main' && canAfford(viewer, BUILDING_COSTS.road) && s.edges.some((e) => canPlaceRoad(s, viewer.id, e.id));
    const canBuySettle =
      isMyTurn && s.phase === 'main' && canAfford(viewer, BUILDING_COSTS.settlement) && s.vertices.some((v) => canPlaceSettlement(s, viewer.id, v.id));
    const canBuyCity =
      isMyTurn && s.phase === 'main' && canAfford(viewer, BUILDING_COSTS.city) && s.vertices.some((v) => canPlaceCity(s, viewer.id, v.id));
    const canBuyDev = isMyTurn && s.phase === 'main' && s.devDeck.length > 0 && canAfford(viewer, BUILDING_COSTS.dev);

    return `
      <section class="pp-dock">
        <div class="pp-dock-head">
          <div class="pp-row">
            <span class="pp-dot" style="background:${viewer.color}"></span>
            <strong style="font-size:13.5px; color:#0c4a6e;">${ownerLabel}</strong>
            <span class="pp-pill" style="font-size:11px;">Total: ${totalResources(viewer.resources)} kartu</span>
          </div>
          <div class="pp-row">
            <button class="pp-btn pp-btn-amber" data-act="roll" ${canRoll ? '' : 'disabled'}>🎲 Lempar Dadu</button>
            <button class="pp-btn pp-btn-primary" data-act="end-turn" ${canEnd ? '' : 'disabled'}>Akhiri Giliran →</button>
          </div>
        </div>

        <div class="pp-res-row">
          ${RESOURCES.map((r) => {
            const m = RESOURCE_META[r];
            return `
              <div class="pp-res-chip" style="background:${m.bg}; color:${m.color}; border-color:${m.color}40;">
                <span>${m.emoji} <small>${m.short}</small></span>
                <strong>${viewer.resources[r]}</strong>
              </div>`;
          }).join('')}
        </div>

        <div class="pp-build-bar">
          <button class="pp-build-btn ${this.buildMode === 'road' ? 'pp-btn-active-mode' : ''}" data-build="road" ${canBuyRoad ? '' : 'disabled'}>
            <strong>🛣️ Jalan</strong>
            <span>${formatCost(BUILDING_COSTS.road)}</span>
          </button>
          <button class="pp-build-btn ${this.buildMode === 'settlement' ? 'pp-btn-active-mode' : ''}" data-build="settlement" ${canBuySettle ? '' : 'disabled'}>
            <strong>🏡 Pemukiman</strong>
            <span>${formatCost(BUILDING_COSTS.settlement)}</span>
          </button>
          <button class="pp-build-btn ${this.buildMode === 'city' ? 'pp-btn-active-mode' : ''}" data-build="city" ${canBuyCity ? '' : 'disabled'}>
            <strong>🏰 Kota</strong>
            <span>${formatCost(BUILDING_COSTS.city)}</span>
          </button>
          <button class="pp-build-btn" data-act="buy-dev" ${canBuyDev ? '' : 'disabled'}>
            <strong>🃏 Kartu Dev</strong>
            <span>${formatCost(BUILDING_COSTS.dev)}</span>
          </button>
          ${this.buildMode !== 'none' ? `<button class="pp-btn pp-btn-sm" data-act="cancel-build">Batal Pilih</button>` : ''}
        </div>

        ${
          viewer.devCards.length > 0
            ? `<div class="pp-dev-strip">
                <strong style="font-size:11.5px; color:#6d28d9;">Kartu Perkembangan:</strong>
                ${viewer.devCards
                  .map((c) => {
                    const dm = DEV_META[c.type];
                    const canPlay =
                      isMyTurn &&
                      !s.devPlayedThisTurn &&
                      (s.phase === 'main' || s.phase === 'roll') &&
                      c.type !== 'vp' &&
                      c.boughtTurn < s.turnNumber;
                    return `<button class="pp-dev-card ${c.type === 'vp' ? 'is-vp' : ''}" data-play-dev="${esc(c.id)}" ${canPlay ? '' : 'disabled'} title="${esc(dm.desc)}">
                      ${dm.emoji} ${dm.label}${c.type === 'vp' ? ' (+1 VP)' : c.boughtTurn === s.turnNumber ? ' (baru)' : ''}
                    </button>`;
                  })
                  .join('')}
              </div>`
            : ''
        }
      </section>
    `;
  }

  private renderTradePanel(s: CatanState, viewer: PlayerState, isMyTurn: boolean): string {
    const rate = getPlayerTradeRate(s, viewer.id, this.bankGive);
    const canBank = isMyTurn && s.phase === 'main' && this.bankGive !== this.bankRecv && viewer.resources[this.bankGive] >= rate;
    const giveSum = RESOURCES.reduce((sum, r) => sum + this.offerGive[r], 0);
    const wantSum = RESOURCES.reduce((sum, r) => sum + this.offerWant[r], 0);
    const canOffer = isMyTurn && s.phase === 'main' && !s.activeTrade && giveSum > 0 && wantSum > 0 && canAfford(viewer, this.offerGive);

    const activeOfferHtml =
      s.activeTrade && s.activeTrade.fromId === viewer.id
        ? `<div class="pp-trade-section" style="background:#fef9c3; border-color:#eab308;">
            <h4>📣 Tawaran Aktifmu</h4>
            <div style="font-size:12px; font-weight:700; margin-bottom:6px;">
              Beri: ${this.formatResSummary(s.activeTrade.give)} → Minta: ${this.formatResSummary(s.activeTrade.want)}
            </div>
            <div style="display:flex; flex-direction:column; gap:5px;">
              ${s.players
                .filter((p) => p.id !== viewer.id)
                .map((p) => {
                  const st = s.activeTrade!.responses[p.id];
                  return `<div class="pp-row" style="justify-content:space-between; font-size:12px;">
                    <span><span class="pp-dot" style="display:inline-block; width:10px; height:10px; background:${p.color}; vertical-align:middle;"></span> <strong>${esc(p.name)}</strong></span>
                    ${
                      st === 'accepted'
                        ? `<button class="pp-btn pp-btn-primary pp-btn-sm" data-accept-partner="${esc(p.id)}">Tukar! 🤝</button>`
                        : st === 'declined'
                          ? `<span style="color:#dc2626; font-weight:800;">Menolak</span>`
                          : `<span style="color:#64748b; font-weight:700;">Menunggu...</span>`
                    }
                  </div>`;
                })
                .join('')}
            </div>
            <button class="pp-btn pp-btn-sm" style="margin-top:8px;" data-act="cancel-trade">Batalkan Tawaran</button>
          </div>`
        : '';

    return `
      <div class="pp-trade-panel">
        ${activeOfferHtml}

        <div class="pp-trade-section">
          <h4>⚓ Barter Bank / Pelabuhan (${rate}:1)</h4>
          <div class="pp-row" style="margin-bottom:8px;">
            <select class="pp-select" style="flex:1;" data-field="bank-give">
              ${RESOURCES.map((r) => {
                const rt = getPlayerTradeRate(s, viewer.id, r);
                return `<option value="${r}" ${this.bankGive === r ? 'selected' : ''}>${RESOURCE_META[r].emoji} ${RESOURCE_META[r].short} (${rt}:1)</option>`;
              }).join('')}
            </select>
            <strong>→</strong>
            <select class="pp-select" style="flex:1;" data-field="bank-recv">
              ${RESOURCES.map((r) => `<option value="${r}" ${this.bankRecv === r ? 'selected' : ''}>${RESOURCE_META[r].emoji} ${RESOURCE_META[r].short}</option>`).join('')}
            </select>
          </div>
          <button class="pp-btn pp-btn-sky pp-btn-sm" style="width:100%;" data-act="bank-trade" ${canBank ? '' : 'disabled'}>
            Tukar ${rate} ${RESOURCE_META[this.bankGive].emoji} → 1 ${RESOURCE_META[this.bankRecv].emoji}
          </button>
        </div>

        <div class="pp-trade-section">
          <h4>🤝 Tawar Pemain Lain (P2P)</h4>
          <div style="font-size:11px; font-weight:800; color:#15803d; margin-bottom:4px;">Kamu Beri:</div>
          <div class="pp-counter-grid" style="margin-bottom:8px;">
            ${RESOURCES.map(
              (r) => `
              <div class="pp-counter-box">
                <span>${RESOURCE_META[r].emoji}</span>
                <strong>${this.offerGive[r]}</strong>
                <div style="display:flex; gap:2px;">
                  <button data-og-dec="${r}">−</button>
                  <button data-og-inc="${r}">+</button>
                </div>
              </div>`,
            ).join('')}
          </div>
          <div style="font-size:11px; font-weight:800; color:#0369a1; margin-bottom:4px;">Kamu Minta:</div>
          <div class="pp-counter-grid" style="margin-bottom:8px;">
            ${RESOURCES.map(
              (r) => `
              <div class="pp-counter-box">
                <span>${RESOURCE_META[r].emoji}</span>
                <strong>${this.offerWant[r]}</strong>
                <div style="display:flex; gap:2px;">
                  <button data-ow-dec="${r}">−</button>
                  <button data-ow-inc="${r}">+</button>
                </div>
              </div>`,
            ).join('')}
          </div>
          <button class="pp-btn pp-btn-amber pp-btn-sm" style="width:100%;" data-act="offer-trade" ${canOffer ? '' : 'disabled'}>
            Kirim Tawaran Barter 📣
          </button>
        </div>
      </div>
    `;
  }

  private renderLog(s: CatanState): string {
    return `<div class="pp-log">${s.log.map((line) => `<div class="pp-log-item">${esc(line)}</div>`).join('')}</div>`;
  }

  private formatResSummary(map: Partial<Record<ResourceType, number>>): string {
    const parts = RESOURCES.filter((r) => (map[r] ?? 0) > 0).map((r) => `${map[r]}${RESOURCE_META[r].emoji}`);
    return parts.length > 0 ? parts.join(' ') : '-';
  }

  // ===== SVG Tropical Hex Board =====
  private renderBoardSvg(s: CatanState, viewer: PlayerState, isMyTurn: boolean): string {
    const showSettleHints =
      isMyTurn &&
      (((s.phase === 'setup1' || s.phase === 'setup2') && s.setupNeedRoadFrom === null) ||
        (s.phase === 'main' && this.buildMode === 'settlement'));
    const showRoadHints =
      isMyTurn &&
      (((s.phase === 'setup1' || s.phase === 'setup2') && s.setupNeedRoadFrom !== null) ||
        s.phase === 'road_building' ||
        (s.phase === 'main' && this.buildMode === 'road'));
    const showCityHints = isMyTurn && s.phase === 'main' && this.buildMode === 'city';
    const showRobberHints = isMyTurn && s.phase === 'robber';

    const defs = `
      <defs>
        <radialGradient id="pp-g-wood" cx="42%" cy="35%" r="72%">
          <stop offset="0%" stop-color="#34d399"/><stop offset="55%" stop-color="#16a34a"/><stop offset="100%" stop-color="#14532d"/>
        </radialGradient>
        <radialGradient id="pp-g-brick" cx="40%" cy="30%" r="72%">
          <stop offset="0%" stop-color="#fb923c"/><stop offset="58%" stop-color="#ea580c"/><stop offset="100%" stop-color="#9a3412"/>
        </radialGradient>
        <radialGradient id="pp-g-sheep" cx="44%" cy="30%" r="72%">
          <stop offset="0%" stop-color="#d9f99d"/><stop offset="55%" stop-color="#84cc16"/><stop offset="100%" stop-color="#4d7c0f"/>
        </radialGradient>
        <radialGradient id="pp-g-wheat" cx="45%" cy="32%" r="72%">
          <stop offset="0%" stop-color="#fef08a"/><stop offset="55%" stop-color="#eab308"/><stop offset="100%" stop-color="#a16207"/>
        </radialGradient>
        <radialGradient id="pp-g-ore" cx="42%" cy="28%" r="72%">
          <stop offset="0%" stop-color="#cbd5e1"/><stop offset="55%" stop-color="#64748b"/><stop offset="100%" stop-color="#334155"/>
        </radialGradient>
        <radialGradient id="pp-g-desert" cx="45%" cy="35%" r="75%">
          <stop offset="0%" stop-color="#fef3c7"/><stop offset="58%" stop-color="#fcd34d"/><stop offset="100%" stop-color="#b45309"/>
        </radialGradient>
        <filter id="pp-shadow" x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="2.5" stdDeviation="2.5" flood-color="#0f172a" flood-opacity="0.35"/>
        </filter>
      </defs>
    `;

    // Shallow turquoise shoal + sandy halo beneath the 19-hex island
    const seaBackdrop = `
      <circle class="pp-ocean-ring" cx="0" cy="0" r="306" fill="none" stroke="rgba(224,242,254,0.45)" stroke-width="4" stroke-dasharray="18 14"/>
      <circle class="pp-ocean-ring" style="animation-delay:-2.5s;" cx="0" cy="0" r="278" fill="rgba(103,232,249,0.22)" stroke="rgba(255,255,255,0.45)" stroke-width="2.5"/>
      <polygon points="${hexPolygonPoints(0, 0, 266)}" fill="rgba(254,243,199,0.52)" stroke="rgba(254,240,138,0.8)" stroke-width="3" filter="url(#pp-shadow)"/>
    `;

    const harborSvg = s.harbors.map((h) => this.renderHarbor(s, h)).join('');
    const hexSvg = s.hexes.map((h) => this.renderHex(s, h, showRobberHints)).join('');

    // Roads (placed + clickable hints)
    const edgesSvg = s.edges
      .map((e) => {
        const a = s.vertices[e.v1];
        const b = s.vertices[e.v2];
        if (e.ownerId) {
          const owner = s.players.find((p) => p.id === e.ownerId);
          return `
            <line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#0f172a" stroke-width="11" stroke-linecap="round" opacity="0.65"/>
            <line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${owner?.color ?? '#fff'}" stroke-width="7.2" stroke-linecap="round"/>
            <line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="rgba(255,255,255,0.4)" stroke-width="1.8" stroke-linecap="round"/>
          `;
        }
        if (showRoadHints && canPlaceRoad(s, viewer.id, e.id)) {
          return `
            <line class="pp-hit-edge" data-edge="${e.id}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#fef08a" stroke-width="9" stroke-linecap="round" stroke-opacity="0.8"/>
          `;
        }
        return '';
      })
      .join('');

    // Buildings & vertex hints
    const verticesSvg = s.vertices
      .map((v) => {
        if (v.building) {
          const owner = s.players.find((p) => p.id === v.building!.ownerId);
          const color = owner?.color ?? '#ef4444';
          const upgradeable = showCityHints && canPlaceCity(s, viewer.id, v.id);
          const shape =
            v.building.kind === 'city'
              ? `<g transform="translate(${v.x.toFixed(1)},${v.y.toFixed(1)})" filter="url(#pp-shadow)">
                  <path d="M-12,9 L-12,-4 L-5,-11 L2,-4 L2,-1 L12,-1 L12,9 Z" fill="${color}" stroke="#0f172a" stroke-width="2.2" stroke-linejoin="round"/>
                  <path d="M-12,-4 L-5,-11 L2,-4 Z" fill="rgba(255,255,255,0.32)"/>
                  <rect x="4" y="2" width="5" height="6" rx="1" fill="#fef08a" opacity="0.85"/>
                  <rect x="-8" y="1" width="4" height="5" rx="1" fill="#fef08a" opacity="0.85"/>
                </g>`
              : `<g transform="translate(${v.x.toFixed(1)},${v.y.toFixed(1)})" filter="url(#pp-shadow)">
                  <path d="M-8.5,8 L-8.5,-1.5 L0,-9.5 L8.5,-1.5 L8.5,8 Z" fill="${color}" stroke="#0f172a" stroke-width="2" stroke-linejoin="round"/>
                  <path d="M-8.5,-1.5 L0,-9.5 L8.5,-1.5 Z" fill="rgba(255,255,255,0.3)"/>
                  <rect x="-2.4" y="2" width="4.8" height="5.5" rx="0.8" fill="#fffbeb"/>
                </g>`;
          const ring = upgradeable
            ? `<circle class="pp-hit-vertex" data-vertex-city="${v.id}" cx="${v.x.toFixed(1)}" cy="${v.y.toFixed(1)}" r="15" fill="rgba(250,204,21,0.32)" stroke="#fef08a" stroke-width="3.2"/>`
            : '';
          return `${shape}${ring}`;
        }
        if (showSettleHints && canPlaceSettlement(s, viewer.id, v.id)) {
          return `<circle class="pp-hit-vertex" data-vertex="${v.id}" cx="${v.x.toFixed(1)}" cy="${v.y.toFixed(1)}" r="11" fill="rgba(255,251,235,0.88)" stroke="#d97706" stroke-width="3"/>`;
        }
        return '';
      })
      .join('');

    return `
      <svg class="pp-board-svg" viewBox="-365 -315 730 630" role="img" aria-label="Papan Kepulauan Tropis Pulau Perintis">
        ${defs}
        ${seaBackdrop}
        ${harborSvg}
        ${hexSvg}
        ${edgesSvg}
        ${verticesSvg}
      </svg>
    `;
  }

  private renderHarbor(s: CatanState, h: Harbor): string {
    const v1 = s.vertices[h.v1];
    const v2 = s.vertices[h.v2];
    const icon = h.kind === 'any' ? '⚓' : RESOURCE_META[h.kind].emoji;
    const label = h.kind === 'any' ? '3:1' : '2:1';
    const bg = h.kind === 'any' ? '#fffbeb' : RESOURCE_META[h.kind].bg;
    const stroke = h.kind === 'any' ? '#b45309' : RESOURCE_META[h.kind].color;
    return `
      <g>
        <line x1="${v1.x.toFixed(1)}" y1="${v1.y.toFixed(1)}" x2="${h.x.toFixed(1)}" y2="${h.y.toFixed(1)}" stroke="#92400e" stroke-width="4" stroke-linecap="round"/>
        <line x1="${v2.x.toFixed(1)}" y1="${v2.y.toFixed(1)}" x2="${h.x.toFixed(1)}" y2="${h.y.toFixed(1)}" stroke="#92400e" stroke-width="4" stroke-linecap="round"/>
        <circle cx="${h.x.toFixed(1)}" cy="${h.y.toFixed(1)}" r="17" fill="${bg}" stroke="${stroke}" stroke-width="2.5" filter="url(#pp-shadow)"/>
        <text x="${h.x.toFixed(1)}" y="${(h.y - 2).toFixed(1)}" text-anchor="middle" font-size="13">${icon}</text>
        <text x="${h.x.toFixed(1)}" y="${(h.y + 11).toFixed(1)}" text-anchor="middle" font-size="8.5" font-weight="900" fill="${stroke}">${label}</text>
      </g>
    `;
  }

  private renderHex(s: CatanState, h: HexTile, showRobberHints: boolean): string {
    const pts = hexPolygonPoints(h.cx, h.cy, HEX_RADIUS - 1.2);
    const hasRobber = s.robberHexId === h.id;
    const isHot = h.token === 6 || h.token === 8;
    const pips = pipsForToken(h.token);

    let art = '';
    if (h.terrain === 'wood') {
      art = `
        <circle cx="${(h.cx - 18).toFixed(1)}" cy="${(h.cy - 18).toFixed(1)}" r="10" fill="#166534" opacity="0.65"/>
        <circle cx="${(h.cx + 18).toFixed(1)}" cy="${(h.cy - 14).toFixed(1)}" r="11" fill="#15803d" opacity="0.72"/>
        <circle cx="${(h.cx - 22).toFixed(1)}" cy="${(h.cy + 14).toFixed(1)}" r="9" fill="#14532d" opacity="0.6"/>
        <text x="${(h.cx - 19).toFixed(1)}" y="${(h.cy - 12).toFixed(1)}" text-anchor="middle" font-size="16">🌴</text>
        <text x="${(h.cx + 20).toFixed(1)}" y="${(h.cy + 20).toFixed(1)}" text-anchor="middle" font-size="15">🌴</text>
      `;
    } else if (h.terrain === 'brick') {
      art = `
        <path d="M${(h.cx - 28).toFixed(1)},${(h.cy + 18).toFixed(1)} Q${h.cx.toFixed(1)},${(h.cy - 10).toFixed(1)} ${(h.cx + 30).toFixed(1)},${(h.cy + 18).toFixed(1)}" fill="#9a3412" opacity="0.4"/>
        <rect x="${(h.cx - 25).toFixed(1)}" y="${(h.cy - 22).toFixed(1)}" width="14" height="7" rx="1.5" fill="#7c2d12" opacity="0.45"/>
        <rect x="${(h.cx + 11).toFixed(1)}" y="${(h.cy + 16).toFixed(1)}" width="15" height="7" rx="1.5" fill="#fed7aa" opacity="0.4"/>
      `;
    } else if (h.terrain === 'sheep') {
      art = `
        <ellipse cx="${(h.cx - 16).toFixed(1)}" cy="${(h.cy + 14).toFixed(1)}" rx="15" ry="7" fill="#65a30d" opacity="0.5"/>
        <text x="${(h.cx - 18).toFixed(1)}" y="${(h.cy - 14).toFixed(1)}" text-anchor="middle" font-size="13">🐑</text>
        <text x="${(h.cx + 18).toFixed(1)}" y="${(h.cy + 19).toFixed(1)}" text-anchor="middle" font-size="13">🐑</text>
      `;
    } else if (h.terrain === 'wheat') {
      art = `
        <line x1="${(h.cx - 28).toFixed(1)}" y1="${(h.cy - 10).toFixed(1)}" x2="${(h.cx + 28).toFixed(1)}" y2="${(h.cy - 22).toFixed(1)}" stroke="#b45309" stroke-width="2" opacity="0.28"/>
        <line x1="${(h.cx - 32).toFixed(1)}" y1="${(h.cy + 8).toFixed(1)}" x2="${(h.cx + 30).toFixed(1)}" y2="${(h.cy - 6).toFixed(1)}" stroke="#b45309" stroke-width="2" opacity="0.28"/>
        <line x1="${(h.cx - 26).toFixed(1)}" y1="${(h.cy + 24).toFixed(1)}" x2="${(h.cx + 26).toFixed(1)}" y2="${(h.cy + 12).toFixed(1)}" stroke="#b45309" stroke-width="2" opacity="0.28"/>
        <text x="${(h.cx + 20).toFixed(1)}" y="${(h.cy - 12).toFixed(1)}" text-anchor="middle" font-size="15">🌾</text>
      `;
    } else if (h.terrain === 'ore') {
      art = `
        <polygon points="${(h.cx - 28).toFixed(1)},${(h.cy + 18).toFixed(1)} ${(h.cx - 8).toFixed(1)},${(h.cy - 22).toFixed(1)} ${(h.cx + 12).toFixed(1)},${(h.cy + 18).toFixed(1)}" fill="#1e293b" opacity="0.52"/>
        <polygon points="${(h.cx - 4).toFixed(1)},${(h.cy + 20).toFixed(1)} ${(h.cx + 16).toFixed(1)},${(h.cy - 16).toFixed(1)} ${(h.cx + 34).toFixed(1)},${(h.cy + 20).toFixed(1)}" fill="#0f172a" opacity="0.46"/>
        <polygon points="${(h.cx - 12).toFixed(1)},${(h.cy - 14).toFixed(1)} ${(h.cx - 8).toFixed(1)},${(h.cy - 22).toFixed(1)} ${(h.cx - 3).toFixed(1)},${(h.cy - 13).toFixed(1)}" fill="#f8fafc" opacity="0.72"/>
      `;
    } else {
      art = `
        <ellipse cx="${(h.cx - 8).toFixed(1)}" cy="${(h.cy + 10).toFixed(1)}" rx="14" ry="7" fill="#38bdf8" opacity="0.82"/>
        <text x="${(h.cx + 16).toFixed(1)}" y="${(h.cy - 10).toFixed(1)}" text-anchor="middle" font-size="15">🌵</text>
      `;
    }

    const tokenSvg = h.token
      ? `<g transform="translate(${(h.cx + (hasRobber ? -12 : 0)).toFixed(1)},${h.cy.toFixed(1)})" filter="url(#pp-shadow)">
          <circle r="17.5" fill="#fffdf5" stroke="${isHot ? '#dc2626' : '#a16207'}" stroke-width="2.2"/>
          <text y="3" text-anchor="middle" font-size="14" font-weight="900" fill="${isHot ? '#dc2626' : '#1e293b'}">${h.token}</text>
          <text y="12.5" text-anchor="middle" font-size="8" letter-spacing="0.5" fill="${isHot ? '#dc2626' : '#475569'}">${'•'.repeat(pips)}</text>
        </g>`
      : '';

    const robberSvg = hasRobber
      ? `<g transform="translate(${(h.cx + (h.token ? 18 : 0)).toFixed(1)},${(h.cy + (h.token ? 2 : 0)).toFixed(1)})" filter="url(#pp-shadow)">
          <ellipse cx="0" cy="14" rx="11" ry="4.5" fill="rgba(15,23,42,0.45)"/>
          <path d="M-9,13 L-5,-5 L5,-5 L9,13 Z" fill="#1e293b" stroke="#0f172a" stroke-width="1.5"/>
          <circle cx="0" cy="-10" r="6.5" fill="#0f172a" stroke="#ef4444" stroke-width="2"/>
          <line x1="-6" y1="3" x2="6" y2="3" stroke="#ef4444" stroke-width="2.5"/>
        </g>`
      : '';

    const clickOverlay =
      showRobberHints && h.id !== s.robberHexId
        ? `<polygon class="pp-hit-hex" data-hex="${h.id}" points="${pts}" fill="rgba(250,204,21,0.18)" stroke="#fef08a" stroke-width="3" stroke-dasharray="6 4"/>`
        : '';

    return `
      <g>
        <polygon points="${pts}" fill="url(#pp-g-${h.terrain})" stroke="#fef3c7" stroke-width="3.2" stroke-linejoin="round"/>
        ${art}
        ${tokenSvg}
        ${robberSvg}
        ${clickOverlay}
      </g>
    `;
  }

  // ===== Modals =====
  private renderModals(s: CatanState): string {
    const viewerId = this.getViewerId();
    const viewer = s.players.find((p) => p.id === viewerId);
    if (!viewer) return '';

    // 1. Victory Modal
    if (s.phase === 'ended' && s.winnerId) {
      const winner = s.players.find((p) => p.id === s.winnerId)!;
      const ranked = [...s.players].sort((a, b) => getTotalVP(s, b.id) - getTotalVP(s, a.id));
      return `
        <div class="pp-modal-backdrop">
          <div class="pp-modal" style="max-width:540px; text-align:center;">
            <div style="font-size:48px;">🏆</div>
            <h3>${esc(winner.name)} Menang!</h3>
            <p>Menguasai Kepulauan Tropis dengan <strong>${getTotalVP(s, winner.id)} VP</strong> dalam ${s.turnNumber} giliran!</p>
            <table class="pp-vp-table">
              <thead>
                <tr><th>Pemain</th><th>🏡</th><th>🏰</th><th>🃏VP</th><th>🛣️</th><th>🛡️</th><th>Total</th></tr>
              </thead>
              <tbody>
                ${ranked
                  .map((p) => {
                    const vpCard = p.devCards.filter((c) => c.type === 'vp').length;
                    const lr = s.longestRoadHolder === p.id ? 2 : 0;
                    const la = s.largestArmyHolder === p.id ? 2 : 0;
                    return `<tr>
                      <td><span class="pp-dot" style="display:inline-block; width:10px; height:10px; background:${p.color}; vertical-align:middle; margin-right:5px;"></span>${esc(p.name)}</td>
                      <td>${p.settlementsPlaced}</td>
                      <td>${p.citiesPlaced * 2}</td>
                      <td>${vpCard}</td>
                      <td>${lr || '-'}</td>
                      <td>${la || '-'}</td>
                      <td><strong>${getTotalVP(s, p.id)}</strong></td>
                    </tr>`;
                  })
                  .join('')}
              </tbody>
            </table>
            <div class="pp-row" style="justify-content:center;">
              ${this.mp.role !== 'guest' ? `<button class="pp-btn pp-btn-primary" data-act="rematch">Main Lagi ⛵</button>` : ''}
              <button class="pp-btn" data-act="back-lobby">Kembali ke Lobby</button>
              <button class="pp-btn pp-btn-sky" data-act="back-hub">Hub</button>
            </div>
          </div>
        </div>
      `;
    }

    // 2. Discard Modal
    if (s.phase === 'discard' && (s.pendingDiscards[viewer.id] ?? 0) > 0) {
      const need = s.pendingDiscards[viewer.id];
      const chosen = RESOURCES.reduce((sum, r) => sum + this.discardPick[r], 0);
      return `
        <div class="pp-modal-backdrop">
          <div class="pp-modal">
            <h3>☠️ Dadu 7 — Buang Kartu!</h3>
            <p><strong>${esc(viewer.name)}</strong> memegang lebih dari 7 kartu. Pilih tepat <strong>${need} kartu</strong> untuk dibuang (${chosen}/${need}).</p>
            <div class="pp-counter-grid" style="margin-bottom:14px;">
              ${RESOURCES.map(
                (r) => `
                <div class="pp-counter-box">
                  <span>${RESOURCE_META[r].emoji} ${RESOURCE_META[r].short}</span>
                  <small style="color:#64748b;">Punya ${viewer.resources[r]}</small>
                  <strong style="font-size:15px;">${this.discardPick[r]}</strong>
                  <div style="display:flex; gap:3px;">
                    <button data-dc-dec="${r}">−</button>
                    <button data-dc-inc="${r}">+</button>
                  </div>
                </div>`,
              ).join('')}
            </div>
            <button class="pp-btn pp-btn-danger" style="width:100%;" data-act="confirm-discard" ${chosen === need ? '' : 'disabled'}>
              Buang ${chosen}/${need} Kartu
            </button>
          </div>
        </div>
      `;
    }

    // 3. Steal Target Picker Modal
    if (s.phase === 'steal' && s.players[s.activeIdx].id === viewer.id && s.stealCandidates.length > 0) {
      return `
        <div class="pp-modal-backdrop">
          <div class="pp-modal">
            <h3>🏴‍☠️ Pilih Target Pencurian</h3>
            <p>Ambil 1 kartu acak dari pemain yang berada di dekat Perampok:</p>
            <div style="display:flex; flex-direction:column; gap:8px;">
              ${s.stealCandidates
                .map((id) => {
                  const target = s.players.find((p) => p.id === id)!;
                  return `<button class="pp-btn" style="justify-content:space-between;" data-steal="${esc(id)}">
                    <span><span class="pp-dot" style="display:inline-block; width:12px; height:12px; background:${target.color}; vertical-align:middle; margin-right:6px;"></span>${esc(target.name)}</span>
                    <span class="pp-pill">🎴 ${totalResources(target.resources)} kartu</span>
                  </button>`;
                })
                .join('')}
            </div>
          </div>
        </div>
      `;
    }

    // 4. Incoming P2P Trade Offer Modal
    if (s.activeTrade && s.activeTrade.fromId !== viewer.id && s.activeTrade.responses[viewer.id] === 'pending') {
      const sender = s.players.find((p) => p.id === s.activeTrade!.fromId)!;
      const affordable = canAfford(viewer, s.activeTrade.want);
      return `
        <div class="pp-modal-backdrop">
          <div class="pp-modal">
            <h3>🤝 Tawaran Barter dari ${esc(sender.name)}</h3>
            <p><strong>${esc(sender.name)}</strong> ingin menukar denganmu:</p>
            <div class="pp-trade-section" style="margin-bottom:14px;">
              <div style="font-size:14px; font-weight:900; margin-bottom:6px; color:#15803d;">Kamu Terima: ${this.formatResSummary(s.activeTrade.give)}</div>
              <div style="font-size:14px; font-weight:900; color:#b91c1c;">Kamu Beri: ${this.formatResSummary(s.activeTrade.want)}</div>
            </div>
            <div class="pp-row" style="justify-content:flex-end;">
              <button class="pp-btn pp-btn-danger" data-trade-resp="no">Tolak ✖️</button>
              <button class="pp-btn pp-btn-primary" data-trade-resp="yes" ${affordable ? '' : 'disabled'}>Terima 🤝</button>
            </div>
          </div>
        </div>
      `;
    }

    // 5. Dev Card Resource Picker Modal (Year of Plenty / Monopoly)
    if (this.pendingDevCard) {
      const isYop = this.pendingDevCard.type === 'year_of_plenty';
      return `
        <div class="pp-modal-backdrop">
          <div class="pp-modal">
            <h3>${DEV_META[this.pendingDevCard.type].emoji} ${DEV_META[this.pendingDevCard.type].label}</h3>
            <p>${isYop ? 'Pilih 2 resource gratis dari bank:' : 'Pilih 1 jenis resource untuk disita dari semua lawan:'}</p>
            ${isYop ? `<div style="font-size:11.5px; font-weight:800; margin-bottom:4px;">Resource #1:</div>` : ''}
            <div class="pp-res-pick-grid">
              ${RESOURCES.map(
                (r) => `<button class="pp-res-pick ${this.devRes1 === r ? 'is-selected' : ''}" data-dev-r1="${r}">
                  <span style="font-size:20px;">${RESOURCE_META[r].emoji}</span>
                  <span>${RESOURCE_META[r].short}</span>
                </button>`,
              ).join('')}
            </div>
            ${
              isYop
                ? `<div style="font-size:11.5px; font-weight:800; margin-bottom:4px;">Resource #2:</div>
                   <div class="pp-res-pick-grid">
                     ${RESOURCES.map(
                       (r) => `<button class="pp-res-pick ${this.devRes2 === r ? 'is-selected' : ''}" data-dev-r2="${r}">
                         <span style="font-size:20px;">${RESOURCE_META[r].emoji}</span>
                         <span>${RESOURCE_META[r].short}</span>
                       </button>`,
                     ).join('')}
                   </div>`
                : ''
            }
            <div class="pp-row" style="justify-content:flex-end;">
              <button class="pp-btn" data-act="cancel-dev">Batal</button>
              <button class="pp-btn pp-btn-primary" data-act="confirm-dev">Mainkan Kartu</button>
            </div>
          </div>
        </div>
      `;
    }

    return '';
  }

  // ===== Event Bindings =====
  private bindLobbyEvents() {
    this.root.querySelectorAll<HTMLElement>('[data-tab]').forEach((el) => {
      el.onclick = () => {
        this.lobbyTab = el.dataset.tab as LobbyTab;
        this.onlineError = '';
        this.render();
      };
    });
    this.root.querySelector<HTMLElement>('[data-act="back-hub"]')?.addEventListener('click', () => this.onBackToHub());
    this.root.querySelectorAll<HTMLElement>('[data-pcount]').forEach((el) => {
      el.onclick = () => {
        this.playerCount = Number(el.dataset.pcount);
        this.render();
      };
    });
    this.root.querySelectorAll<HTMLElement>('[data-toggle-bot]').forEach((el) => {
      el.onclick = () => {
        const i = Number(el.dataset.toggleBot);
        this.localSeats[i].isBot = !this.localSeats[i].isBot;
        if (this.localSeats[i].isBot && this.localSeats[i].name === `Pemain ${i + 1}`) {
          this.localSeats[i].name = BOT_NAMES[i % BOT_NAMES.length];
        }
        this.render();
      };
    });
    this.root.querySelectorAll<HTMLInputElement>('[data-seat-name]').forEach((el) => {
      el.oninput = () => {
        this.localSeats[Number(el.dataset.seatName)].name = el.value;
      };
    });
    this.root.querySelectorAll<HTMLSelectElement>('[data-seat-diff]').forEach((el) => {
      el.onchange = () => {
        this.localSeats[Number(el.dataset.seatDiff)].difficulty = el.value as BotDifficulty;
      };
    });
    this.root.querySelector<HTMLElement>('[data-act="start-local"]')?.addEventListener('click', () => this.startLocalGame());
    this.root.querySelector<HTMLInputElement>('[data-field="my-name"]')?.addEventListener('input', (e) => {
      this.myName = (e.target as HTMLInputElement).value;
    });
    this.root.querySelector<HTMLInputElement>('[data-field="join-code"]')?.addEventListener('input', (e) => {
      this.joinCode = (e.target as HTMLInputElement).value.toUpperCase();
    });
    this.root.querySelector<HTMLElement>('[data-act="host-room"]')?.addEventListener('click', () => this.handleHostRoom());
    this.root.querySelector<HTMLElement>('[data-act="join-room"]')?.addEventListener('click', () => this.handleJoinRoom());
    this.root.querySelector<HTMLElement>('[data-act="add-bot"]')?.addEventListener('click', () => this.addOnlineBot());
    this.root.querySelector<HTMLElement>('[data-act="start-online"]')?.addEventListener('click', () => this.startOnlineGame());
    this.root.querySelector<HTMLElement>('[data-act="leave-room"]')?.addEventListener('click', () => {
      this.mp.destroy();
      this.lobbyPlayers = [];
      this.onlineStatus = '';
      this.render();
    });
    this.root.querySelector<HTMLElement>('[data-act="copy-code"]')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(this.mp.roomCode).catch(() => {});
      this.showToast(`Kode ${this.mp.roomCode} disalin!`);
    });
    this.root.querySelectorAll<HTMLElement>('[data-kick]').forEach((el) => {
      el.onclick = () => {
        const pid = el.dataset.kick!;
        const target = this.lobbyPlayers.find((p) => p.id === pid);
        if (target && !target.isBot) this.mp.kickGuest(pid);
        this.lobbyPlayers = this.lobbyPlayers.filter((p) => p.id !== pid);
        this.broadcastLobby();
        this.render();
      };
    });
  }

  private bindGameEvents() {
    const s = this.state;
    if (!s) return;
    const viewerId = this.getViewerId();
    if (!viewerId) return;
    const viewer = s.players.find((p) => p.id === viewerId);

    this.root.querySelectorAll<HTMLElement>('[data-act="back-hub"]').forEach((el) => (el.onclick = () => this.onBackToHub()));
    this.root.querySelectorAll<HTMLElement>('[data-act="back-lobby"]').forEach((el) => (el.onclick = () => this.exitToLobby()));
    this.root.querySelector<HTMLElement>('[data-act="toggle-mute"]')?.addEventListener('click', () => {
      setCatanMuted(!isCatanMuted());
      this.render();
    });
    this.root.querySelector<HTMLElement>('[data-act="copy-code"]')?.addEventListener('click', () => {
      navigator.clipboard?.writeText(this.mp.roomCode).catch(() => {});
      this.showToast(`Kode ${this.mp.roomCode} disalin!`);
    });
    this.root.querySelector<HTMLElement>('[data-act="rematch"]')?.addEventListener('click', () => {
      if (this.mp.role === 'host') this.startOnlineGame();
      else this.startLocalGame();
    });

    // Core Turn Actions
    this.root.querySelector<HTMLElement>('[data-act="roll"]')?.addEventListener('click', () =>
      this.dispatch({ type: 'ROLL_DICE', playerId: viewerId }),
    );
    this.root.querySelector<HTMLElement>('[data-act="end-turn"]')?.addEventListener('click', () =>
      this.dispatch({ type: 'END_TURN', playerId: viewerId }),
    );
    this.root.querySelector<HTMLElement>('[data-act="buy-dev"]')?.addEventListener('click', () =>
      this.dispatch({ type: 'BUY_DEV', playerId: viewerId }),
    );
    this.root.querySelectorAll<HTMLElement>('[data-build]').forEach((el) => {
      el.onclick = () => {
        const next = el.dataset.build as BuildMode;
        this.buildMode = this.buildMode === next ? 'none' : next;
        this.render();
      };
    });
    this.root.querySelectorAll<HTMLElement>('[data-act="cancel-build"]').forEach((el) => {
      el.onclick = () => {
        this.buildMode = 'none';
        this.render();
      };
    });

    // Board SVG clicks
    this.root.querySelectorAll<SVGElement>('[data-vertex]').forEach((el) => {
      el.addEventListener('click', () =>
        this.dispatch({ type: 'PLACE_SETTLEMENT', playerId: viewerId, vertexId: Number(el.dataset.vertex) }),
      );
    });
    this.root.querySelectorAll<SVGElement>('[data-vertex-city]').forEach((el) => {
      el.addEventListener('click', () =>
        this.dispatch({ type: 'PLACE_CITY', playerId: viewerId, vertexId: Number(el.dataset.vertexCity) }),
      );
    });
    this.root.querySelectorAll<SVGElement>('[data-edge]').forEach((el) => {
      el.addEventListener('click', () =>
        this.dispatch({ type: 'PLACE_ROAD', playerId: viewerId, edgeId: Number(el.dataset.edge) }),
      );
    });
    this.root.querySelectorAll<SVGElement>('[data-hex]').forEach((el) => {
      el.addEventListener('click', () =>
        this.dispatch({ type: 'MOVE_ROBBER', playerId: viewerId, hexId: Number(el.dataset.hex) }),
      );
    });

    // Dev cards
    this.root.querySelectorAll<HTMLElement>('[data-play-dev]').forEach((el) => {
      el.onclick = () => {
        const card = viewer?.devCards.find((c) => c.id === el.dataset.playDev);
        if (!card) return;
        if (card.type === 'year_of_plenty' || card.type === 'monopoly') {
          this.pendingDevCard = card;
          this.devRes1 = 'wheat';
          this.devRes2 = 'ore';
          this.render();
        } else {
          this.dispatch({ type: 'PLAY_DEV', playerId: viewerId, cardId: card.id });
        }
      };
    });
    this.root.querySelectorAll<HTMLElement>('[data-dev-r1]').forEach((el) => {
      el.onclick = () => { this.devRes1 = el.dataset.devR1 as ResourceType; this.render(); };
    });
    this.root.querySelectorAll<HTMLElement>('[data-dev-r2]').forEach((el) => {
      el.onclick = () => { this.devRes2 = el.dataset.devR2 as ResourceType; this.render(); };
    });
    this.root.querySelector<HTMLElement>('[data-act="cancel-dev"]')?.addEventListener('click', () => {
      this.pendingDevCard = null;
      this.render();
    });
    this.root.querySelector<HTMLElement>('[data-act="confirm-dev"]')?.addEventListener('click', () => {
      if (!this.pendingDevCard) return;
      const card = this.pendingDevCard;
      this.pendingDevCard = null;
      this.dispatch({
        type: 'PLAY_DEV',
        playerId: viewerId,
        cardId: card.id,
        resource: this.devRes1,
        resource2: card.type === 'year_of_plenty' ? this.devRes2 : undefined,
      });
    });

    // Sidebar tabs
    this.root.querySelectorAll<HTMLElement>('[data-stab]').forEach((el) => {
      el.onclick = () => {
        this.sideTab = el.dataset.stab as SideTab;
        this.render();
      };
    });

    // Bank trade
    this.root.querySelector<HTMLSelectElement>('[data-field="bank-give"]')?.addEventListener('change', (e) => {
      this.bankGive = (e.target as HTMLSelectElement).value as ResourceType;
      this.render();
    });
    this.root.querySelector<HTMLSelectElement>('[data-field="bank-recv"]')?.addEventListener('change', (e) => {
      this.bankRecv = (e.target as HTMLSelectElement).value as ResourceType;
      this.render();
    });
    this.root.querySelector<HTMLElement>('[data-act="bank-trade"]')?.addEventListener('click', () =>
      this.dispatch({ type: 'BANK_TRADE', playerId: viewerId, give: this.bankGive, receive: this.bankRecv }),
    );

    // P2P trade offer counters
    this.root.querySelectorAll<HTMLElement>('[data-og-inc]').forEach((el) => {
      el.onclick = () => {
        const r = el.dataset.ogInc as ResourceType;
        if (viewer && this.offerGive[r] < viewer.resources[r]) { this.offerGive[r] += 1; this.render(); }
      };
    });
    this.root.querySelectorAll<HTMLElement>('[data-og-dec]').forEach((el) => {
      el.onclick = () => {
        const r = el.dataset.ogDec as ResourceType;
        if (this.offerGive[r] > 0) { this.offerGive[r] -= 1; this.render(); }
      };
    });
    this.root.querySelectorAll<HTMLElement>('[data-ow-inc]').forEach((el) => {
      el.onclick = () => {
        const r = el.dataset.owInc as ResourceType;
        if (this.offerWant[r] < 6) { this.offerWant[r] += 1; this.render(); }
      };
    });
    this.root.querySelectorAll<HTMLElement>('[data-ow-dec]').forEach((el) => {
      el.onclick = () => {
        const r = el.dataset.owDec as ResourceType;
        if (this.offerWant[r] > 0) { this.offerWant[r] -= 1; this.render(); }
      };
    });
    this.root.querySelector<HTMLElement>('[data-act="offer-trade"]')?.addEventListener('click', () =>
      this.dispatch({ type: 'OFFER_TRADE', playerId: viewerId, give: { ...this.offerGive }, want: { ...this.offerWant } }),
    );
    this.root.querySelector<HTMLElement>('[data-act="cancel-trade"]')?.addEventListener('click', () =>
      this.dispatch({ type: 'CANCEL_TRADE', playerId: viewerId }),
    );
    this.root.querySelectorAll<HTMLElement>('[data-accept-partner]').forEach((el) => {
      el.onclick = () =>
        this.dispatch({ type: 'ACCEPT_TRADE_PARTNER', playerId: viewerId, partnerId: el.dataset.acceptPartner! });
    });
    this.root.querySelectorAll<HTMLElement>('[data-trade-resp]').forEach((el) => {
      el.onclick = () =>
        this.dispatch({ type: 'RESPOND_TRADE', playerId: viewerId, accept: el.dataset.tradeResp === 'yes' });
    });

    // Discard modal counters
    this.root.querySelectorAll<HTMLElement>('[data-dc-inc]').forEach((el) => {
      el.onclick = () => {
        const r = el.dataset.dcInc as ResourceType;
        const need = s.pendingDiscards[viewerId] ?? 0;
        const sum = RESOURCES.reduce((acc, k) => acc + this.discardPick[k], 0);
        if (viewer && sum < need && this.discardPick[r] < viewer.resources[r]) {
          this.discardPick[r] += 1;
          this.render();
        }
      };
    });
    this.root.querySelectorAll<HTMLElement>('[data-dc-dec]').forEach((el) => {
      el.onclick = () => {
        const r = el.dataset.dcDec as ResourceType;
        if (this.discardPick[r] > 0) {
          this.discardPick[r] -= 1;
          this.render();
        }
      };
    });
    this.root.querySelector<HTMLElement>('[data-act="confirm-discard"]')?.addEventListener('click', () =>
      this.dispatch({ type: 'DISCARD', playerId: viewerId, cards: { ...this.discardPick } }),
    );

    // Steal target
    this.root.querySelectorAll<HTMLElement>('[data-steal]').forEach((el) => {
      el.onclick = () =>
        this.dispatch({ type: 'STEAL', playerId: viewerId, targetId: el.dataset.steal! });
    });
  }
}
