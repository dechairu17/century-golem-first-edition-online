# Century: Golem First Edition

Versi web digital bergaya **fantasi kristal & golem** untuk dimainkan bersama teman (2–5 pemain), lengkap dengan **Bot AI** (`Mudah`, `Normal`, `Sulit`) dan **Online Multiplayer** berbasis kode room / link undangan (**siap di-deploy langsung ke Vercel tanpa setup backend/database!**).

## Fitur Utama
- **2–5 Pemain (Aturan Standar First Edition)**:
  - 4 tingkat kristal: Kuning → Hijau → Biru → Pink (batas karavan 10 kristal).
  - 43 kartu Pedagang (Produce, Upgrade 3, Trade) + kartu awal tiap pemain (*+2 Kuning* & *Upgrade 2*).
  - 36 kartu Golem dengan ilustrasi fantasi orisinal (Citrine, Zamrud, Safir, Kuarsa, Prisma).
  - Bonus koin **Copper (3★)** di slot 1 & **Silver (1★)** di slot 2 (stok `2 × jumlah pemain`).
  - Akhir permainan: **6 kartu Golem** (2–3 pemain) atau **5 kartu Golem** (4–5 pemain), selesaikan putaran, hitung poin + 1 poin per kristal non-Kuning, *tie-breaker* giliran lebih belakang.
- **Mode Bermain**:
  - **Lokal / Gantian 1 Layar** + campuran **Bot AI**.
  - **Online Multiplayer** via **PeerJS (WebRTC)** dengan kode room 5 huruf & link undangan `?room=XXXXX` (host-authoritative + bisa tambah Bot AI di dalam room!).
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
