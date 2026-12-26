# Boardgame Digital by dechairu

Platform katalog boardgame klasik versi web yang dibangun secara modular sebagai proyek portofolio & hiburan bersama teman — **1 repo, 1 Vercel, 1 Supabase Auth & Realtime**.

## Game yang Tersedia
1. **Century: Golem First Edition** *(Tersedia)* — 2–5 pemain, Bot AI (3 level), Online Multiplayer real-time, pop-up aksi & jeda giliran yang bisa diatur, ilustrasi orisinal.
2. **Patchwork: Halloween Edition** *(Tersedia)* — 2 pemain, tema Halloween ceria (Koin Mata Ajaib, Tambalan Nisan 1×1, 33 kain labu/topi penyihir/hantu/kelelawar), papan 9×9 interaktif (putar `R`, balik `F`, preview live), jalur waktu 0–53, Bonus 7×7, Bot AI (3 level), Online Room Supabase Realtime.
3. **Mahjong 4 Pemain** *(Tersedia)* — 136 ubin klasik gaya Hong Kong (Bola, Bambu, Karakter, Angin, Naga), aksi Chow/Pung/Kong/Tsumo/HU, skor Fan otomatis, Bot AI (3 level), dan room online Supabase Realtime.
4. **Arena Semut** *(Tersedia)* — artillery klasik 2D terinspirasi *Perjuangan Semut* (tanah bisa hancur berlubang, angin & sudut/power bar, 3 peta, 3 senjata, 5 item kombo `+1/+2/+50%/Pesawat Kertas/Madu`, Bot AI balistik, & room online 1v1 Supabase Realtime).
5. **Misi Rahasia** *(Segera Hadir)*

## Arsitektur Modular
```text
src/
├── core/                  # Registry katalog game & metadata portofolio
├── hub/                   # Halaman Hub "Boardgame Digital by dechairu"
├── auth/                  # Shared Supabase Auth & protected route guards
├── lib/                   # Shared Supabase client (publishable key)
├── games/
│   └── century-golem/     # Game #1 (lazy-loaded!)
│       ├── game/          # Engine murni, kartu, AI, audio
│       ├── net/           # Supabase Realtime + fallback PeerJS
│       └── ui/            # Tampilan papan, modal, styling
└── main.ts                # Router & lazy game loader
```

---

## Fitur Game #1: Century: Golem First Edition
- **2–5 Pemain (Aturan Standar First Edition)**:
  - 4 tingkat kristal: Kuning → Hijau → Biru → Pink (batas karavan 10 kristal).
  - 43 kartu Pedagang (Produce, Upgrade 3, Trade) + kartu awal tiap pemain (*+2 Kuning* & *Upgrade 2*).
  - 36 kartu Golem dengan ilustrasi fantasi orisinal (Citrine, Zamrud, Safir, Kuarsa, Prisma).
  - Bonus koin **Copper (3★)** di slot 1 & **Silver (1★)** di slot 2 (stok `2 × jumlah pemain`).
  - Akhir permainan: **6 kartu Golem** (2–3 pemain) atau **5 kartu Golem** (4–5 pemain), selesaikan putaran, hitung poin + 1 poin per kristal non-Kuning, *tie-breaker* giliran lebih belakang.
- **Mode Bermain**:
  - **Lokal / Gantian 1 Layar** + campuran **Bot AI** dengan **pop-up aksi & jeda giliran yang bisa diatur** (`Lambat 3.2d` / `Normal 2.2d` / `Cepat 1.2d`).
  - **Online Multiplayer**: mendukung **Supabase Realtime** (direkomendasikan — bebas error *host tidak ditemukan*, stabil di semua jaringan HP/Wi-Fi, **tanpa perlu buat tabel SQL!**) dengan fallback otomatis ke **PeerJS WebRTC**.

## Setup Supabase Auth & Realtime di Vercel (Gratis, Tanpa SQL!)
1. Buat project gratis di [supabase.com](https://supabase.com) (atau pause salah satu free project lama jika mencapai batas 2 project gratis).
2. Buka **Project Settings → API Keys**, lalu salin **Project URL** dan **Publishable key** (`sb_publishable_...`). *(Jangan pernah menaruh `sb_secret_...` atau `service_role` key di frontend!)*
3. Di **Authentication → URL Configuration** Supabase Dashboard, tambahkan URL Vercel kamu (contoh `https://century-golem-first-edition-online.vercel.app/**`) ke **Redirect URLs** agar link konfirmasi email & reset password kembali ke aplikasi.
4. Di [Vercel](https://vercel.com), buka project `century-golem-first-edition-online` → **Settings → Environment Variables**, tambahkan (lihat [.env.example](.env.example)):
   - `VITE_SUPABASE_URL` = Project URL Supabase kamu
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = Publishable key (`sb_publishable_...`) kamu *(fallback lama: `VITE_SUPABASE_ANON_KEY`)*
5. Buka tab **Deployments** → **Redeploy** agar env var terbaca. Setelah aktif:
   - Tab **Lokal + Bot AI** (`#local`) tetap terbuka tanpa login.
   - Tab **Buat Room Online** (`#online/host`) & **Gabung Room** (`#online/join` / `?room=KODE`) otomatis dilindungi **Supabase Auth** (Email & Password, Daftar, Konfirmasi Email, dan Lupa Password).
- **Tampilan & Audio**:
  - Ilustrasi meja batu arkan & 5 jenis golem kristal orisinal di `public/art/`.
  - Efek suara chime kristal/kartu/koin berbasis Web Audio API (bisa di-mute).
  - Responsif untuk laptop & HP.

## Menjalankan di Lokal
```bash
npm install
npm run dev
```

## Build Produksi
```bash
npm run build
npm run preview
```

## Deploy ke Vercel
### Cara 1: Push folder ini ke repo GitHub terpisah
1. Push isi folder `century-golem-first-edition` ke repository GitHub baru.
2. Buka [vercel.com](https://vercel.com) → **Add New Project** → pilih repo tersebut.
3. Preset akan otomatis terdeteksi sebagai **Vite** (`npm run build`, output `dist`), lalu klik **Deploy**.

### Cara 2: Push seluruh folder `gameku` ke satu repo
1. Di pengaturan project Vercel, set **Root Directory** ke `century-golem-first-edition`.
2. Klik **Deploy**.

> **Catatan Multiplayer Online**: Fitur room online menggunakan PeerJS WebRTC sehingga tidak memerlukan server backend atau database di Vercel. Jika salah satu pemain berada di jaringan kantor/kampus dengan firewall/NAT ketat yang memblokir koneksi P2P, gunakan hotspot HP atau jaringan Wi-Fi biasa.
