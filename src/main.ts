import './games/century-golem/ui/styles.css';
import './hub/hub.css';
import { AuthService } from './auth/auth';
import { HubView } from './hub/hub';
import type { GameMountHandle } from './games/century-golem';

const root = document.getElementById('app');
if (!root) throw new Error('Root #app element not found');

function ensureAmbientMotes() {
  if (document.querySelector('.ambient-motes')) return;
  const wrap = document.createElement('div');
  wrap.className = 'ambient-motes';
  for (let i = 0; i < 18; i++) {
    const m = document.createElement('span');
    m.className = 'mote';
    m.style.left = `${Math.random() * 100}%`;
    m.style.animationDuration = `${12 + Math.random() * 14}s`;
    m.style.animationDelay = `${-Math.random() * 20}s`;
    const size = 3 + Math.random() * 4;
    m.style.width = `${size}px`;
    m.style.height = `${size}px`;
    wrap.appendChild(m);
  }
  document.body.prepend(wrap);
}

let activeGame: GameMountHandle | null = null;
let activeView: 'hub' | 'century-golem' | 'patchwork' = 'hub';
let hub: HubView | null = null;

const auth = new AuthService((snap) => {
  if (activeView === 'hub') {
    hub?.render();
  } else if (activeGame) {
    activeGame.onAuthUpdate(snap.user, snap.loading, snap.isRecovery);
  }
});

function showHub(updateHash = true) {
  if (activeGame) {
    activeGame.unmount();
    activeGame = null;
  }
  activeView = 'hub';
  document.title = 'Boardgame Digital by dechairu';
  if (updateHash && window.location.hash !== '' && window.location.hash !== '#/') {
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  }
  if (!hub) {
    hub = new HubView(root!, auth, (gameId, tab) => {
      if (gameId === 'century-golem') {
        openCenturyGolem(tab ?? 'local');
      } else if (gameId === 'patchwork') {
        openPatchwork(tab ?? 'local');
      }
    });
  }
  hub.render();
}

async function openCenturyGolem(initialTab: 'local' | 'host' | 'join' = 'local') {
  if (activeGame) {
    activeGame.unmount();
    activeGame = null;
  }
  activeView = 'century-golem';
  document.title = 'Century: Golem First Edition — Boardgame Digital by dechairu';
  root!.innerHTML = `<div class="hub-loading">Memuat Century: Golem First Edition...</div>`;

  const nextHash =
    initialTab === 'host'
      ? '#/play/century-golem/online/host'
      : initialTab === 'join'
        ? '#/play/century-golem/online/join'
        : '#/play/century-golem';
  if (window.location.hash !== nextHash) {
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
  }

  // Lazy-load game module so future games keep the Hub bundle lightweight!
  const mod = await import('./games/century-golem');
  activeGame = mod.mountCenturyGolem(root!, {
    auth,
    initialTab,
    onBackToHub: () => {
      // Clear ?room=... when returning to Hub so the catalog stays clean
      history.replaceState(null, '', window.location.pathname);
      showHub(true);
    },
  });
}

async function openPatchwork(initialTab: 'local' | 'host' | 'join' = 'local') {
  if (activeGame) {
    activeGame.unmount();
    activeGame = null;
  }
  activeView = 'patchwork';
  document.title = 'Patchwork — Boardgame Digital by dechairu';
  root!.innerHTML = `<div class="hub-loading">Memuat Patchwork...</div>`;

  const nextHash =
    initialTab === 'host'
      ? '#/play/patchwork/online/host'
      : initialTab === 'join'
        ? '#/play/patchwork/online/join'
        : '#/play/patchwork';
  if (window.location.hash !== nextHash) {
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
  }

  const mod = await import('./games/patchwork');
  activeGame = mod.mountPatchwork(root!, {
    auth,
    initialTab,
    onBackToHub: () => {
      history.replaceState(null, '', window.location.pathname);
      showHub(true);
    },
  });
}

function routeFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash;

  // Backwards compatibility for shared invite links (?room=XXXXX) & legacy auth/online hashes
  if (params.get('room')) {
    openCenturyGolem('join');
    return;
  }
  if (hash === '#/play/patchwork/online/host') {
    openPatchwork('host');
    return;
  }
  if (hash === '#/play/patchwork/online/join') {
    openPatchwork('join');
    return;
  }
  if (hash === '#/play/patchwork') {
    openPatchwork('local');
    return;
  }
  if (hash === '#online/host' || hash === '#/play/century-golem/online/host') {
    openCenturyGolem('host');
    return;
  }
  if (hash === '#online/join' || hash === '#/play/century-golem/online/join') {
    openCenturyGolem('join');
    return;
  }
  if (hash === '#reset-password') {
    openCenturyGolem('host');
    return;
  }
  if (hash === '#local' || hash === '#/play/century-golem') {
    openCenturyGolem('local');
    return;
  }
  showHub(false);
}

ensureAmbientMotes();
auth.init().catch(() => {});
routeFromUrl();
window.addEventListener('hashchange', () => {
  const h = window.location.hash;
  if ((h === '' || h === '#/') && activeView !== 'hub') {
    showHub(false);
  }
});
