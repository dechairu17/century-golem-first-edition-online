import {
  BRAND_AUTHOR,
  BRAND_NAME,
  GAME_CATALOG,
  GITHUB_REPO_URL,
} from '../core/registry';
import type { GameCategory } from '../core/types';
import { getDisplayNameFromUser, type AuthService } from '../auth/auth';
import { isSupabaseConfigured } from '../lib/supabase';

type HubFilter = 'Semua' | 'Tersedia' | 'Segera Hadir' | GameCategory;

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export class HubView {
  private root: HTMLElement;
  private auth: AuthService;
  private onOpenGame: (gameId: string, initialTab?: 'local' | 'host' | 'join') => void;
  private activeFilter: HubFilter = 'Semua';
  private showAuthModal = false;
  private authMode: 'login' | 'signup' = 'login';
  private authName = '';
  private authEmail = '';
  private authPassword = '';
  private authMsg = '';
  private authMsgError = false;
  private authBusy = false;

  constructor(
    root: HTMLElement,
    auth: AuthService,
    onOpenGame: (gameId: string, initialTab?: 'local' | 'host' | 'join') => void,
  ) {
    this.root = root;
    this.auth = auth;
    this.onOpenGame = onOpenGame;
  }

  public render() {
    const filters: HubFilter[] = ['Semua', 'Tersedia', 'Segera Hadir', 'Strategi', 'Kartu & Engine', 'Keluarga'];
    const filtered = GAME_CATALOG.filter((g) => {
      if (this.activeFilter === 'Semua') return true;
      if (this.activeFilter === 'Tersedia') return g.status === 'live';
      if (this.activeFilter === 'Segera Hadir') return g.status === 'coming-soon';
      return g.categories.includes(this.activeFilter);
    });
    const liveCount = GAME_CATALOG.filter((g) => g.status === 'live').length;
    const user = this.auth.user;
    const userName = user ? getDisplayNameFromUser(user) : '';

    this.root.innerHTML = `
      <div class="hub-page">
        <nav class="hub-nav">
          <div class="hub-brand" data-hub-action="top">
            <div class="hub-brand-mark">
              <svg width="22" height="22" viewBox="0 0 32 32" aria-hidden="true">
                <polygon points="16,2 28,11 24,28 8,28 4,11" fill="#ffffff" stroke="#1e1b4b" stroke-width="1.8" stroke-linejoin="round"/>
                <polygon points="16,2 28,11 16,15 4,11" fill="#fef08a"/>
                <polygon points="16,15 28,11 24,28" fill="#38bdf8"/>
                <polygon points="16,15 24,28 8,28" fill="#f472b6"/>
              </svg>
            </div>
            <div class="hub-brand-text">
              <span class="hub-brand-title">${BRAND_NAME}</span>
              <span class="hub-brand-sub">by ${BRAND_AUTHOR}</span>
            </div>
          </div>

          <div class="hub-nav-links">
            <button class="hub-nav-btn" data-hub-action="scroll" data-target="hub-katalog">🎲 Katalog</button>
            <button class="hub-nav-btn" data-hub-action="scroll" data-target="hub-tentang">✨ Portofolio</button>
            <a class="hub-nav-btn" href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
            ${
              user
                ? `<div class="hub-user-chip">
                    <span>👤 ${escapeHtml(userName)}</span>
                    <button class="hub-user-out" data-hub-action="signout">Keluar</button>
                  </div>`
                : isSupabaseConfigured()
                  ? `<button class="hub-nav-btn hub-nav-cta" data-hub-action="open-auth">Masuk / Daftar</button>`
                  : `<button class="hub-nav-btn hub-nav-cta" data-hub-action="play-game" data-game="century-golem" data-tab="local">Main Sekarang</button>`
            }
          </div>
        </nav>

        <main class="hub-container">
          <!-- Hero -->
          <section class="hub-hero">
            <div class="hub-hero-badge">🎮 Digital Tabletop Hub · Portofolio</div>
            <h1 class="hub-hero-title">${BRAND_NAME.toUpperCase()}</h1>
            <div class="hub-hero-by">by ${BRAND_AUTHOR}</div>
            <p class="hub-hero-desc">
              Koleksi boardgame klasik versi web dalam satu platform terpadu — dilengkapi <b>Bot AI pintar</b>,
              mode <b>Lokal / Pass-and-Play</b>, serta <b>Mabar Online Real-Time</b> dengan satu akun login langsung dari browser HP maupun laptop.
            </p>
            <div class="hub-hero-stats">
              <span class="hub-stat-pill">🟢 ${liveCount} Game Aktif</span>
              <span class="hub-stat-pill">👥 Solo – 5 Pemain</span>
              <span class="hub-stat-pill">🤖 Bot AI & Online Room</span>
              <span class="hub-stat-pill">🎨 Ilustrasi AI Orisinal</span>
            </div>
            <div class="hub-hero-actions">
              <button class="hub-btn-primary" data-hub-action="play-game" data-game="arena-semut" data-tab="local">
                ▶ Main Arena Semut
              </button>
              <button class="hub-btn-secondary" data-hub-action="play-game" data-game="century-golem" data-tab="local">
                💎 Century: Golem
              </button>
            </div>
          </section>

          <!-- Catalog -->
          <section class="hub-section" id="hub-katalog">
            <div class="hub-section-head">
              <div>
                <h2 class="hub-section-title">🎲 Katalog Game</h2>
                <p class="hub-section-sub">Pilih boardgame yang ingin dimainkan bersama teman atau Bot AI.</p>
              </div>
              <div class="hub-filters">
                ${filters
                  .map(
                    (f) =>
                      `<button class="hub-filter-pill ${this.activeFilter === f ? 'active' : ''}" data-hub-action="filter" data-filter="${f}">${f}</button>`,
                  )
                  .join('')}
              </div>
            </div>

            <div class="hub-grid">
              ${filtered
                .map((g) => {
                  const isLive = g.status === 'live';
                  return `
                    <article class="hub-card ${g.status}">
                      <div class="hub-card-cover" style="background:${g.accent}">
                        ${
                          g.coverImage
                            ? `<img class="hub-card-img" src="${g.coverImage}" alt="${escapeHtml(g.title)}" loading="lazy" />`
                            : `<span class="hub-card-emblem">${g.emblem ?? '🎲'}</span>`
                        }
                        <span class="hub-status-badge ${g.status}">${isLive ? '● Tersedia' : 'Segera Hadir'}</span>
                        <span class="hub-meta-corner">${escapeHtml(g.players)} · ${escapeHtml(g.duration)}</span>
                      </div>
                      <div class="hub-card-body">
                        <h3 class="hub-card-title">${escapeHtml(g.title)}</h3>
                        <p class="hub-card-sub">${escapeHtml(g.subtitle)}</p>
                        <p class="hub-card-desc">${escapeHtml(g.description)}</p>
                        <div class="hub-tag-row">
                          ${g.features.map((f) => `<span class="hub-tag">${escapeHtml(f)}</span>`).join('')}
                        </div>
                        <div class="hub-card-actions">
                          ${
                            isLive
                              ? `<button class="hub-btn-primary" data-hub-action="play-game" data-game="${g.id}" data-tab="local">▶ Mainkan</button>
                                 <button class="hub-btn-secondary" data-hub-action="play-game" data-game="${g.id}" data-tab="host">🔒 Online</button>`
                              : `<button class="hub-btn-secondary" disabled>Segera Hadir</button>`
                          }
                        </div>
                      </div>
                    </article>
                  `;
                })
                .join('')}
            </div>
          </section>

          <!-- About / Portfolio Tech Stack -->
          <section class="hub-section" id="hub-tentang">
            <div class="hub-section-head">
              <div>
                <h2 class="hub-section-title">✨ Tentang Proyek & Tech Stack</h2>
                <p class="hub-section-sub">Dibangun secara modular agar mudah menambah boardgame baru di satu aplikasi.</p>
              </div>
            </div>
            <div class="hub-about-grid">
              <div class="hub-info-card">
                <div class="hub-info-icon">🧩</div>
                <h3>Arsitektur Modular</h3>
                <p>Setiap game diisolasi di folder <code>src/games/&lt;id&gt;</code> dan dimuat secara <b>lazy loading</b>, sementara sistem Auth, Realtime, dan Hub dipakai bersama.</p>
              </div>
              <div class="hub-info-card">
                <div class="hub-info-icon">🤖</div>
                <h3>Engine & Bot AI</h3>
                <p>Aturan permainan murni dalam <b>TypeScript strict mode</b> dengan validasi aksi host-authoritative serta Bot AI heuristik 3 tingkat kesulitan.</p>
              </div>
              <div class="hub-info-card">
                <div class="hub-info-icon">⚡</div>
                <h3>Supabase Auth & Realtime</h3>
                <p>Satu akun login untuk semua game, rute online terlindungi dengan verifikasi <code>getUser()</code>, dan sinkronisasi room via WebSocket Broadcast & Presence.</p>
              </div>
              <div class="hub-info-card">
                <div class="hub-info-icon">🚀</div>
                <h3>Deploy Hemat & Cepat</h3>
                <p>Build ultra-ringan dengan <b>Vite</b>, di-hosting gratis di <b>Vercel</b> + <b>Supabase Free</b>, responsif penuh untuk layar HP maupun laptop.</p>
              </div>
            </div>
          </section>
        </main>

        <footer class="hub-footer">
          <div>
            Dibuat dengan ❤️ oleh <b>${BRAND_AUTHOR}</b> ·
            <a href="${GITHUB_REPO_URL}" target="_blank" rel="noopener noreferrer">Source Code di GitHub</a>
          </div>
          <div class="hub-disclaimer">
            Proyek portofolio & hiburan non-komersial dengan ilustrasi orisinal. Tidak berafiliasi dengan penerbit asli boardgame.
          </div>
        </footer>

        ${this.showAuthModal ? this.renderAuthModal() : ''}
      </div>
    `;

    this.bindEvents();
  }

  private renderAuthModal(): string {
    return `
      <div class="hub-modal-backdrop" data-hub-action="close-auth-backdrop">
        <div class="hub-modal">
          <div class="hub-modal-head">
            <h2>${this.authMode === 'login' ? 'Masuk Akun' : 'Daftar Akun Baru'}</h2>
            <button class="hub-close-btn" data-hub-action="close-auth">✕</button>
          </div>
          <p class="lobby-section-note" style="margin-bottom:10px">
            Satu akun Supabase untuk mengakses semua room online di <b>${BRAND_NAME} by ${BRAND_AUTHOR}</b>.
          </p>
          <div class="auth-mode-switch" style="grid-template-columns:1fr 1fr;margin-bottom:10px">
            <button class="auth-mode-btn ${this.authMode === 'login' ? 'active' : ''}" data-hub-action="auth-mode" data-mode="login">Masuk</button>
            <button class="auth-mode-btn ${this.authMode === 'signup' ? 'active' : ''}" data-hub-action="auth-mode" data-mode="signup">Daftar</button>
          </div>
          <form class="form-grid" id="hub-auth-form">
            ${
              this.authMode === 'signup'
                ? `<label class="field-label">Nama Tampilan
                    <input class="field-input" id="hub-auth-name" type="text" maxlength="18" value="${escapeHtml(this.authName)}" placeholder="Contoh: Raka" />
                  </label>`
                : ''
            }
            <label class="field-label">Email
              <input class="field-input" id="hub-auth-email" type="email" required value="${escapeHtml(this.authEmail)}" placeholder="nama@email.com" />
            </label>
            <label class="field-label">Password
              <input class="field-input" id="hub-auth-password" type="password" required minlength="6" value="${escapeHtml(this.authPassword)}" placeholder="Minimal 6 karakter" />
            </label>
            ${
              this.authMsg
                ? `<div class="status-banner ${this.authMsgError ? 'error' : ''}" style="margin-top:0">${escapeHtml(this.authMsg)}</div>`
                : ''
            }
            <button type="submit" class="hub-btn-primary" style="justify-content:center;width:100%" ${this.authBusy ? 'disabled' : ''}>
              ${this.authBusy ? 'Memproses...' : this.authMode === 'login' ? 'Masuk Sekarang →' : 'Daftar Akun ✨'}
            </button>
          </form>
        </div>
      </div>
    `;
  }

  private bindEvents() {
    this.root.querySelectorAll<HTMLElement>('[data-hub-action]').forEach((el) => {
      el.addEventListener('click', (e) => {
        const action = el.dataset.hubAction;
        if (!action) return;
        if (action === 'close-auth-backdrop' && e.target !== el) return;
        e.stopPropagation();

        switch (action) {
          case 'top':
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          case 'scroll': {
            const target = document.getElementById(el.dataset.target || '');
            target?.scrollIntoView({ behavior: 'smooth' });
            return;
          }
          case 'filter':
            this.activeFilter = (el.dataset.filter as HubFilter) || 'Semua';
            this.render();
            return;
          case 'play-game': {
            const gameId = el.dataset.game || 'century-golem';
            const tab = (el.dataset.tab as 'local' | 'host' | 'join') || 'local';
            this.onOpenGame(gameId, tab);
            return;
          }
          case 'open-auth':
            this.showAuthModal = true;
            this.authMsg = '';
            this.render();
            return;
          case 'close-auth':
          case 'close-auth-backdrop':
            this.showAuthModal = false;
            this.render();
            return;
          case 'auth-mode':
            this.authMode = (el.dataset.mode as 'login' | 'signup') || 'login';
            this.authMsg = '';
            this.render();
            return;
          case 'signout':
            this.auth.signOut().then(() => this.render());
            return;
        }
      });
    });

    const nameEl = this.root.querySelector<HTMLInputElement>('#hub-auth-name');
    nameEl?.addEventListener('input', () => (this.authName = nameEl.value));
    const emailEl = this.root.querySelector<HTMLInputElement>('#hub-auth-email');
    emailEl?.addEventListener('input', () => (this.authEmail = emailEl.value));
    const passEl = this.root.querySelector<HTMLInputElement>('#hub-auth-password');
    passEl?.addEventListener('input', () => (this.authPassword = passEl.value));

    const form = this.root.querySelector<HTMLFormElement>('#hub-auth-form');
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.authBusy) return;
      this.authBusy = true;
      this.authMsg = '';
      this.render();
      try {
        if (this.authMode === 'login') {
          const res = await this.auth.signIn(this.authEmail, this.authPassword);
          if (!res.ok) {
            this.authMsg = res.error;
            this.authMsgError = true;
          } else {
            this.authPassword = '';
            this.showAuthModal = false;
          }
        } else {
          const res = await this.auth.signUp(this.authEmail, this.authPassword, this.authName);
          if (!res.ok) {
            this.authMsg = res.error;
            this.authMsgError = true;
          } else if (res.needsConfirmation) {
            this.authMsg = 'Akun dibuat! Cek email untuk konfirmasi lalu masuk.';
            this.authMsgError = false;
            this.authMode = 'login';
            this.authPassword = '';
          } else {
            this.authPassword = '';
            this.showAuthModal = false;
          }
        }
      } finally {
        this.authBusy = false;
        this.render();
      }
    });
  }
}
