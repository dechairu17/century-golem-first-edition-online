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
let activeView: 'hub' | 'century-golem' | 'patchwork' | 'mahjong' | 'arena-semut' | 'pulau-perintis' = 'hub';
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
      } else if (gameId === 'mahjong') {
        openMahjong(tab ?? 'local');
      } else if (gameId === 'arena-semut') {
        openArenaSemut(tab ?? 'local');
      } else if (gameId === 'pulau-perintis') {
        openPulauPerintis(tab ?? 'local');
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
  document.title = 'Patchwork: Halloween Edition — Boardgame Digital by dechairu';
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

async function openMahjong(initialTab: 'local' | 'host' | 'join' = 'local') {
  if (activeGame) {
    activeGame.unmount();
    activeGame = null;
  }
  activeView = 'mahjong';
  document.title = 'Mahjong 4 Pemain — Boardgame Digital by dechairu';
  root!.innerHTML = `<div class="hub-loading">Memuat Mahjong 4 Pemain...</div>`;

  const nextHash =
    initialTab === 'host'
      ? '#/play/mahjong/online/host'
      : initialTab === 'join'
        ? '#/play/mahjong/online/join'
        : '#/play/mahjong';
  if (window.location.hash !== nextHash) {
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
  }

  const mod = await import('./games/mahjong');
  activeGame = mod.mountMahjong(root!, {
    auth,
    initialTab,
    onBackToHub: () => {
      history.replaceState(null, '', window.location.pathname);
      showHub(true);
    },
  });
}

async function openArenaSemut(initialTab: 'local' | 'host' | 'join' = 'local') {
  if (activeGame) {
    activeGame.unmount();
    activeGame = null;
  }
  activeView = 'arena-semut';
  document.title = 'Arena Semut — Boardgame Digital by dechairu';
  root!.innerHTML = `<div class="hub-loading">Memuat Arena Semut...</div>`;

  const nextHash =
    initialTab === 'host'
      ? '#/play/arena-semut/online/host'
      : initialTab === 'join'
        ? '#/play/arena-semut/online/join'
        : '#/play/arena-semut';
  if (window.location.hash !== nextHash) {
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
  }

  const mod = await import('./games/arena-semut');
  activeGame = mod.mountArenaSemut(root!, {
    auth,
    initialTab,
    onBackToHub: () => {
      history.replaceState(null, '', window.location.pathname);
      showHub(true);
    },
  });
}

async function openPulauPerintis(initialTab: 'local' | 'host' | 'join' = 'local') {
  if (activeGame) {
    activeGame.unmount();
    activeGame = null;
  }
  activeView = 'pulau-perintis';
  document.title = 'Pulau Perintis — Boardgame Digital by dechairu';
  root!.innerHTML = `<div class="hub-loading">Memuat Pulau Perintis...</div>`;

  const nextHash =
    initialTab === 'host'
      ? '#/play/pulau-perintis/online/host'
      : initialTab === 'join'
        ? '#/play/pulau-perintis/online/join'
        : '#/play/pulau-perintis';
  if (window.location.hash !== nextHash) {
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}${nextHash}`);
  }

  const mod = await import('./games/pulau-perintis');
  activeGame = mod.mountPulauPerintis(root!, {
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
  if (hash === '#/play/pulau-perintis/online/host') {
    openPulauPerintis('host');
    return;
  }
  if (hash === '#/play/pulau-perintis/online/join') {
    openPulauPerintis('join');
    return;
  }
  if (hash === '#/play/pulau-perintis') {
    openPulauPerintis('local');
    return;
  }
  if (hash === '#/play/arena-semut/online/host') {
    openArenaSemut('host');
    return;
  }
  if (hash === '#/play/arena-semut/online/join') {
    openArenaSemut('join');
    return;
  }
  if (hash === '#/play/arena-semut') {
    openArenaSemut('local');
    return;
  }
  if (hash === '#/play/mahjong/online/host') {
    openMahjong('host');
    return;
  }
  if (hash === '#/play/mahjong/online/join') {
    openMahjong('join');
    return;
  }
  if (hash === '#/play/mahjong') {
    openMahjong('local');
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
