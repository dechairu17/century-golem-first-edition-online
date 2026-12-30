import type { GameCatalogEntry } from './types';

export const BRAND_NAME = 'Boardgame Digital';
export const BRAND_AUTHOR = 'dechairu';
export const GITHUB_REPO_URL = 'https://github.com/dechairu17/century-golem-first-edition-online';

export const GAME_CATALOG: GameCatalogEntry[] = [
  {
    id: 'century-golem',
    title: 'Century: Golem First Edition',
    subtitle: 'Engine Building · Kristal & Golem',
    description:
      'Kumpulkan kristal Kuning, Hijau, Biru, dan Pink untuk memanggil Golem legendaris! Main lokal melawan Bot AI atau mabar online real-time bersama teman.',
    status: 'live',
    players: '2–5 Pemain',
    duration: '20–35 mnt',
    categories: ['Strategi', 'Kartu & Engine'],
    features: ['Bot AI (3 Level)', 'Online Realtime', 'Pop-up Aksi', 'Ilustrasi Orisinal'],
    accent: 'linear-gradient(135deg, #fde047 0%, #f59e0b 50%, #ec4899 100%)',
    coverImage: '/art/golem_prism.jpg',
    route: '#/play/century-golem',
    onlineRoute: '#/play/century-golem/online/host',
  },
  {
    id: 'patchwork',
    title: 'Patchwork: Halloween Edition',
    subtitle: 'Duel Kain Spooky Ceria · Papan 9×9',
    description:
      'Jahit potongan kain bertema Halloween (labu, topi penyihir, hantu ceria, kelelawar) ke papan 9×9, kumpulkan Koin Mata Ajaib, dan rebut bonus 7×7!',
    status: 'live',
    players: '2 Pemain',
    duration: '15–25 mnt',
    categories: ['Strategi', 'Keluarga'],
    features: ['Tema Halloween', 'Bot AI (3 Level)', 'Online Realtime', 'Putar & Balik'],
    accent: 'linear-gradient(135deg, #f97316 0%, #a855f7 52%, #84cc16 100%)',
    coverImage: '/art/cover_patchwork.jpg',
    route: '#/play/patchwork',
    onlineRoute: '#/play/patchwork/online/host',
  },
  {
    id: 'mahjong',
    title: 'Mahjong 4 Pemain',
    subtitle: 'Ubin Klasik · Gaya Hong Kong',
    description:
      '136 ubin klasik (Bola, Bambu, Karakter, Angin, Naga) dengan aksi Chow, Pung, Kong, Tsumo & HU, lengkap dengan skor Fan, Bot AI, dan room online!',
    status: 'live',
    players: '4 Pemain',
    duration: '20–40 mnt',
    categories: ['Strategi', 'Keluarga'],
    features: ['Bot AI (3 Level)', 'Online Realtime', 'Skor Fan', '136 Ubin'],
    accent: 'linear-gradient(135deg, #10b981 0%, #0ea5e9 55%, #6366f1 100%)',
    coverImage: '/art/cover_mahjong.jpg',
    route: '#/play/mahjong',
    onlineRoute: '#/play/mahjong/online/host',
  },
  {
    id: 'arena-semut',
    title: 'Arena Semut',
    subtitle: 'Artillery RPG · Pulau Desa, Ekspedisi & Gacha',
    description:
      'Petualangan artileri 2D lengkap! Jelajahi Pulau Utama, tempa 12 senjata hingga berevolusi di +6/+9/+12, atur wajah di Salon Wajah gratis, terjun payung di peta lebar geser 2160×880, kalahkan Boss Selir Kupu, Ngarai Ahli & Raja Siluman, lalu gacha 8 kartu langka!',
    status: 'live',
    players: '1–4 Pemain',
    duration: '5–15 mnt',
    categories: ['Strategi', 'Keluarga'],
    features: ['Pulau RPG & Tempa +12', 'Peta Lebar Geser', 'Boss & Gacha 8 Kartu', 'Online 1v1 / 2v2 / Co-op'],
    accent: 'linear-gradient(135deg, #f97316 0%, #ec4899 50%, #22c55e 100%)',
    coverImage: '/art/as_island_hub.jpg',
    route: '#/play/arena-semut',
    onlineRoute: '#/play/arena-semut/online/host',
  },
  {
    id: 'pulau-perintis',
    title: 'Pulau Perintis',
    subtitle: 'Strategi & Barter Hex · Kepulauan Tropis',
    description:
      'Bangun Pemukiman, Jalan, dan Kota di kepulauan tropis 19 hex modular! Barter hasil panen di 9 pelabuhan, pindahkan Perampok saat dadu 7, klaim Jalan Terpanjang & Tentara Terbesar, dan raih 10 VP pertama!',
    status: 'live',
    players: '3–4 Pemain',
    duration: '25–45 mnt',
    categories: ['Strategi', 'Keluarga'],
    features: ['Peta Modular Acak', 'Bot AI (3 Level)', 'Barter & Pelabuhan', 'Online Realtime'],
    accent: 'linear-gradient(135deg, #0ea5e9 0%, #10b981 55%, #f59e0b 100%)',
    coverImage: '/art/cover_pulau_perintis.jpg',
    route: '#/play/pulau-perintis',
    onlineRoute: '#/play/pulau-perintis/online/host',
  },
  {
    id: 'misi-rahasia',
    title: 'Misi Rahasia',
    subtitle: 'Deduksi & Party · Role Tersembunyi',
    description:
      'Permainan cepat penuh tebakan dan tawa bersama teman — temukan siapa sekutu setia dan siapa pengkhianat sebelum misi terakhir berakhir.',
    status: 'coming-soon',
    players: '4–8 Pemain',
    duration: '15–20 mnt',
    categories: ['Keluarga'],
    features: ['Dalam Perencanaan', 'Mobile Friendly'],
    accent: 'linear-gradient(135deg, #f472b6 0%, #fb7185 55%, #fbbf24 100%)',
    emblem: '🕵️',
  },
];
