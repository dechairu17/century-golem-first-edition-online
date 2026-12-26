import type { User } from '@supabase/supabase-js';
import type { AuthService } from '../../../auth/auth';
import { getDisplayNameFromUser } from '../../../auth/auth';
import {
  BUTTON_TRIGGERS,
  GRID_SIZE,
  TRACK_END,
  canPlaceCells,
  countEmptySquares,
  getShapeBounds,
  transformCells,
} from '../game/patches';
import {
  applyPatchworkAction,
  createInitialPatchworkState,
  getAvailablePatches,
  livePatchworkScore,
} from '../game/engine';
import { choosePatchworkBotAction } from '../game/ai';
import { PatchworkMultiplayer, isSupabaseConfigured, normalizeRoomCode } from '../net/multiplayer';
import {
  SPIRAL_CELLS,
  eyeballSvg,
  goldenPumpkinSvg,
  gravestoneSvg,
  pumpkinPawnSvg,
} from './icons';
import type {
  BotDifficulty,
  Cell,
  PatchDef,
  PatchworkAction,
  PatchworkActionEvent,
  PatchworkLobbyPlayer,
  PatchworkPlayerConfig,
  PatchworkPlayerState,
  PatchworkState,
} from '../game/types';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export class PatchworkApp {
  private root: HTMLElement;
  private auth: AuthService;
  private onBackToHub: () => void;

  private screen: 'lobby' | 'game' = 'lobby';
  private tab: 'local' | 'host' | 'join' = 'local';
  private myName = 'Penjahit 1';
  private myPlayerId = `pw-${Math.random().toString(36).slice(2, 9)}`;

  private localSeats: [PatchworkPlayerConfig, PatchworkPlayerConfig] = [
    { id: 'pw-local-1', name: 'Penjahit 1', isBot: false, botDifficulty: 'normal', avatarColor: '#fde047' },
    { id: 'pw-local-2', name: 'Bot Benang', isBot: true, botDifficulty: 'normal', avatarColor: '#7dd3fc' },
  ];

  // Online
  private mp: PatchworkMultiplayer;
  private isOnline = false;
  private onlineCode = '';
  private onlineHostId = '';
  private onlineLobby: PatchworkLobbyPlayer[] = [];
  private joinCode = '';
  private netMsg = '';
  private netError = false;

  // Game & interactive placement
  private state: PatchworkState | null = null;
  private selectedChoice: 0 | 1 | 2 | null = null;
  private hoveredChoice: 0 | 1 | 2 | null = null;
  private hoverAdvance = false;
  private rotation: 0 | 1 | 2 | 3 = 0;
  private flipped = false;
  private hoverCell: Cell | null = null;
  private speedMode: 'slow' | 'normal' | 'fast' = 'normal';
  private popup: { event: PatchworkActionEvent; ms: number } | null = null;
  private lastEventId = 0;
  private showRules = false;
  private toast: { text: string; isError: boolean } | null = null;

  private botTimer: number | null = null;
  private popupTimer: number | null = null;
  private toastTimer: number | null = null;
  private keyHandler = (e: KeyboardEvent) => this.handleKeyDown(e);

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

    this.mp = new PatchworkMultiplayer({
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
      onStateSync: (state) => {
        this.setState(state);
      },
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
          if (this.onlineLobby.length >= 2) {
            this.mp.kickGuest(playerId, 'Room Patchwork penuh (2 pemain).');
            return;
          }
          this.onlineLobby.push({
            id: playerId,
            name: name || 'Penjahit 2',
            isHost: false,
            isBot: false,
            botDifficulty: 'normal',
            avatarColor: avatarColor || '#7dd3fc',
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
    window.addEventListener('keydown', this.keyHandler);
    this.render();
  }

  public unmount() {
    window.removeEventListener('keydown', this.keyHandler);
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

  private handleKeyDown(e: KeyboardEvent) {
    if (this.screen !== 'game' || this.selectedChoice === null) return;
    if (e.key === 'r' || e.key === 'R') {
      this.rotation = ((this.rotation + 1) % 4) as 0 | 1 | 2 | 3;
      this.render();
    } else if (e.key === 'f' || e.key === 'F') {
      this.flipped = !this.flipped;
      this.render();
    } else if (e.key === 'Escape') {
      this.selectedChoice = null;
      this.hoverCell = null;
      this.render();
    }
  }

  private getDelayMs(isBig = false): number {
    const base = this.speedMode === 'slow' ? 3000 : this.speedMode === 'normal' ? 2000 : 1100;
    return base + (isBig ? 600 : 0);
  }

  private showToast(text: string, isError = false) {
    this.toast = { text, isError };
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.render();
    this.toastTimer = window.setTimeout(() => {
      this.toast = null;
      this.render();
    }, 2800);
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

  private setState(next: PatchworkState) {
    this.state = next;
    this.selectedChoice = null;
    this.hoverCell = null;

    if (next.lastEvent && next.lastEvent.id > this.lastEventId) {
      this.lastEventId = next.lastEvent.id;
      const ms = this.getDelayMs(Boolean(next.lastEvent.got7x7 || next.lastEvent.leathersGained));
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

  private getViewer(): PatchworkPlayerState | null {
    if (!this.state) return null;
    if (this.isOnline) {
      return this.state.players.find((p) => p.id === this.myPlayerId) ?? this.state.players[0];
    }
    const act = this.state.players[this.state.activeSeat];
    if (!act.isBot) return act;
    return this.state.players.find((p) => !p.isBot) ?? act;
  }

  private isMyTurn(): boolean {
    if (!this.state || this.state.phase === 'finished') return false;
    const act = this.state.players[this.state.activeSeat];
    if (this.isOnline) return act.id === this.myPlayerId;
    return !act.isBot;
  }

  private scheduleBot() {
    if (this.botTimer !== null) {
      window.clearTimeout(this.botTimer);
      this.botTimer = null;
    }
    if (!this.state || this.state.phase === 'finished') return;
    if (this.isOnline && this.mp.role !== 'host') return;
    const act = this.state.players[this.state.activeSeat];
    if (!act.isBot) return;

    this.botTimer = window.setTimeout(() => {
      if (!this.state || this.state.phase === 'finished') return;
      const cur = this.state.players[this.state.activeSeat];
      if (!cur.isBot) return;
      this.hostApply(choosePatchworkBotAction(this.state, cur));
    }, this.getDelayMs(Boolean(this.state.lastEvent?.got7x7)));
  }

  private dispatch(action: PatchworkAction) {
    if (this.isOnline && this.mp.role === 'guest') {
      this.mp.sendToHost({ type: 'ACTION_REQUEST', action });
      this.selectedChoice = null;
      this.render();
      return;
    }
    this.hostApply(action);
  }

  private hostApply(action: PatchworkAction) {
    if (!this.state) return;
    const res = applyPatchworkAction(this.state, action);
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

  private async ensureAuth(): Promise<boolean> {
    if (!isSupabaseConfigured()) {
      this.showToast('Supabase belum dihubungkan.', true);
      return false;
    }
    const user = await this.auth.verifyUser();
    if (!user) {
      this.showToast('Masuk akun di Hub / tab Online terlebih dahulu.', true);
      return false;
    }
    this.myPlayerId = user.id;
    this.myName = getDisplayNameFromUser(user);
    return true;
  }

  private startLocal() {
    this.isOnline = false;
    this.screen = 'game';
    this.lastEventId = 0;
    this.setState(createInitialPatchworkState([
      { ...this.localSeats[0], name: this.localSeats[0].name.trim() || 'Penjahit 1' },
      { ...this.localSeats[1], name: this.localSeats[1].name.trim() || 'Penjahit 2' },
    ]));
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
    if (this.mp.role !== 'host' || this.onlineLobby.length !== 2) return;
    const cfgs: [PatchworkPlayerConfig, PatchworkPlayerConfig] = [
      { ...this.onlineLobby[0] },
      { ...this.onlineLobby[1] },
    ];
    const st = createInitialPatchworkState(cfgs);
    this.isOnline = true;
    this.screen = 'game';
    this.lastEventId = 0;
    this.mp.broadcast({ type: 'START_GAME', state: st });
    this.syncOnlineLobby();
    this.setState(st);
  }

  // ==================== RENDER ====================
  private render() {
    const html = `
      ${this.screen === 'lobby' ? this.renderLobby() : this.renderGame()}
      ${this.popup && this.screen === 'game' ? this.renderPopup() : ''}
      ${this.showRules ? this.renderRules() : ''}
      ${this.toast ? `<div class="toast ${this.toast.isError ? 'error' : ''}">${escapeHtml(this.toast.text)}</div>` : ''}
    `;
    this.root.innerHTML = html;
    this.bindEvents();
  }

  private renderLobby(): string {
    return `
      <div class="lobby-wrap">
        <div class="lobby-hero">
          <div class="hero-badge">🎃 Duel Kain Spooky Ceria · 2 Pemain</div>
          <h1 class="hero-title">PATCHWORK</h1>
          <div class="hero-subtitle">Halloween Edition · by dechairu</div>
          <img src="/art/cover_patchwork.jpg" alt="Patchwork Halloween Edition" style="width:min(380px,90vw);border-radius:16px;border:3px solid #fde68a;box-shadow:0 12px 30px rgba(88,28,135,0.3);margin-top:8px" />
        </div>

        <div class="lobby-card">
          <div class="lobby-tabs">
            <button class="lobby-tab ${this.tab === 'local' ? 'active' : ''}" data-pw="tab" data-tab="local">🎮 Lokal + Bot AI</button>
            <button class="lobby-tab ${this.tab === 'host' ? 'active' : ''}" data-pw="tab" data-tab="host">🔒 Buat Room (2P)</button>
            <button class="lobby-tab ${this.tab === 'join' ? 'active' : ''}" data-pw="tab" data-tab="join">🔒 Gabung Room</button>
          </div>
          <div class="lobby-body">
            ${this.tab === 'local' ? this.renderLocalTab() : this.renderOnlineTab()}
            ${this.netMsg && this.tab !== 'local' ? `<div class="status-banner ${this.netError ? 'error' : ''}">${escapeHtml(this.netMsg)}</div>` : ''}
          </div>
        </div>

        <div class="lobby-footer-links">
          <button class="btn-icon" data-pw="hub">🏠 Katalog Game</button>
          <button class="btn-icon" data-pw="rules">📖 Panduan Main</button>
        </div>
      </div>
    `;
  }

  private renderLocalTab(): string {
    return `
      <p class="lobby-section-note">
        Jahit kain Halloween (labu, topi penyihir, kelelawar, hantu) ke papan <b>9×9</b>! Setiap petak kosong bernilai <b>−2 poin</b>, 👁️ <b>Mata Ajaib</b> bernilai <b>+1 poin</b>, dan kotak <b>7×7</b> pertama dapat bonus <b>+7 poin</b>.
      </p>
      <div class="seat-list">
        ${this.localSeats
          .map(
            (s, i) => `
          <div class="seat-row">
            <div class="seat-avatar" style="background:${s.avatarColor};cursor:default">${escapeHtml((s.name[0] || 'P').toUpperCase())}</div>
            <input class="seat-input" data-pw-name="${i}" value="${escapeHtml(s.name)}" maxlength="18" />
            <select class="field-select" data-pw-type="${i}">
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
        <button class="btn-gold" data-pw="start-local">Mulai Menjahit ▶</button>
      </div>
    `;
  }

  private renderOnlineTab(): string {
    if (!this.auth.user) {
      return `
        <div class="auth-gate">
          <div class="auth-lock-icon">🔒</div>
          <h3>Login Dulu untuk Online Multiplayer</h3>
          <p class="lobby-section-note" style="text-align:center">
            Masuk akun Supabase lewat halaman <b>Katalog</b> (tombol <i>Masuk / Daftar</i>) untuk membuat atau bergabung ke room Patchwork 2 pemain.
          </p>
          <button class="btn-gold" data-pw="hub">🏠 Buka Katalog & Login</button>
        </div>
      `;
    }

    if (this.tab === 'host') {
      if (!this.onlineCode || this.mp.role !== 'host') {
        return `
          <div class="transport-badge transport-supabase">🟢 Terhubung sebagai <b>${escapeHtml(this.myName)}</b> · Supabase Realtime</div>
          <p class="lobby-section-note">Buat room khusus <b>2 pemain</b> — bisa lawan teman atau tambah Bot AI.</p>
          <div style="display:flex;justify-content:flex-end">
            <button class="btn-gold" data-pw="create-room">Buat Room Patchwork ✨</button>
          </div>
        `;
      }
      return `
        <div class="room-code-box">
          <div>
            <div style="font-size:11px;font-weight:700;color:#78350f;text-transform:uppercase">Kode Room</div>
            <div class="room-code-val">${escapeHtml(this.onlineCode)}</div>
          </div>
          <button class="btn-danger btn-sm" data-pw="leave-room">Tutup Room</button>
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
          ${this.onlineLobby.length < 2 ? `<button class="btn-secondary btn-sm" data-pw="add-online-bot">+ Lawan Bot</button>` : '<span></span>'}
          <button class="btn-gold" data-pw="start-online" ${this.onlineLobby.length !== 2 ? 'disabled' : ''}>Mulai (2/2) ▶</button>
        </div>
      `;
    }

    if (this.mp.role === 'guest' && this.onlineLobby.length > 0) {
      return `
        <div class="room-code-box">
          <div><div style="font-size:11px;font-weight:700;color:#78350f">Room</div><div class="room-code-val">${escapeHtml(this.onlineCode)}</div></div>
          <button class="btn-danger btn-sm" data-pw="leave-room">Keluar</button>
        </div>
        <p class="lobby-section-note" style="text-align:center">Menunggu host memulai permainan...</p>
      `;
    }

    return `
      <div class="transport-badge transport-supabase">🟢 Terhubung sebagai <b>${escapeHtml(this.myName)}</b></div>
      <div class="form-grid">
        <label class="field-label">Kode Room Patchwork
          <input class="field-input" id="pw-join-code" value="${escapeHtml(this.joinCode)}" maxlength="8" placeholder="Contoh: A4K9P" style="text-transform:uppercase;letter-spacing:0.16em;font-weight:800" />
        </label>
        <div style="display:flex;justify-content:flex-end">
          <button class="btn-gold" data-pw="join-room">Gabung Room →</button>
        </div>
      </div>
    `;
  }

  private renderGame(): string {
    const s = this.state;
    if (!s) return '';
    const active = s.players[s.activeSeat];
    const viewer = this.getViewer()!;
    const opponent = s.players[1 - viewer.seatIndex];
    const myTurn = this.isMyTurn();
    const available = getAvailablePatches(s);
    const selectedPatch = this.selectedChoice !== null ? available.find((x) => x.choiceIndex === this.selectedChoice)?.patch ?? null : null;
    const isPlacingLeather = s.phase === 'placing-leather' && myTurn;
    const speedLabel = this.speedMode === 'slow' ? 'Lambat' : this.speedMode === 'normal' ? 'Normal' : 'Cepat';

    return `
      <div class="pw-shell">
        <header class="pw-hud">
          <div class="pw-hud-left">
            <button class="btn-icon btn-sm" data-pw="hub">🏠 Katalog</button>
            <span class="pw-brand">🎃 PATCHWORK: HALLOWEEN</span>
            <span class="hud-pill">${s.bonus7x7Available ? '🏅 Bonus 7×7 (+7) Tersedia' : '🏅 Bonus 7×7 Sudah Direbut'}</span>
            ${this.isOnline && this.onlineCode ? `<span class="hud-pill hud-room">Room ${escapeHtml(this.onlineCode)}</span>` : ''}
          </div>
          <div class="pw-hud-right">
            <button class="btn-icon btn-sm" data-pw="speed">⏱ ${speedLabel}</button>
            <button class="btn-icon btn-sm" data-pw="rules">📖 Aturan</button>
            <button class="btn-icon btn-sm" data-pw="leave-game">🚪 Keluar</button>
          </div>
        </header>

        <!-- Players Strip -->
        <section class="pw-players">
          ${s.players
            .map(
              (p) => `
            <div class="pw-pcard ${p.seatIndex === s.activeSeat ? 'active' : ''}">
              <div class="pw-pcard-top">
                <span style="display:inline-flex">${pumpkinPawnSvg(p.seatIndex === 0 ? '#f97316' : '#9333ea', p.seatIndex === 0 ? '#7c2d12' : '#3b0764', 28)}</span>
                <div class="pw-pcard-name">${escapeHtml(p.name)} ${p.isBot ? '🤖' : ''}</div>
                <div class="pw-pcard-score">${livePatchworkScore(p)} pts</div>
              </div>
              <div class="pw-pcard-stats">
                <span class="pw-stat-chip">${eyeballSvg(14)} ${p.buttons} mata</span>
                <span class="pw-stat-chip">📈 +${p.buttonIncomeTotal}/mata</span>
                <span class="pw-stat-chip">⏳ ${p.position}/53</span>
                <span class="pw-stat-chip">⬜ ${countEmptySquares(p.grid)} kosong</span>
                ${p.has7x7Bonus ? '<span class="pw-stat-chip" style="background:#fef9c3;border-color:#f59e0b">🏅 +7</span>' : ''}
              </div>
            </div>`,
            )
            .join('')}
        </section>

        <!-- TRUE 2-BOARD SIDE-BY-SIDE LAYOUT: Board 1 (Spiral Track) | Board 2 (9x9 Personal Puzzle) -->
        <section class="pw-main">
          <!-- BOARD 1: Spiral Time Track + 3 Next Patches -->
          <div class="pw-panel">
            <div class="pw-quilt-header">
              <div>
                <span class="pw-board-tag">Board 1 · Papan Jalur Bersama</span>
                <div class="pw-quilt-title">⏳ Jalur Spiral Waktu (0 – 53)</div>
              </div>
              <button class="btn-gold btn-sm" data-pw="advance" ${myTurn && s.phase === 'playing' ? '' : 'disabled'}>
                ⏩ Maju (+${Math.max(0, Math.min(TRACK_END, opponent.position + 1) - viewer.position)} mata)
              </button>
            </div>

            ${this.renderSpiralBoard(s, viewer)}

            <div class="pw-spool-bar">
              <span class="pw-spool-label">${gravestoneSvg(22)} 3 Kain Berikutnya (dari Nisan Netral)</span>
              <span style="font-size:11px;font-weight:700;color:#64748b">${s.ring.length} kain tersisa</span>
            </div>

            <div class="pw-market-list">
              ${available
                .map(({ choiceIndex, patch }) => {
                  const canAfford = viewer.buttons >= patch.buttonCost;
                  const isSel = this.selectedChoice === choiceIndex;
                  return `
                    <button class="pw-patch-card ${isSel ? 'selected' : ''}" data-pw="pick-patch" data-choice="${choiceIndex}" ${myTurn && s.phase === 'playing' && canAfford ? '' : 'disabled'}>
                      <span class="pw-patch-name">${escapeHtml(patch.name)}</span>
                      ${this.renderMiniShape(patch)}
                      <div class="pw-patch-costs">
                        <span class="pw-cost-btn">${eyeballSvg(13)} ${patch.buttonCost}</span>
                        <span class="pw-cost-time">⏳ ${patch.timeCost}</span>
                        ${patch.buttonIncome > 0 ? `<span class="pw-cost-inc">+${patch.buttonIncome}</span>` : ''}
                      </div>
                    </button>
                  `;
                })
                .join('')}
            </div>

            <div style="font-size:10.5px;font-weight:700;color:#64748b;margin-top:4px">Antrean berikutnya:</div>
            <div class="pw-upcoming">
              ${Array.from({ length: Math.min(6, Math.max(0, s.ring.length - 3)) })
                .map((_, idx) => {
                  const p = s.ring[(s.spoolIndex + 3 + idx) % s.ring.length];
                  return `<div class="pw-up-chip"><span>${escapeHtml(p.name)}</span><span>${eyeballSvg(11)}${p.buttonCost} ⏳${p.timeCost}</span></div>`;
                })
                .join('')}
            </div>
          </div>

          <!-- BOARD 2: Personal 9x9 Quilt Puzzle Board -->
          <div class="pw-panel ${viewer.seatIndex === 1 ? 'pw-panel-p2' : ''}">
            <div class="pw-quilt-header">
              <div>
                <span class="pw-board-tag orange">Board 2 · Papan Puzzle Pribadi</span>
                <div class="pw-quilt-title">🧵 Papan ${escapeHtml(viewer.name)} (9×9)</div>
              </div>
              <div class="pw-quilt-tools">
                ${viewer.has7x7Bonus ? '<span class="pw-target-pill">🏅 Bonus 7×7 (+7)!</span>' : `<span class="pw-target-pill">⬜ ${countEmptySquares(viewer.grid)} kosong</span>`}
                ${
                  selectedPatch
                    ? `
                      <button class="btn-secondary btn-sm" data-pw="rotate">↻ Putar (R)</button>
                      <button class="btn-secondary btn-sm" data-pw="flip">⇄ Balik (F)</button>
                      <button class="btn-danger btn-sm" data-pw="cancel-sel">Batal</button>
                    `
                    : ''
                }
              </div>
            </div>

            ${
              isPlacingLeather
                ? `<div class="pw-leather-banner">${goldenPumpkinSvg(18)} Kamu dapat <b>Tambalan Labu Emas 1×1</b>! Klik petak kosong di papanmu (${viewer.pendingLeathers} tersisa).</div>`
                : selectedPatch
                  ? `<div class="status-banner" style="margin:0 0 8px">Arahkan & klik petak di papan untuk menjahit <b>${escapeHtml(selectedPatch.name)}</b> (<b>R</b> putar · <b>F</b> balik).</div>`
                  : `<p class="lobby-section-note" style="margin:0 0 8px">${myTurn && s.phase === 'playing' ? 'Pilih salah satu kain di Board 1 lalu klik papan ini, atau klik <b>Maju</b>.' : `Menunggu <b>${escapeHtml(active.name)}</b> melangkah...`}</p>`
            }

            ${this.renderQuiltGrid(viewer, selectedPatch, isPlacingLeather, false)}

            <div class="pw-opponent-box">
              <span>${pumpkinPawnSvg(opponent.seatIndex === 0 ? '#f97316' : '#9333ea', opponent.seatIndex === 0 ? '#7c2d12' : '#3b0764', 18)} Papan Lawan: <b>${escapeHtml(opponent.name)}</b> (${countEmptySquares(opponent.grid)} petak kosong)</span>
              ${this.renderQuiltGrid(opponent, null, false, true)}
            </div>

            <div style="margin-top:10px;border-top:1px dashed rgba(88,28,135,0.2);padding-top:8px">
              <div style="font-size:10.5px;font-weight:800;color:#6d28d9;margin-bottom:5px;text-transform:uppercase">Riwayat Terakhir</div>
              <div style="display:flex;flex-direction:column;gap:4px;max-height:130px;overflow-y:auto">
                ${s.log
                  .slice(0, 6)
                  .map(
                    (l) =>
                      `<div class="log-item"><b style="color:${l.playerColor}">${escapeHtml(l.playerName)}</b> ${escapeHtml(l.text)}</div>`,
                  )
                  .join('')}
              </div>
            </div>
          </div>
        </section>

        ${s.phase === 'finished' && s.scores ? this.renderEndModal() : ''}
      </div>
    `;
  }

  private getPreviewLandingPos(s: PatchworkState, viewer: PatchworkPlayerState): number | null {
    if (s.phase !== 'playing' || !this.isMyTurn()) return null;
    if (this.hoverAdvance) {
      const opp = s.players[1 - viewer.seatIndex];
      return Math.min(TRACK_END, opp.position + 1);
    }
    const ch = this.hoveredChoice ?? this.selectedChoice;
    if (ch !== null) {
      const p = getAvailablePatches(s).find((x) => x.choiceIndex === ch)?.patch;
      if (p) return Math.min(TRACK_END, viewer.position + p.timeCost);
    }
    return null;
  }

  private renderSpiralBoard(s: PatchworkState, viewer: PatchworkPlayerState): string {
    const landingPos = this.getPreviewLandingPos(s, viewer);
    const swatches = ['#fde68a', '#fed7aa', '#ede9fe', '#d9f99d', '#fbcfe8'];

    // Smooth rope path connecting cell centers 0 -> 53
    const pathD = SPIRAL_CELLS.map((c, idx) => `${idx === 0 ? 'M' : 'L'}${c.cx.toFixed(1)},${c.cy.toFixed(1)}`).join(' ');

    const rects = SPIRAL_CELLS.map((cell) => {
      if (cell.isPool) {
        const isLanding = landingPos === 53;
        return `
          <g>
            <rect x="${cell.x + 2}" y="${cell.y + 2}" width="${cell.w - 4}" height="${cell.h - 4}" rx="14" fill="url(#pwPoolGrad)" stroke="${isLanding ? '#4ade80' : '#fde047'}" stroke-width="${isLanding ? 4 : 3}"/>
            <circle cx="${cell.cx}" cy="${cell.cy}" r="54" fill="none" stroke="rgba(165,180,252,0.22)" stroke-width="2" stroke-dasharray="6 5"/>
            <circle cx="${cell.cx}" cy="${cell.cy}" r="39" fill="none" stroke="rgba(253,224,71,0.2)" stroke-width="1.5"/>
            <g opacity="0.92">
              <circle cx="${cell.cx - 32}" cy="${cell.cy - 26}" r="11" fill="#f8fafc" stroke="#334155" stroke-width="1.2"/>
              <circle cx="${cell.cx - 32}" cy="${cell.cy - 26}" r="5.5" fill="#4f46e5"/>
              <circle cx="${cell.cx - 32}" cy="${cell.cy - 26}" r="2.8" fill="#0f172a"/>
              <circle cx="${cell.cx - 34}" cy="${cell.cy - 28}" r="1.4" fill="#fff"/>
            </g>
            <g opacity="0.9">
              <circle cx="${cell.cx + 34}" cy="${cell.cy + 22}" r="10.5" fill="#f8fafc" stroke="#334155" stroke-width="1.2"/>
              <circle cx="${cell.cx + 34}" cy="${cell.cy + 22}" r="5.2" fill="#6366f1"/>
              <circle cx="${cell.cx + 34}" cy="${cell.cy + 22}" r="2.5" fill="#0f172a"/>
              <circle cx="${cell.cx + 32}" cy="${cell.cy + 20}" r="1.3" fill="#fff"/>
            </g>
            <g opacity="0.86">
              <circle cx="${cell.cx - 24}" cy="${cell.cy + 36}" r="8.5" fill="#f8fafc" stroke="#334155" stroke-width="1"/>
              <circle cx="${cell.cx - 24}" cy="${cell.cy + 36}" r="4.2" fill="#312e81"/>
              <circle cx="${cell.cx - 25.5}" cy="${cell.cy + 34.5}" r="1.1" fill="#fff"/>
            </g>
            <text x="${cell.cx}" y="${cell.cy - 2}" text-anchor="middle" font-family="Cinzel, serif" font-size="16" font-weight="800" fill="#fef08a">FINISH</text>
            <text x="${cell.cx}" y="${cell.cy + 14}" text-anchor="middle" font-family="sans-serif" font-size="10.5" font-weight="800" fill="#e0e7ff" letter-spacing="1.2">PETAK 53</text>
          </g>
        `;
      }

      const isInc = BUTTON_TRIGGERS.includes(cell.pos);
      const isLth = s.leatherTriggers.includes(cell.pos);
      const isLanding = landingPos === cell.pos;
      const inRange =
        landingPos !== null && cell.pos > viewer.position && cell.pos <= landingPos;
      const bg = cell.pos === 0 ? '#fde047' : isLth ? '#fdba74' : isInc ? '#ddd6fe' : swatches[cell.pos % swatches.length];
      const stroke = isLanding ? '#10b981' : inRange ? '#f97316' : isLth ? '#9a3412' : isInc ? '#6d28d9' : '#9333ea';

      return `
        <g>
          <rect x="${cell.x + 1.8}" y="${cell.y + 1.8}" width="${cell.w - 3.6}" height="${cell.h - 3.6}" rx="7" fill="${bg}" stroke="${stroke}" stroke-width="${isLanding ? 3.2 : isInc || isLth ? 2.1 : 1.15}"/>
          <rect x="${cell.x + 4.5}" y="${cell.y + 4.5}" width="${cell.w - 9}" height="${cell.h - 9}" rx="4.5" fill="none" stroke="rgba(255,255,255,0.62)" stroke-width="1" stroke-dasharray="3 2"/>
          <text x="${cell.x + 6}" y="${cell.y + 12.5}" font-family="sans-serif" font-size="8.5" font-weight="800" fill="#4c1d95" opacity="0.78">${cell.pos}</text>
          ${isInc ? `<g transform="translate(${cell.cx - 9}, ${cell.cy - 6.5})"><circle cx="9" cy="9" r="8.2" fill="#fff" stroke="#334155" stroke-width="1.2"/><circle cx="9" cy="9" r="4.4" fill="#4f46e5"/><circle cx="9" cy="9" r="2.3" fill="#0f172a"/><circle cx="7.4" cy="7.4" r="1.3" fill="#fff"/></g>` : ''}
          ${isLth ? `<g transform="translate(${cell.cx - 9}, ${cell.cy - 6.5})"><ellipse cx="9" cy="10" rx="8" ry="6.8" fill="#fbbf24" stroke="#92400e" stroke-width="1.4"/><ellipse cx="6.2" cy="10" rx="1.6" ry="1.8" fill="#92400e" opacity="0.45"/><line x1="9" y1="3.4" x2="10.8" y2="1" stroke="#78350f" stroke-width="2.2" stroke-linecap="round"/></g>` : ''}
          ${cell.pos === 0 ? `<text x="${cell.cx}" y="${cell.y + cell.h - 6}" text-anchor="middle" font-family="sans-serif" font-size="7" font-weight="800" fill="#78350f">START</text>` : ''}
          ${isLanding ? `<rect class="pw-target-pulse" x="${cell.x + 1.5}" y="${cell.y + 1.5}" width="${cell.w - 3}" height="${cell.h - 3}" rx="7" fill="rgba(16,185,129,0.28)" stroke="#059669" stroke-width="2.8"/>` : ''}
        </g>
      `;
    }).join('');

    const tokens = [...s.players]
      .sort((a, b) => (a.seatIndex === s.topSeat ? 1 : b.seatIndex === s.topSeat ? -1 : 0))
      .map((p) => {
        const cell = SPIRAL_CELLS.find((c) => c.pos === p.position) ?? SPIRAL_CELLS[0];
        const shared = s.players[0].position === s.players[1].position;
        const ox = shared ? (p.seatIndex === 0 ? -9 : 9) : 0;
        const oy = shared ? (p.seatIndex === s.topSeat ? -7 : 7) : 2;
        const fill = p.seatIndex === 0 ? '#f97316' : '#9333ea';
        const stroke = p.seatIndex === 0 ? '#7c2d12' : '#3b0764';
        const scale = shared && p.seatIndex === s.topSeat ? 1.12 : 1.0;
        return `
          <g transform="translate(${cell.cx + ox}, ${cell.cy + oy}) scale(${scale})" filter="url(#pwTokSh)">
            <ellipse cx="0" cy="10" rx="10.5" ry="3.8" fill="rgba(15,23,42,0.34)"/>
            <path d="M0,-8 C0,-12 3.2,-12 3.6,-9" stroke="#451a03" stroke-width="2.4" fill="none" stroke-linecap="round"/>
            <ellipse cx="-4.6" cy="1" rx="5.8" ry="7.2" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>
            <ellipse cx="4.6" cy="1" rx="5.8" ry="7.2" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>
            <ellipse cx="0" cy="1.2" rx="5.4" ry="7.6" fill="${fill}" stroke="${stroke}" stroke-width="1.6"/>
            <polygon points="-4,-1 -1.5,0.6 -4,1.6" fill="#fef08a"/>
            <polygon points="4,-1 1.5,0.6 4,1.6" fill="#fef08a"/>
            <path d="M-3.5,4 Q0,6.5 3.5,4" stroke="#fef08a" stroke-width="1.6" fill="none" stroke-linecap="round"/>
          </g>
        `;
      })
      .join('');

    return `
      <div class="pw-spiral-wrap">
        <svg class="pw-spiral-svg" viewBox="0 0 416 426" role="img" aria-label="Papan Jalur Waktu Spiral 0 sampai 53">
          <defs>
            <linearGradient id="pwBoardBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#3b0764"/>
              <stop offset="50%" stop-color="#581c87"/>
              <stop offset="100%" stop-color="#7c2d12"/>
            </linearGradient>
            <radialGradient id="pwPoolGrad" cx="50%" cy="42%" r="65%">
              <stop offset="0%" stop-color="#4338ca"/>
              <stop offset="60%" stop-color="#1e1b4b"/>
              <stop offset="100%" stop-color="#020617"/>
            </radialGradient>
            <filter id="pwTokSh" x="-40%" y="-40%" width="180%" height="180%">
              <feDropShadow dx="0" dy="3" stdDeviation="2.5" flood-color="#000" flood-opacity="0.45"/>
            </filter>
          </defs>
          <rect width="416" height="426" fill="url(#pwBoardBg)"/>
          <rect x="10" y="10" width="396" height="396" rx="14" fill="none" stroke="#fde047" stroke-width="1.5" stroke-dasharray="6 4" opacity="0.55"/>
          ${rects}
          <path d="${pathD}" fill="none" stroke="rgba(109,40,217,0.18)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          ${tokens}
          <text x="208" y="418" text-anchor="middle" font-family="Cinzel, serif" font-size="10.5" font-weight="800" fill="#fde68a" letter-spacing="3.2">PATCHWORK · HALLOWEEN EDITION</text>
        </svg>
      </div>
    `;
  }

  private renderQuiltGrid(
    player: PatchworkPlayerState,
    selectedPatch: PatchDef | null,
    isLeatherMode: boolean,
    mini: boolean,
  ): string {
    const previewSet = new Map<string, 'ok' | 'bad'>();
    if (!mini && selectedPatch && this.hoverCell) {
      const cells = transformCells(selectedPatch.cells, this.rotation, this.flipped);
      const valid = canPlaceCells(player.grid, cells, this.hoverCell[0], this.hoverCell[1]);
      for (const [dr, dc] of cells) {
        const r = this.hoverCell[0] + dr;
        const c = this.hoverCell[1] + dc;
        if (r >= 0 && c >= 0 && r < GRID_SIZE && c < GRID_SIZE) {
          previewSet.set(`${r},${c}`, valid ? 'ok' : 'bad');
        }
      }
    }

    const cellsHtml: string[] = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const g = player.grid[r][c];
        const prev = previewSet.get(`${r},${c}`);

        // Compute merged outer-edge seams so each sewn polyomino looks like ONE solid piece!
        const seamCls: string[] = [];
        if (g) {
          const sameT = r > 0 && player.grid[r - 1][c]?.patchId === g.patchId;
          const sameB = r < GRID_SIZE - 1 && player.grid[r + 1][c]?.patchId === g.patchId;
          const sameL = c > 0 && player.grid[r][c - 1]?.patchId === g.patchId;
          const sameR = c < GRID_SIZE - 1 && player.grid[r][c + 1]?.patchId === g.patchId;
          if (!sameT) seamCls.push('seam-t');
          if (!sameB) seamCls.push('seam-b');
          if (!sameL) seamCls.push('seam-l');
          if (!sameR) seamCls.push('seam-r');
          if (!sameT && !sameL) seamCls.push('rad-tl');
          if (!sameT && !sameR) seamCls.push('rad-tr');
          if (!sameB && !sameL) seamCls.push('rad-bl');
          if (!sameB && !sameR) seamCls.push('rad-br');
        }

        const cls = [
          'pw-sq',
          g ? `filled fab-${g.pattern}${g.isLeather ? ' leather-sq' : ''}` : '',
          ...seamCls,
          !mini && (selectedPatch || isLeatherMode) ? 'interactive' : '',
          !mini && isLeatherMode && !g ? 'leather-target' : '',
          prev === 'ok' ? 'preview-ok' : prev === 'bad' ? 'preview-bad' : '',
        ]
          .filter(Boolean)
          .join(' ');
        const style = g ? `style="background-color:${g.color}"` : '';
        const inner = g?.isLeather ? (mini ? '' : goldenPumpkinSvg(16)) : '';
        if (mini) {
          cellsHtml.push(`<div class="${cls}" ${style}>${inner}</div>`);
        } else {
          cellsHtml.push(`<button class="${cls}" ${style} data-pw-cell="${r},${c}" aria-label="Baris ${r + 1} Kolom ${c + 1}">${inner}</button>`);
        }
      }
    }
    const themeClass = player.seatIndex === 0 ? 'pw-grid-p1' : 'pw-grid-p2';
    const frameClass = player.seatIndex === 0 ? 'pw-quilt-frame-p1' : 'pw-quilt-frame-p2';
    if (mini) {
      return `<div class="pw-grid ${themeClass} pw-grid-mini">${cellsHtml.join('')}</div>`;
    }
    return `
      <div class="pw-quilt-frame ${frameClass}">
        <div class="pw-grid-coords-top">${['A','B','C','D','E','F','G','H','I'].map((l) => `<span>${l}</span>`).join('')}</div>
        <div class="pw-grid ${themeClass}">${cellsHtml.join('')}</div>
      </div>
    `;
  }

  private renderMiniShape(patch: PatchDef): string {
    const { rows, cols } = getShapeBounds(patch.cells);
    const set = new Set(patch.cells.map(([r, c]) => `${r},${c}`));
    const items: string[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (set.has(`${r},${c}`)) {
          const sameT = set.has(`${r - 1},${c}`);
          const sameB = set.has(`${r + 1},${c}`);
          const sameL = set.has(`${r},${c - 1}`);
          const sameR = set.has(`${r},${c + 1}`);
          const sCls = [
            !sameT ? 'seam-t' : '',
            !sameB ? 'seam-b' : '',
            !sameL ? 'seam-l' : '',
            !sameR ? 'seam-r' : '',
            !sameT && !sameL ? 'rad-tl' : '',
            !sameT && !sameR ? 'rad-tr' : '',
            !sameB && !sameL ? 'rad-bl' : '',
            !sameB && !sameR ? 'rad-br' : '',
          ]
            .filter(Boolean)
            .join(' ');
          items.push(`<span class="pw-mini-sq fab-${patch.pattern} ${sCls}" style="background-color:${patch.color}"></span>`);
        } else {
          items.push(`<span class="pw-mini-empty"></span>`);
        }
      }
    }
    return `<div class="pw-mini-shape" style="grid-template-columns:repeat(${cols}, 17px)">${items.join('')}</div>`;
  }

  private renderPopup(): string {
    if (!this.popup) return '';
    const { event, ms } = this.popup;
    return `
      <div class="action-popup action-popup-${event.kind === 'buy' ? 'produce' : event.kind === 'leather' ? 'upgrade' : 'trade'}" data-pw="dismiss-popup">
        <div class="ap-head">
          <div class="ap-avatar" style="background:${event.playerColor}">${escapeHtml((event.playerName[0] || 'P').toUpperCase())}</div>
          <div class="ap-who">
            <span class="ap-name">${escapeHtml(event.playerName)} ${event.isBot ? '<small class="ap-bot-tag">BOT</small>' : ''}</span>
            <span class="ap-badge">${escapeHtml(event.badge)}</span>
          </div>
          <span class="ap-close">✕</span>
        </div>
        <div class="ap-detail">
          ${event.patchName ? `<span class="ap-card-name">“${escapeHtml(event.patchName)}”</span>` : ''}
          <div style="font-size:13px;font-weight:700;color:#334155">
            ${event.kind === 'advance' ? `Maju <b>${event.steps}</b> langkah · <b>+${event.buttonsDelta}</b> Mata Ajaib` : ''}
            ${event.kind === 'buy' ? `Bayar <b>${Math.abs(event.buttonsDelta ?? 0)}</b> Mata · Maju <b>${event.steps}</b> waktu` : ''}
            ${event.kind === 'leather' ? `Menutup 1 petak kosong di papan!` : ''}
          </div>
          ${event.incomeGained ? `<span class="ap-tag-bonus">👁️ Pendapatan +${event.incomeGained} Mata Ajaib!</span>` : ''}
          ${event.leathersGained ? `<span class="ap-tag-pay">🪦 +${event.leathersGained} Tambalan Nisan!</span>` : ''}
          ${event.got7x7 ? `<span class="ap-final-alert">🏅 Bonus Kotak 7×7 (+7 poin)!</span>` : ''}
        </div>
        <div class="ap-timer-bar" style="animation-duration:${ms}ms"></div>
      </div>
    `;
  }

  private renderEndModal(): string {
    const s = this.state!;
    const scores = s.scores!;
    return `
      <div class="modal-backdrop">
        <div class="modal-card">
          <div style="text-align:center">
            <div style="font-size:38px">🏆</div>
            <h2>${escapeHtml(scores[0].name)} Menang!</h2>
            <p class="modal-sub">Skor akhir = Mata Ajaib + Bonus 7×7 − (Petak Kosong × 2)</p>
          </div>
          <div class="podium-list">
            ${scores
              .map(
                (sc) => `
              <div class="podium-row rank-${sc.rank}">
                <div class="podium-rank">${sc.rank === 1 ? '🥇' : '🥈'}</div>
                <div class="podium-info">
                  <div class="podium-name">${escapeHtml(sc.name)} ${sc.isBot ? '🤖' : ''}</div>
                  <div class="podium-break">Mata: +${sc.buttons} · Bonus 7×7: +${sc.bonus7x7} · Kosong (${sc.emptySquares}): −${sc.emptyPenalty}</div>
                </div>
                <div class="podium-total">${sc.total}</div>
              </div>`,
              )
              .join('')}
          </div>
          <div class="modal-actions">
            <button class="btn-secondary" data-pw="leave-game">Kembali ke Lobi</button>
            <button class="btn-gold" data-pw="restart">🔄 Main Lagi</button>
          </div>
        </div>
      </div>
    `;
  }

  private renderRules(): string {
    return `
      <div class="modal-backdrop" data-pw="close-rules">
        <div class="modal-card">
          <h2>🎃 Panduan Patchwork: Halloween Edition</h2>
          <div class="rules-list">
            <div class="rule-box"><b>Urutan Giliran:</b> Pemain dengan token waktu <b>paling belakang</b> selalu bermain duluan (bisa main beberapa kali berturut-turut!). Jika posisi sama, token yang <b>di atas</b> main duluan.</div>
            <div class="rule-box"><b>Aksi 1 — Maju & Ambil Mata:</b> Loncat tepat ke 1 petak di depan lawan. Dapat <b>1 Koin Mata per petak</b> yang dilewati.</div>
            <div class="rule-box"><b>Aksi 2 — Jahit Kain:</b> Pilih 1 dari <b>3 kain</b> berikutnya, bayar biaya Mata Ajaib, putar (<b>R</b>) / balik (<b>F</b>), lalu pasang di papan 9×9 tanpa menumpuk. Maju sesuai biaya waktu.</div>
            <div class="rule-box"><b>Pendapatan & Tambalan Nisan:</b> Saat melewati <b>👁️</b>, dapat Mata sebanyak total ikon mata di papanmu. Saat melewati <b>🪦</b> pertama kali, langsung dapat Tambalan Nisan 1×1 gratis.</div>
            <div class="rule-box"><b>Skor Akhir:</b> Setelah keduanya sampai di petak 53: <b>Mata Ajaib + Bonus 7×7 (+7) − (Petak Kosong × 2)</b>.</div>
          </div>
          <div class="modal-actions"><button class="btn-gold" data-pw="close-rules">Mengerti!</button></div>
        </div>
      </div>
    `;
  }

  // ==================== EVENTS ====================
  private bindEvents() {
    this.root.querySelectorAll<HTMLInputElement>('[data-pw-name]').forEach((el) => {
      el.addEventListener('input', () => {
        this.localSeats[Number(el.dataset.pwName)].name = el.value;
      });
    });
    this.root.querySelectorAll<HTMLSelectElement>('[data-pw-type]').forEach((el) => {
      el.addEventListener('change', () => {
        const idx = Number(el.dataset.pwType);
        if (el.value === 'human') this.localSeats[idx].isBot = false;
        else {
          this.localSeats[idx].isBot = true;
          this.localSeats[idx].botDifficulty = el.value.replace('bot-', '') as BotDifficulty;
        }
        this.render();
      });
    });
    const jc = this.root.querySelector<HTMLInputElement>('#pw-join-code');
    jc?.addEventListener('input', () => (this.joinCode = jc.value.toUpperCase()));

    // Click buttons
    this.root.querySelectorAll<HTMLElement>('[data-pw]').forEach((el) => {
      el.addEventListener('click', (e) => {
        const act = el.dataset.pw;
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
          case 'add-online-bot':
            if (this.onlineLobby.length < 2) {
              this.onlineLobby.push({
                id: `pw-bot-${Date.now()}`,
                name: 'Bot Benang',
                isHost: false,
                isBot: true,
                botDifficulty: 'normal',
                avatarColor: '#7dd3fc',
                connected: true,
              });
              this.syncOnlineLobby();
              this.render();
            }
            return;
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
          case 'restart':
            if (this.state) {
              const cfgs: [PatchworkPlayerConfig, PatchworkPlayerConfig] = [
                { ...this.state.players[0] },
                { ...this.state.players[1] },
              ];
              const next = createInitialPatchworkState(cfgs);
              this.lastEventId = 0;
              this.setState(next);
              if (this.isOnline && this.mp.role === 'host') this.mp.broadcast({ type: 'STATE_SYNC', state: next });
            }
            return;
          case 'pick-patch':
            this.selectedChoice = Number(el.dataset.choice) as 0 | 1 | 2;
            this.rotation = 0;
            this.flipped = false;
            this.hoverCell = null;
            this.render();
            return;
          case 'rotate':
            this.rotation = ((this.rotation + 1) % 4) as 0 | 1 | 2 | 3;
            this.render();
            return;
          case 'flip':
            this.flipped = !this.flipped;
            this.render();
            return;
          case 'cancel-sel':
            this.selectedChoice = null;
            this.hoverCell = null;
            this.render();
            return;
          case 'advance': {
            const viewer = this.getViewer();
            if (viewer && this.isMyTurn()) this.dispatch({ type: 'ADVANCE', playerId: viewer.id });
            return;
          }
        }
      });
    });

    // Highlight exact landing space on Spiral Board when hovering patch cards or Advance button
    this.root.querySelectorAll<HTMLElement>('[data-pw="pick-patch"]').forEach((card) => {
      const idx = Number(card.dataset.choice) as 0 | 1 | 2;
      card.addEventListener('mouseenter', () => {
        if (this.hoveredChoice !== idx) {
          this.hoveredChoice = idx;
          this.refreshSpiralPreview();
        }
      });
      card.addEventListener('mouseleave', () => {
        if (this.hoveredChoice === idx) {
          this.hoveredChoice = null;
          this.refreshSpiralPreview();
        }
      });
    });

    const advBtn = this.root.querySelector<HTMLElement>('[data-pw="advance"]');
    advBtn?.addEventListener('mouseenter', () => {
      this.hoverAdvance = true;
      this.refreshSpiralPreview();
    });
    advBtn?.addEventListener('mouseleave', () => {
      this.hoverAdvance = false;
      this.refreshSpiralPreview();
    });

    // Quilt cell hover & click
    this.root.querySelectorAll<HTMLButtonElement>('[data-pw-cell]').forEach((btn) => {
      const [r, c] = btn.dataset.pwCell!.split(',').map(Number);
      btn.addEventListener('mouseenter', () => {
        if (this.selectedChoice === null) return;
        if (this.hoverCell && this.hoverCell[0] === r && this.hoverCell[1] === c) return;
        this.hoverCell = [r, c];
        this.updatePreviewClasses();
      });
      btn.addEventListener('click', () => {
        const viewer = this.getViewer();
        if (!viewer || !this.state || !this.isMyTurn()) return;
        if (this.state.phase === 'placing-leather') {
          this.dispatch({ type: 'PLACE_LEATHER', playerId: viewer.id, row: r, col: c });
        } else if (this.selectedChoice !== null) {
          this.dispatch({
            type: 'BUY_PATCH',
            playerId: viewer.id,
            choiceIndex: this.selectedChoice,
            rotation: this.rotation,
            flipped: this.flipped,
            row: r,
            col: c,
          });
        }
      });
    });
  }

  private updatePreviewClasses() {
    if (!this.state || this.selectedChoice === null) return;
    const viewer = this.getViewer();
    if (!viewer) return;
    const patch = getAvailablePatches(this.state).find((x) => x.choiceIndex === this.selectedChoice)?.patch;
    if (!patch) return;

    this.root.querySelectorAll<HTMLElement>('[data-pw-cell]').forEach((el) => {
      el.classList.remove('preview-ok', 'preview-bad');
    });
    if (!this.hoverCell) return;

    const cells = transformCells(patch.cells, this.rotation, this.flipped);
    const valid = canPlaceCells(viewer.grid, cells, this.hoverCell[0], this.hoverCell[1]);
    for (const [dr, dc] of cells) {
      const nr = this.hoverCell[0] + dr;
      const nc = this.hoverCell[1] + dc;
      if (nr >= 0 && nc >= 0 && nr < GRID_SIZE && nc < GRID_SIZE) {
        const el = this.root.querySelector(`[data-pw-cell="${nr},${nc}"]`);
        el?.classList.add(valid ? 'preview-ok' : 'preview-bad');
      }
    }
  }

  private refreshSpiralPreview() {
    if (!this.state) return;
    const viewer = this.getViewer();
    if (!viewer) return;
    const oldWrap = this.root.querySelector('.pw-spiral-wrap');
    if (!oldWrap) return;
    const tmp = document.createElement('div');
    tmp.innerHTML = this.renderSpiralBoard(this.state, viewer);
    const fresh = tmp.firstElementChild;
    if (fresh) oldWrap.replaceWith(fresh);
  }
}
