import type { User } from '@supabase/supabase-js';
import type { AuthService } from '../../../auth/auth';
import { getDisplayNameFromUser } from '../../../auth/auth';
import {
  WIND_CHAR,
  getAnKongOptions,
  getBuKongOptions,
  isWinningHand,
  tileGlyph,
} from '../game/tiles';
import { applyMahjongAction, createInitialMahjongState } from '../game/engine';
import { chooseMahjongBotClaim, chooseMahjongBotPlay } from '../game/ai';
import { MahjongMultiplayer, isSupabaseConfigured, normalizeRoomCode } from '../net/multiplayer';
import type {
  BotDifficulty,
  MahjongAction,
  MahjongActionEvent,
  MahjongLobbyPlayer,
  MahjongPlayerConfig,
  MahjongPlayerState,
  MahjongState,
  TileDef,
} from '../game/types';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderTile(tile: TileDef, small = false): string {
  const suitClass = tile.suit === 'dragon' ? `mj-dragon-${tile.rank}` : `mj-suit-${tile.suit}`;
  const sub =
    tile.suit === 'dots'
      ? 'BOLA'
      : tile.suit === 'bamboo'
        ? 'BMB'
        : tile.suit === 'chars'
          ? String(tile.rank)
          : tile.suit === 'wind'
            ? 'ANG'
            : 'NGA';
  return `<span class="mj-tile ${small ? 'mj-tile-sm' : ''} ${suitClass}" title="${escapeHtml(tile.label)}">
    <span class="mj-glyph">${tileGlyph(tile)}</span>
    <span class="mj-suit-tag">${sub}</span>
  </span>`;
}

export class MahjongApp {
  private root: HTMLElement;
  private auth: AuthService;
  private onBackToHub: () => void;

  private screen: 'lobby' | 'game' = 'lobby';
  private tab: 'local' | 'host' | 'join' = 'local';
  private myName = 'Pemain 1';
  private myPlayerId = `mj-${Math.random().toString(36).slice(2, 9)}`;

  private localSeats: [MahjongPlayerConfig, MahjongPlayerConfig, MahjongPlayerConfig, MahjongPlayerConfig] = [
    { id: 'mj-l1', name: 'Pemain 1', isBot: false, botDifficulty: 'normal', avatarColor: '#fde047' },
    { id: 'mj-l2', name: 'Bot Timur', isBot: true, botDifficulty: 'normal', avatarColor: '#7dd3fc' },
    { id: 'mj-l3', name: 'Bot Utara', isBot: true, botDifficulty: 'normal', avatarColor: '#f9a8d4' },
    { id: 'mj-l4', name: 'Bot Barat', isBot: true, botDifficulty: 'normal', avatarColor: '#6ee7b7' },
  ];

  // Online
  private mp: MahjongMultiplayer;
  private isOnline = false;
  private onlineCode = '';
  private onlineHostId = '';
  private onlineLobby: MahjongLobbyPlayer[] = [];
  private joinCode = '';
  private netMsg = '';
  private netError = false;

  // Game state
  private state: MahjongState | null = null;
  private speedMode: 'slow' | 'normal' | 'fast' = 'normal';
  private popup: { event: MahjongActionEvent; ms: number } | null = null;
  private lastEventId = 0;
  private showRules = false;
  private toast: { text: string; isError: boolean } | null = null;
  private botTimer: number | null = null;
  private popupTimer: number | null = null;
  private toastTimer: number | null = null;

  constructor(
    root: HTMLElement,
    options: { auth: AuthService; initialTab?: 'local' | 'host' | 'join'; onBackToHub: () => void },
  ) {
    this.root = root;
    this.auth = options.auth;
    this.onBackToHub = options.onBackToHub;
    if (options.initialTab) this.tab = options.initialTab;

    if (this.auth.user) {
      this.myPlayerId = this.auth.user.id;
      this.myName = getDisplayNameFromUser(this.auth.user);
      this.localSeats[0].name = this.myName;
    }

    this.mp = new MahjongMultiplayer({
      onStatus: (status, message) => {
        this.netMsg = message ?? '';
        this.netError = status === 'error';
        this.render();
      },
      onLobbySync: (code, players, hostId, started) => {
        this.onlineCode = code;
        this.onlineLobby = players;
        this.onlineHostId = hostId;
        if (!started && this.screen === 'game') {
          this.screen = 'lobby';
          this.state = null;
        }
        this.render();
      },
      onGameStart: (state) => {
        this.isOnline = true;
        this.screen = 'game';
        this.lastEventId = 0;
        this.setState(state);
      },
      onStateSync: (state) => this.setState(state),
      onActionRequest: (action) => {
        if (this.mp.role === 'host') this.hostApply(action);
      },
      onActionRejected: (reason) => this.showToast(reason, true),
      onGuestConnected: (playerId, name, avatarColor) => {
        if (this.mp.role !== 'host') return;
        const ex = this.onlineLobby.find((p) => p.id === playerId);
        if (ex) {
          ex.connected = true;
          ex.name = name || ex.name;
        } else {
          if (this.onlineLobby.length >= 4) {
            this.mp.kickGuest(playerId, 'Room Mahjong penuh (4 pemain).');
            return;
          }
          const colors = ['#fde047', '#7dd3fc', '#f9a8d4', '#6ee7b7'];
          this.onlineLobby.push({
            id: playerId,
            name: name || `Pemain ${this.onlineLobby.length + 1}`,
            isHost: false,
            isBot: false,
            botDifficulty: 'normal',
            avatarColor: avatarColor || colors[this.onlineLobby.length % 4],
            connected: true,
          });
        }
        this.syncOnlineLobby();
        if (this.state) this.mp.sendToPlayer(playerId, { type: 'STATE_SYNC', state: this.state });
        this.render();
      },
      onGuestDisconnected: (playerId) => {
        if (this.mp.role !== 'host') return;
        const lp = this.onlineLobby.find((p) => p.id === playerId);
        if (lp) lp.connected = false;
        this.syncOnlineLobby();
        this.render();
      },
      onKicked: (reason) => {
        this.onlineCode = '';
        this.onlineLobby = [];
        this.screen = 'lobby';
        this.state = null;
        this.showToast(reason, true);
        this.render();
      },
    });
  }

  public mount() {
    this.render();
  }

  public unmount() {
    if (this.botTimer !== null) window.clearTimeout(this.botTimer);
    if (this.popupTimer !== null) window.clearTimeout(this.popupTimer);
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.mp.destroy();
  }

  public handleAuthUpdate(user: User | null) {
    if (user) {
      this.myPlayerId = user.id;
      this.myName = getDisplayNameFromUser(user);
    }
    this.render();
  }

  private getDelayMs(isBig = false): number {
    const base = this.speedMode === 'slow' ? 2500 : this.speedMode === 'normal' ? 1650 : 850;
    return base + (isBig ? 900 : 0);
  }

  private showToast(text: string, isError = false) {
    this.toast = { text, isError };
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.render();
    this.toastTimer = window.setTimeout(() => {
      this.toast = null;
      this.render();
    }, 2600);
  }

  private syncOnlineLobby() {
    this.mp.broadcast({
      type: 'LOBBY_SYNC',
      roomCode: this.onlineCode,
      players: this.onlineLobby,
      hostId: this.onlineHostId,
      started: this.screen === 'game',
    });
  }

  private setState(next: MahjongState) {
    this.state = next;
    if (next.lastEvent && next.lastEvent.id > this.lastEventId) {
      this.lastEventId = next.lastEvent.id;
      const isBig = next.lastEvent.kind === 'hu' || next.lastEvent.kind === 'kong' || next.lastEvent.kind === 'pung';
      const ms = this.getDelayMs(isBig);
      if (this.popupTimer !== null) window.clearTimeout(this.popupTimer);
      this.popup = { event: next.lastEvent, ms };
      this.popupTimer = window.setTimeout(() => {
        this.popup = null;
        this.render();
      }, ms);
    }
    this.render();
    this.scheduleBot();
  }

  private getViewer(): MahjongPlayerState | null {
    if (!this.state) return null;
    if (this.isOnline) return this.state.players.find((p) => p.id === this.myPlayerId) ?? this.state.players[0];
    // Local: prioritize human who has pending claim, else active human, else first human
    if (this.state.phase === 'claiming') {
      const claimOffer = this.state.pendingClaims.find(
        (o) => !o.responded && !this.state!.players[o.seatIndex].isBot,
      );
      if (claimOffer) return this.state.players[claimOffer.seatIndex];
    }
    const act = this.state.players[this.state.activeSeat];
    if (!act.isBot) return act;
    return this.state.players.find((p) => !p.isBot) ?? act;
  }

  private scheduleBot() {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (!this.state || this.state.phase === 'finished') return;
    if (this.isOnline && this.mp.role !== 'host') return;

    if (this.state.phase === 'claiming') {
      const botOffer = this.state.pendingClaims.find(
        (o) => !o.responded && this.state!.players[o.seatIndex].isBot,
      );
      if (!botOffer) return;
      this.botTimer = window.setTimeout(() => {
        if (!this.state || this.state.phase !== 'claiming') return;
        const off = this.state.pendingClaims.find((o) => !o.responded && this.state!.players[o.seatIndex].isBot);
        if (!off) return;
        const bot = this.state.players[off.seatIndex];
        this.hostApply(chooseMahjongBotClaim(this.state, bot, off));
      }, 650);
      return;
    }

    const active = this.state.players[this.state.activeSeat];
    if (!active.isBot) return;
    this.botTimer = window.setTimeout(() => {
      if (!this.state || this.state.phase !== 'playing') return;
      const cur = this.state.players[this.state.activeSeat];
      if (!cur.isBot) return;
      this.hostApply(chooseMahjongBotPlay(this.state, cur));
    }, this.getDelayMs(false));
  }

  private dispatch(action: MahjongAction) {
    if (this.isOnline && this.mp.role === 'guest') {
      this.mp.sendToHost({ type: 'ACTION_REQUEST', action });
      return;
    }
    this.hostApply(action);
  }

  private hostApply(action: MahjongAction) {
    if (!this.state) return;
    const res = applyMahjongAction(this.state, action);
    if (!res.ok) {
      if (this.isOnline && action.playerId !== this.myPlayerId) {
        this.mp.sendToPlayer(action.playerId, { type: 'ACTION_REJECTED', reason: res.reason });
      } else {
        this.showToast(res.reason, true);
      }
      return;
    }
    this.setState(res.state);
    if (this.isOnline && this.mp.role === 'host') {
      this.mp.broadcast({ type: 'STATE_SYNC', state: res.state });
    }
  }

  private startLocal() {
    this.isOnline = false;
    this.screen = 'game';
    this.lastEventId = 0;
    const cfgs = this.localSeats.map((s, i) => ({ ...s, name: s.name.trim() || `Pemain ${i + 1}` })) as [
      MahjongPlayerConfig,
      MahjongPlayerConfig,
      MahjongPlayerConfig,
      MahjongPlayerConfig,
    ];
    this.setState(createInitialMahjongState(cfgs));
  }

  private nextRound() {
    if (!this.state) return;
    const cfgs = this.state.players.map((p) => ({
      id: p.id,
      name: p.name,
      isBot: p.isBot,
      botDifficulty: p.botDifficulty,
      avatarColor: p.avatarColor,
    })) as [MahjongPlayerConfig, MahjongPlayerConfig, MahjongPlayerConfig, MahjongPlayerConfig];
    const scores = this.state.players.map((p) => p.score);
    const nextDealer = this.state.winSummary?.winnerSeat === this.state.dealerSeat
      ? this.state.dealerSeat
      : (this.state.dealerSeat + 1) % 4;
    const next = createInitialMahjongState(cfgs, scores, this.state.roundNumber + 1, nextDealer);
    this.lastEventId = 0;
    this.setState(next);
    if (this.isOnline && this.mp.role === 'host') {
      this.mp.broadcast({ type: 'STATE_SYNC', state: next });
    }
  }

  private async ensureAuth(): Promise<boolean> {
    if (!isSupabaseConfigured()) {
      this.showToast('Supabase belum dihubungkan.', true);
      return false;
    }
    const u = await this.auth.verifyUser();
    if (!u) {
      this.showToast('Login dulu dari halaman Katalog.', true);
      return false;
    }
    this.myPlayerId = u.id;
    this.myName = getDisplayNameFromUser(u);
    return true;
  }

  private async createOnlineRoom() {
    if (!(await this.ensureAuth())) return;
    try {
      const code = await this.mp.hostRoom(this.myPlayerId, this.myName, '#fde047');
      this.onlineCode = code;
      this.onlineHostId = this.myPlayerId;
      this.onlineLobby = [
        {
          id: this.myPlayerId,
          name: this.myName,
          isHost: true,
          isBot: false,
          botDifficulty: 'normal',
          avatarColor: '#fde047',
          connected: true,
        },
      ];
      this.render();
    } catch (e) {
      this.showToast((e as Error).message, true);
    }
  }

  private async joinOnlineRoom() {
    if (!(await this.ensureAuth())) return;
    try {
      const code = normalizeRoomCode(this.joinCode);
      await this.mp.joinRoom(code, this.myPlayerId, this.myName, '#7dd3fc');
      this.onlineCode = code;
      this.render();
    } catch (e) {
      this.showToast((e as Error).message, true);
    }
  }

  private startOnline() {
    if (this.mp.role !== 'host' || this.onlineLobby.length !== 4) return;
    const cfgs = [
      { ...this.onlineLobby[0] },
      { ...this.onlineLobby[1] },
      { ...this.onlineLobby[2] },
      { ...this.onlineLobby[3] },
    ] as [MahjongPlayerConfig, MahjongPlayerConfig, MahjongPlayerConfig, MahjongPlayerConfig];
    const st = createInitialMahjongState(cfgs);
    this.isOnline = true;
    this.screen = 'game';
    this.lastEventId = 0;
    this.mp.broadcast({ type: 'START_GAME', state: st });
    this.syncOnlineLobby();
    this.setState(st);
  }

  // ==================== RENDER ====================
  private render() {
    this.root.innerHTML = `
      ${this.screen === 'lobby' ? this.renderLobby() : this.renderGame()}
      ${this.popup && this.screen === 'game' ? this.renderPopup() : ''}
      ${this.showRules ? this.renderRules() : ''}
      ${this.toast ? `<div class="toast ${this.toast.isError ? 'error' : ''}">${escapeHtml(this.toast.text)}</div>` : ''}
    `;
    this.bindEvents();
  }

  private renderLobby(): string {
    return `
      <div class="lobby-wrap">
        <div class="lobby-hero">
          <div class="hero-badge">Ubin Klasik Hong Kong · 4 Pemain</div>
          <h1 class="hero-title">MAHJONG 4P</h1>
          <div class="hero-subtitle">Boardgame Digital by dechairu</div>
          <img src="/art/cover_mahjong.jpg" alt="Mahjong 4 Pemain" style="width:min(380px,90vw);border-radius:16px;border:3px solid #fde68a;box-shadow:0 12px 30px rgba(6,78,59,0.32);margin-top:8px" />
        </div>

        <div class="lobby-card">
          <div class="lobby-tabs">
            <button class="lobby-tab ${this.tab === 'local' ? 'active' : ''}" data-mj="tab" data-tab="local">🎮 Lokal + Bot AI</button>
            <button class="lobby-tab ${this.tab === 'host' ? 'active' : ''}" data-mj="tab" data-tab="host">🔒 Buat Room (4P)</button>
            <button class="lobby-tab ${this.tab === 'join' ? 'active' : ''}" data-mj="tab" data-tab="join">🔒 Gabung Room</button>
          </div>
          <div class="lobby-body">
            ${this.tab === 'local' ? this.renderLocalTab() : this.renderOnlineTab()}
            ${this.netMsg && this.tab !== 'local' ? `<div class="status-banner ${this.netError ? 'error' : ''}">${escapeHtml(this.netMsg)}</div>` : ''}
          </div>
        </div>

        <div class="lobby-footer-links">
          <button class="btn-icon" data-mj="hub">🏠 Katalog Game</button>
          <button class="btn-icon" data-mj="rules">📖 Panduan Main</button>
        </div>
      </div>
    `;
  }

  private renderLocalTab(): string {
    return `
      <p class="lobby-section-note">
        136 ubin klasik (Bola, Bambu, Karakter, Angin, Naga). Susun <b>4 set (Chow/Pung/Kong) + 1 pasang</b> atau <b>7 Pasang</b> untuk menang (<b>HU!</b>).
      </p>
      <div class="seat-list">
        ${this.localSeats
          .map(
            (s, i) => `
          <div class="seat-row">
            <div class="seat-avatar" style="background:${s.avatarColor};cursor:default">${escapeHtml((s.name[0] || 'P').toUpperCase())}</div>
            <input class="seat-input" data-mj-name="${i}" value="${escapeHtml(s.name)}" maxlength="16" />
            <select class="field-select" data-mj-type="${i}">
              <option value="human" ${!s.isBot ? 'selected' : ''}>Manusia</option>
              <option value="bot-easy" ${s.isBot && s.botDifficulty === 'easy' ? 'selected' : ''}>Bot Mudah</option>
              <option value="bot-normal" ${s.isBot && s.botDifficulty === 'normal' ? 'selected' : ''}>Bot Normal</option>
              <option value="bot-hard" ${s.isBot && s.botDifficulty === 'hard' ? 'selected' : ''}>Bot Sulit</option>
            </select>
          </div>`,
          )
          .join('')}
      </div>
      <div class="lobby-actions-row" style="justify-content:flex-end">
        <button class="btn-gold" data-mj="start-local">Mulai Ronde 1 ▶</button>
      </div>
    `;
  }

  private renderOnlineTab(): string {
    if (!this.auth.user) {
      return `
        <div class="auth-gate">
          <div class="auth-lock-icon">🔒</div>
          <h3>Login Dulu untuk Online Multiplayer</h3>
          <p class="lobby-section-note" style="text-align:center">Masuk akun Supabase dari halaman <b>Katalog</b> untuk membuat atau bergabung ke room Mahjong 4 pemain.</p>
          <button class="btn-gold" data-mj="hub">🏠 Buka Katalog & Login</button>
        </div>
      `;
    }

    if (this.tab === 'host') {
      if (!this.onlineCode || this.mp.role !== 'host') {
        return `
          <div class="transport-badge transport-supabase">🟢 Terhubung sebagai <b>${escapeHtml(this.myName)}</b> · Supabase Realtime</div>
          <p class="lobby-section-note">Buat room 4 pemain — sisa kursi bisa diisi <b>Bot AI</b> kapan saja.</p>
          <div style="display:flex;justify-content:flex-end">
            <button class="btn-gold" data-mj="create-room">Buat Room Mahjong 🀄</button>
          </div>
        `;
      }
      return `
        <div class="room-code-box">
          <div><div style="font-size:11px;font-weight:700;color:#78350f">KODE ROOM</div><div class="room-code-val">${escapeHtml(this.onlineCode)}</div></div>
          <button class="btn-danger btn-sm" data-mj="leave-room">Tutup Room</button>
        </div>
        <div class="seat-list">
          ${this.onlineLobby
            .map(
              (p) => `<div class="seat-row">
                <div class="seat-avatar" style="background:${p.avatarColor};cursor:default">${escapeHtml((p.name[0] || 'P').toUpperCase())}</div>
                <div style="flex:1;font-weight:700">${escapeHtml(p.name)}</div>
                ${p.isHost ? '<span class="seat-tag">Host</span>' : ''}
                ${p.isBot ? '<span class="seat-tag seat-tag-bot">Bot</span>' : ''}
              </div>`,
            )
            .join('')}
        </div>
        <div class="lobby-actions-row">
          ${this.onlineLobby.length < 4 ? `<button class="btn-secondary btn-sm" data-mj="add-online-bot">+ Bot AI</button>` : '<span></span>'}
          <button class="btn-gold" data-mj="start-online" ${this.onlineLobby.length !== 4 ? 'disabled' : ''}>Mulai (${this.onlineLobby.length}/4) ▶</button>
        </div>
      `;
    }

    if (this.mp.role === 'guest' && this.onlineLobby.length > 0) {
      return `
        <div class="room-code-box">
          <div><div style="font-size:11px;font-weight:700;color:#78350f">Room</div><div class="room-code-val">${escapeHtml(this.onlineCode)}</div></div>
          <button class="btn-danger btn-sm" data-mj="leave-room">Keluar</button>
        </div>
        <p class="lobby-section-note" style="text-align:center">Menunggu host memulai permainan...</p>
      `;
    }

    return `
      <div class="transport-badge transport-supabase">🟢 Terhubung sebagai <b>${escapeHtml(this.myName)}</b></div>
      <div class="form-grid">
        <label class="field-label">Kode Room Mahjong
          <input class="field-input" id="mj-join-code" value="${escapeHtml(this.joinCode)}" maxlength="8" placeholder="Contoh: M8K3R" style="text-transform:uppercase;letter-spacing:0.16em;font-weight:800" />
        </label>
        <div style="display:flex;justify-content:flex-end">
          <button class="btn-gold" data-mj="join-room">Gabung Room →</button>
        </div>
      </div>
    `;
  }

  private renderGame(): string {
    const s = this.state;
    if (!s) return '';
    const viewer = this.getViewer()!;
    const opponents = [1, 2, 3].map((off) => s.players[(viewer.seatIndex + off) % 4]);
    const myTurn = s.phase === 'playing' && s.players[s.activeSeat].id === viewer.id;
    const claimOffer =
      s.phase === 'claiming'
        ? s.pendingClaims.find((o) => o.seatIndex === viewer.seatIndex && !o.responded) ?? null
        : null;
    const canSelfHu = myTurn && isWinningHand(viewer.hand, viewer.melds);
    const anKongs = myTurn ? getAnKongOptions(viewer.hand) : [];
    const buKongs = myTurn ? getBuKongOptions(viewer.hand, viewer.melds) : [];
    const speedLabel = this.speedMode === 'slow' ? 'Lambat' : this.speedMode === 'normal' ? 'Normal' : 'Cepat';

    return `
      <div class="mj-shell">
        <header class="mj-hud">
          <div class="mj-hud-left">
            <button class="btn-icon btn-sm" data-mj="hub">🏠 Katalog</button>
            <span class="mj-brand">MAHJONG 4P</span>
            <span class="hud-pill">Ronde ${s.roundNumber}</span>
            <span class="hud-pill">Tembok: ${s.wall.length} ubin</span>
            ${this.isOnline && this.onlineCode ? `<span class="hud-pill hud-room">Room ${escapeHtml(this.onlineCode)}</span>` : ''}
          </div>
          <div class="mj-hud-right">
            <button class="btn-icon btn-sm" data-mj="speed">⏱ ${speedLabel}</button>
            <button class="btn-icon btn-sm" data-mj="rules">📖 Aturan</button>
            <button class="btn-icon btn-sm" data-mj="leave-game">🚪 Keluar</button>
          </div>
        </header>

        <section class="mj-table">
          <!-- 3 Opponents -->
          <div class="mj-opponents">
            ${opponents
              .map((p) => {
                const isAct = s.phase === 'playing' && s.activeSeat === p.seatIndex;
                return `
                  <div class="mj-seat-box ${isAct ? 'active' : ''}">
                    <div class="mj-seat-top">
                      <span class="mj-wind-badge">${WIND_CHAR[p.wind]}</span>
                      <span class="mj-seat-name">${escapeHtml(p.name)} ${p.isBot ? '🤖' : ''}</span>
                      <span class="mj-seat-score">${p.score} pts</span>
                    </div>
                    <div class="mj-back-row">
                      ${Array.from({ length: p.hand.length }).map(() => '<span class="mj-tile-back"></span>').join('')}
                    </div>
                    ${
                      p.melds.length > 0
                        ? `<div class="mj-melds-row">
                            ${p.melds.map((m) => `<div class="mj-meld-group">${m.tiles.map((t) => renderTile(t, true)).join('')}</div>`).join('')}
                          </div>`
                        : ''
                    }
                    <div class="mj-river">
                      ${p.discards.map((t) => renderTile(t, true)).join('')}
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>

          <!-- Center Table Status -->
          <div class="mj-center">
            <div class="mj-center-left">
              <span class="mj-wall-pill">🧱 Sisa Tembok: ${s.wall.length}</span>
              ${
                s.lastDiscard
                  ? `<div class="mj-last-discard">
                      <span>Buangan <b>${escapeHtml(s.players[s.lastDiscard.seatIndex].name)}</b>:</span>
                      ${renderTile(s.lastDiscard.tile, true)}
                    </div>`
                  : `<span style="font-size:13px;font-weight:700;color:#fef9c3">Giliran: ${escapeHtml(s.players[s.activeSeat].name)}</span>`
              }
            </div>
            <div style="font-size:12px;color:#d1fae5;font-weight:700">
              ${s.log[0] ? `${escapeHtml(s.log[0].playerName)}: ${escapeHtml(s.log[0].text)}` : ''}
            </div>
          </div>

          <!-- Viewer Dock -->
          <div class="mj-dock">
            <div class="mj-dock-top">
              <div style="display:flex;align-items:center;gap:9px">
                <span class="mj-wind-badge" style="background:#fde047;color:#361802">${WIND_CHAR[viewer.wind]}</span>
                <div>
                  <div style="font-weight:800;font-size:14.5px">${escapeHtml(viewer.name)} · <span style="color:#b45309">${viewer.score} pts</span></div>
                  <div style="font-size:12px;color:#475569;font-weight:600">
                    ${
                      claimOffer
                        ? 'Klaim ubin buangan lawan atau pilih Lewati!'
                        : myTurn
                          ? 'Giliranmu! Klik 1 ubin untuk dibuang (atau klik aksi spesial di kanan).'
                          : `Menunggu ${escapeHtml(s.players[s.activeSeat].name)}...`
                    }
                  </div>
                </div>
              </div>

              <div class="mj-action-bar">
                ${canSelfHu ? `<button class="mj-btn-hu" data-mj="self-hu">🎉 TSUMO / HU!</button>` : ''}
                ${anKongs.map((k) => `<button class="btn-gold btn-sm" data-mj="an-kong" data-key="${k}">An-Kong</button>`).join('')}
                ${buKongs.map((t) => `<button class="btn-gold btn-sm" data-mj="bu-kong" data-id="${t.id}">Bu-Kong</button>`).join('')}
                ${
                  claimOffer
                    ? `
                      ${claimOffer.canHu ? `<button class="mj-btn-hu" data-mj="claim" data-choice="hu">🎉 HU!</button>` : ''}
                      ${claimOffer.canKong ? `<button class="btn-gold btn-sm" data-mj="claim" data-choice="kong">Kong</button>` : ''}
                      ${claimOffer.canPung ? `<button class="btn-gold btn-sm" data-mj="claim" data-choice="pung">Pung</button>` : ''}
                      ${claimOffer.chowOptions
                        .map(
                          (pair, idx) =>
                            `<button class="btn-secondary btn-sm" data-mj="claim-chow" data-chow="${pair[0]},${pair[1]}">Chow ${idx + 1}</button>`,
                        )
                        .join('')}
                      <button class="btn-secondary btn-sm" data-mj="claim" data-choice="pass">Lewati</button>
                    `
                    : ''
                }
              </div>
            </div>

            <div class="mj-hand-row">
              ${viewer.hand
                .map((t) => {
                  const isDrawn = t.id === s.lastDrawnTileId && myTurn;
                  const suitClass = t.suit === 'dragon' ? `mj-dragon-${t.rank}` : `mj-suit-${t.suit}`;
                  const sub =
                    t.suit === 'dots' ? 'BOLA' : t.suit === 'bamboo' ? 'BMB' : t.suit === 'chars' ? String(t.rank) : t.suit === 'wind' ? 'ANG' : 'NGA';
                  return `<button class="mj-tile mj-tile-btn ${isDrawn ? 'mj-tile-drawn' : ''} ${suitClass}" data-mj-discard="${t.id}" ${myTurn ? '' : 'disabled'} title="Buang ${escapeHtml(t.label)}">
                    <span class="mj-glyph">${tileGlyph(t)}</span>
                    <span class="mj-suit-tag">${sub}</span>
                  </button>`;
                })
                .join('')}
            </div>

            ${
              viewer.melds.length > 0
                ? `<div class="mj-my-melds">
                    <span>Set Terbuka:</span>
                    ${viewer.melds.map((m) => `<div class="mj-meld-group" style="background:#f1f5f9">${m.tiles.map((t) => renderTile(t, true)).join('')}</div>`).join('')}
                  </div>`
                : ''
            }
            ${
              viewer.discards.length > 0
                ? `<div class="mj-my-river">${viewer.discards.map((t) => renderTile(t, true)).join('')}</div>`
                : ''
            }
          </div>
        </section>

        ${s.phase === 'finished' ? this.renderRoundEndModal() : ''}
      </div>
    `;
  }

  private renderPopup(): string {
    if (!this.popup) return '';
    const { event, ms } = this.popup;
    return `
      <div class="action-popup action-popup-${event.kind === 'hu' ? 'claim' : event.kind === 'discard' ? 'trade' : 'upgrade'}" data-mj="dismiss-popup">
        <div class="ap-head">
          <div class="ap-avatar" style="background:${event.playerColor}">${escapeHtml((event.playerName[0] || 'P').toUpperCase())}</div>
          <div class="ap-who">
            <span class="ap-name">${escapeHtml(event.playerName)} ${event.isBot ? '<small class="ap-bot-tag">BOT</small>' : ''}</span>
            <span class="ap-badge">${escapeHtml(event.badge)}</span>
          </div>
          <span class="ap-close">✕</span>
        </div>
        <div class="ap-detail">
          ${event.tiles?.length ? `<div class="ap-crystals">${event.tiles.map((t) => renderTile(t, true)).join('')}</div>` : ''}
          ${event.note ? `<span class="ap-sub">${escapeHtml(event.note)}</span>` : ''}
        </div>
        <div class="ap-timer-bar" style="animation-duration:${ms}ms"></div>
      </div>
    `;
  }

  private renderRoundEndModal(): string {
    const s = this.state!;
    const w = s.winSummary;
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div style="text-align:center">
            <div style="font-size:38px">${w ? '🀄🎉' : '🤝'}</div>
            <h2>${w ? `${escapeHtml(w.winnerName)} HU!` : 'Ronde Seri (Huang Zhuang)'}</h2>
            <p class="modal-sub">
              ${
                w
                  ? `${w.isSelfDraw ? 'Ambil sendiri (Tsumo)' : `Dari buangan ${escapeHtml(s.players[w.fromSeat!].name)}`} · <b>${w.fan} Fan (+${w.pointsWon} pts)</b>`
                  : 'Tembok ubin habis sebelum ada yang menang.'
              }
            </p>
          </div>
          ${
            w
              ? `<div style="display:flex;justify-content:center;gap:6px;flex-wrap:wrap;margin-bottom:10px">
                  ${w.fanBreakdown.map((b) => `<span class="ap-tag-bonus">${escapeHtml(b.label)} (+${b.fan})</span>`).join('')}
                </div>`
              : ''
          }
          <div class="podium-list">
            ${[...s.players]
              .sort((a, b) => b.score - a.score)
              .map(
                (p, i) => `
                <div class="podium-row ${i === 0 ? 'rank-1' : ''}">
                  <div class="podium-rank">${WIND_CHAR[p.wind]}</div>
                  <div class="podium-info"><div class="podium-name">${escapeHtml(p.name)} ${p.isBot ? '🤖' : ''}</div></div>
                  <div class="podium-total">${p.score}</div>
                </div>`,
              )
              .join('')}
          </div>
          <div class="modal-actions">
            <button class="btn-secondary" data-mj="leave-game">Kembali ke Lobi</button>
            <button class="btn-gold" data-mj="next-round">Ronde Berikutnya ▶</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderRules(): string {
    return `
      <div class="modal-backdrop" data-mj="close-rules">
        <div class="modal-card">
          <h2>📖 Panduan Mahjong 4 Pemain (Sederhana)</h2>
          <div class="rules-list">
            <div class="rule-box"><b>Tujuan:</b> Kumpulkan <b>4 set + 1 pasang</b> (atau <b>7 pasang</b>). Set bisa berupa <b>Chow</b> (3 angka berurutan), <b>Pung</b> (3 ubin sama), atau <b>Kong</b> (4 ubin sama).</div>
            <div class="rule-box"><b>Simbol Ubin:</b> <b>BOLA</b> = Dots, <b>BMB</b> = Bambu, <b>Angka</b> = Karakter, <b>ANG</b> = Angin (東南西北), <b>NGA</b> = Naga (中發白).</div>
            <div class="rule-box"><b>Klaim Buangan:</b> Prioritas <b>HU &gt; Kong/Pung &gt; Chow</b> (Chow hanya pemain berikutnya).</div>
            <div class="rule-box"><b>Skor (Fan):</b> Menang dasar 1 Fan, Tsumo +1, Naga/Angin Pung +1, Satu Jenis Campur +2, Semua Triplet +2, Tujuh Pasang +3, Satu Jenis Murni +3.</div>
          </div>
          <div class="modal-actions"><button class="btn-gold" data-mj="close-rules">Mengerti!</button></div>
        </div>
      </div>
    `;
  }

  private bindEvents() {
    this.root.querySelectorAll<HTMLInputElement>('[data-mj-name]').forEach((el) => {
      el.addEventListener('input', () => {
        this.localSeats[Number(el.dataset.mjName)].name = el.value;
      });
    });
    this.root.querySelectorAll<HTMLSelectElement>('[data-mj-type]').forEach((el) => {
      el.addEventListener('change', () => {
        const idx = Number(el.dataset.mjType);
        if (el.value === 'human') this.localSeats[idx].isBot = false;
        else {
          this.localSeats[idx].isBot = true;
          this.localSeats[idx].botDifficulty = el.value.replace('bot-', '') as BotDifficulty;
        }
        this.render();
      });
    });
    const jc = this.root.querySelector<HTMLInputElement>('#mj-join-code');
    jc?.addEventListener('input', () => (this.joinCode = jc.value.toUpperCase()));

    this.root.querySelectorAll<HTMLButtonElement>('[data-mj-discard]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const viewer = this.getViewer();
        if (!viewer) return;
        this.dispatch({ type: 'DISCARD', playerId: viewer.id, tileId: btn.dataset.mjDiscard! });
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-mj]').forEach((el) => {
      el.addEventListener('click', (e) => {
        const act = el.dataset.mj;
        if (!act) return;
        if (act === 'close-rules' && e.target !== el && el.classList.contains('modal-backdrop')) return;
        e.stopPropagation();

        switch (act) {
          case 'hub': this.onBackToHub(); return;
          case 'tab': this.tab = el.dataset.tab as 'local' | 'host' | 'join'; this.render(); return;
          case 'rules': this.showRules = true; this.render(); return;
          case 'close-rules': this.showRules = false; this.render(); return;
          case 'dismiss-popup':
            if (this.popupTimer !== null) window.clearTimeout(this.popupTimer);
            this.popup = null;
            this.render();
            return;
          case 'speed':
            this.speedMode = this.speedMode === 'normal' ? 'slow' : this.speedMode === 'slow' ? 'fast' : 'normal';
            this.showToast(`Kecepatan: ${this.speedMode}`);
            return;
          case 'start-local': this.startLocal(); return;
          case 'create-room': this.createOnlineRoom(); return;
          case 'join-room': this.joinOnlineRoom(); return;
          case 'add-online-bot': {
            if (this.onlineLobby.length >= 4) return;
            const names = ['Bot Timur', 'Bot Utara', 'Bot Barat', 'Bot Selatan'];
            const colors = ['#fde047', '#7dd3fc', '#f9a8d4', '#6ee7b7'];
            const idx = this.onlineLobby.length;
            this.onlineLobby.push({
              id: `mj-bot-${Date.now()}-${idx}`,
              name: names[idx % 4],
              isHost: false,
              isBot: true,
              botDifficulty: 'normal',
              avatarColor: colors[idx % 4],
              connected: true,
            });
            this.syncOnlineLobby();
            this.render();
            return;
          }
          case 'start-online': this.startOnline(); return;
          case 'leave-room': this.mp.destroy(); this.onlineCode = ''; this.onlineLobby = []; this.render(); return;
          case 'leave-game':
            if (this.botTimer !== null) window.clearTimeout(this.botTimer);
            this.mp.destroy();
            this.isOnline = false;
            this.screen = 'lobby';
            this.state = null;
            this.render();
            return;
          case 'next-round': this.nextRound(); return;
          case 'self-hu': {
            const v = this.getViewer();
            if (v) this.dispatch({ type: 'SELF_HU', playerId: v.id });
            return;
          }
          case 'an-kong': {
            const v = this.getViewer();
            if (v) this.dispatch({ type: 'AN_KONG', playerId: v.id, tileKey: el.dataset.key! });
            return;
          }
          case 'bu-kong': {
            const v = this.getViewer();
            if (v) this.dispatch({ type: 'BU_KONG', playerId: v.id, tileId: el.dataset.id! });
            return;
          }
          case 'claim': {
            const v = this.getViewer();
            if (v) {
              this.dispatch({
                type: 'CLAIM_RESPONSE',
                playerId: v.id,
                choice: el.dataset.choice as 'pass' | 'hu' | 'kong' | 'pung',
              });
            }
            return;
          }
          case 'claim-chow': {
            const v = this.getViewer();
            if (v) {
              const pair = el.dataset.chow!.split(',') as [string, string];
              this.dispatch({ type: 'CLAIM_RESPONSE', playerId: v.id, choice: 'chow', chowKeys: pair });
            }
            return;
          }
        }
      });
    });
  }
}
