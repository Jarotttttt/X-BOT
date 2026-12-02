<div align="center">
  <h1>⚡ X-BOT — WhatsApp Moderation & VOIP Bot</h1>
  <p><b>Bot WhatsApp berkinerja tinggi berbasis zapo-js untuk moderasi grup, automasi perintah, status WhatsApp, dan penanganan panggilan VOIP.</b></p>

  [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
  [![zapo-js](https://img.shields.io/badge/Engine-zapo--js-7C3AED?style=flat-square)](https://zapo.to/)
  [![License](https://img.shields.io/badge/License-MIT-F59E0B?style=flat-square)](LICENSE)
</div>

---

## Fitur Utama

Semua perintah teks (`!`) dan reaksi moderasi secara default dipicu oleh **akun bot sendiri** (kecuali perintah yang diizinkan untuk user/chat tertentu lewat `!akses`). Routing-nya ada di `src/handlers/message-router.js` dan pendaftarannya di `src/core/plugin-registry.js` (dengan dedup reaksi 10 detik, maks. 500 reaksi terakhir).

### 1. Moderasi via Reaksi Emoji

| Reaksi | Aksi & Perilaku |
| :---: | :--- |
| 👾 | **Silent Delete** — Menghapus pesan target secara senyap (khusus grup). Menggunakan pesan sementara `groupStatusMessageV2`, lalu edit pakai `ProtocolMessage` type 14 dan revoke pesan sementara itu beserta metadata `is_group_status`. |
| 🤫 | **Toggle Mute / Bungkam** — Mengaktifkan/menonaktifkan mute pada pengirim pesan target (khusus grup, sadar identitas LID & No. Telepon). Pesan target dihapus senyap saat di-mute, dan pesan berikutnya dari user yang di-mute otomatis dihapus senyap oleh router. |
| 👍 | **Save Fake Text** — Mengambil teks dari pesan target (dari message store) dan menyimpannya sebagai template fake edit ke database. |
| ❤️ / ❤ | **Fake Edit** — Mengubah teks pesan target menjadi template yang tersimpan (atau fallback ke `HIDUP JOKOWI!`) dan me-revoke status sementara. Khusus grup. |
| 💚 | **Notify Reaction** — Mengirimkan 5 reaksi dengan metadata transparansi sesi WhatsApp (`sessionTransparencyMetadata`) dan jeda 500ms. |
| ⭐ | **Save Custom Sticker** — Menyimpan stiker pesan target ke database sebagai payload stiker anotasi. |
| 🗿 | **Sticker Annotation Spam** — Mengirimkan 20 stiker yang ditautkan ke pesan target via asosiasi pesan (`associationType: 11`) dengan jeda 200ms. |
| 💎 | **Sticker Premium (reaksi)** — Mengirim ulang stiker target dengan flag premium. Kalau gagal, dikirim ulang sebagai stiker biasa. |

### 2. Sistem Perintah Teks (`!`)

Semua perintah mendukung bantuan: ketik `!<perintah> --help` (atau `-h`, atau `help` sebagai argumen pertama), contoh `!sw --help`, `!tema --help`. Bantuan juga bisa dibuka lewat `!help <perintah>`, contoh `!help sw`. Bantuan dicegat di `src/core/plugin-registry.js` sebelum handler berjalan, jadi `!sw --help` tidak malah mengupload status, `!clearsw --help` tidak malah menghapus status, dan `!swspam --help` tidak malah spam status. Teks bantuannya ada di `src/features/commands/help.js`.

| Perintah | Keterangan |
| :--- | :--- |
| `!menu` / `!help` | Menampilkan menu ringkas bot. `!menu <perintah>` / `!help <perintah>` menampilkan bantuan perintah itu. |
| `!addai` | **Tambah Meta AI ke Grup** — Menambahkan akun Meta AI (`867051314767696@bot`) ke grup aktif. Khusus grup. |
| `!setpp` | **Ganti Foto Profil Bot** — Mendukung 3 metode: balas (*reply*) ke pesan gambar dengan `!setpp`, kirim gambar langsung dengan caption `!setpp`, atau `!setpp https://example.com/foto.jpg`. Gambar di-resize dan dikompres ke JPEG 720×720, quality 80 via `sharp`. Gambar dari URL dibatasi maks. 10 MiB dan harus bertipe gambar. |
| `!rvo` | **Reveal View-Once** — Balas (*reply*) ke pesan view-once dengan `!rvo` (atau `!rvo --dm` untuk kirim ke chat sendiri). Alias: `!vv`, `!vo`, `!viewonce`. Didukung pendamping `@whiskeysockets/baileys` (`Browsers.android('13')`) yang menangkap media view-once masuk ke database. Mendukung gambar, video, audio/PTT, PTV, dokumen, dan stiker. |
| `!sa` / `!stickeraudio` | **Sticker Audio** — Ubah video, gambar, atau stiker (statis/animasi) menjadi stiker + audio mono. Reply audio/video/stiker beraudio dengan `!sa --save` (`--sv`) untuk simpan audio (24 jam), lalu reply gambar/stiker dengan `!sa [flags]`. Flags: `--crop`, `--prem`, `--static`, `--mirror`, `--fps N`, `--dur N`, `--q N`. |
| `!akses` / `!allow` | **Kontrol Akses Publik** *(owner only)* — Membuka izin perintah tertentu untuk orang lain. Di PM: `!akses add sa sprem`. Di Grup: `!akses add @user sa sprem` atau `!akses add 628xxx sa sprem`. Sub-perintah: `list`, `add`, `del`, `clear`. |
| `!sw <teks>` | **Upload Status WhatsApp** — Upload status teks, atau reply gambar / video / audio dengan `!sw [caption]`. Gambar dioptimasi maks. 1280px ke JPEG quality 80, audio dikonversi ke Opus Ogg 48kHz mono 64k. Penerima: semua kontak LID yang tersimpan di database. |
| `!sw hapus` | Hapus status terakhir yang diunggah lewat bot di sesi ini. |
| `!sw clear` / `!sw hapus semua` | Hapus semua status aktif dalam 24 jam terakhir. Bisa dibatalkan dengan `!sw clear stop`. |
| `!clearsw` | Alias untuk hapus semua status. Alias lain: `!swclear`, `!delsw`, `!hapussw`. |
| `!swspam [jumlah] [teks]` | **Spam Status** — Upload status teks berurutan, default 100 kalau jumlah tidak diisi. Template mendukung `{n}` untuk nomor urut. Jeda 600ms. Berhenti dengan `!swspam stop`. |
| `!swmusic [judul \| artis]` | **Status Musik** — Membuat status video musik 720×1280 (maks. 25 detik). Simpan audio dulu lewat reply audio/video dengan `!swmusic --sv` (24 jam), lalu reply gambar dengan `!swmusic [judul \| artis]` (cover musik memakai foto profil bot). |
| `!buss` / `!card` | **Business Greeting Card** — Mengirim kartu sapaan bisnis (`externalAdReply`). Format: `!buss teks \| judul \| body` atau flag `--text`, `--title`, `--body`, `--url`, `--img`. Gambar diambil dari URL flag, gambar dengan caption, gambar yang di-reply, atau foto profil bot. |
| `!sprem [nomor]` | **Sticker Premium (command)** — Reply stiker dengan `!sprem` untuk mengirim ulang stiker itu dengan flag premium. Kalau diisi nomor, stiker dikirim ke nomor tersebut. Kalau gagal, dikirim ulang sebagai stiker biasa. |
| `!listbungkam` / `!listmute` | Menampilkan daftar user yang sedang di-mute beserta waktu mute-nya (WIB). |
| `!prankcall <nomor / @tag>` | **Prank Call** — Melakukan panggilan suara VOIP ke target, lalu menyuntikkan audio prank saat panggilan diangkat. Audio default `assets/anticall.mp3`. Timeout: durasi audio + 15 detik, atau 60 detik kalau durasi tidak terdeteksi. |
| `!setprank` / `!setsuara` | **Set Audio Prank** — Reply pesan audio / voice note dengan `!setprank` untuk menyimpan audionya sebagai `assets/prankcall_custom.mp3`. |
| `!tema` / `!theme` / `!thema` | **Tema Grup** — Mengubah tema / wallpaper grup. Khusus grup, hanya admin / pembuat grup / owner yang boleh. Bot harus jadi admin kalau grup membatasi perubahan info. Lihat bagian Tema Grup di bawah. |

### 3. Tema Grup (`!tema`)

Plugin tema ada di `src/features/commands/group-theme.js` dan didaftarkan sebagai plugin `zapo-group-theme` di `src/app.js`.

- 49 preset tema, termasuk varian tonal dan minimal. Lihat daftar lengkap dengan `!tema list`.
- Warna: `!tema pink`, `!tema #FF2400`, atau nama warna lain (`biru`, `merah`, `hijau`, dan lain-lain).
- Preset + bubble: `!tema preset pink bubble royal-blue`.
- Gambar: kirim / reply foto dengan `!tema`, atau `!tema https://example.com/wallpaper.jpg`. Maks. 10 MiB, maks. 20 MP, format JPEG / PNG / WebP (GIF / video diambil frame pertamanya). Opsi `--dim=0.5` untuk mengatur kegelapan wallpaper.
- Reset: `!tema clear` / `!tema reset`.
- Bantuan: `!tema help`.

> Catatan: di `src/features/commands/index.js`, command tema saat ini didaftarkan dengan `owners: []`, jadi otorisasinya mengandalkan pengecekan admin / pembuat grup di dalam handler tema itu sendiri.

### 4. Penanganan Panggilan Masuk (VOIP Anti-Call)

Panggilan masuk ditangani otomatis melalui subsistem VOIP berbasis WebRTC (`src/features/voip/anti-call.js`, `call-media-stream.js`, `annexb.js`, `media-policy.js`):

- **Satu panggilan bersamaan**: `maxConcurrentCalls: 1`.
- **Whitelist**: Nomor yang terdaftar di `ANTICALL_WHITELIST` (di `src/features/voip/anti-call.js`, sadar identitas LID & PN) diabaikan sepenuhnya agar bisa berdering dan dijawab normal.
- **Anti-Spam Throttling**: Panggilan berulang dari nomor yang sama dalam rentang 10 detik otomatis ditolak.
- **Panggilan Suara**: Diterima -> jeda 1,5 detik -> menyuntikkan audio `assets/anticall.mp3` langsung ke track WebRTC -> panggilan diakhiri setelah audio selesai.
- **Panggilan Video**: Diterima -> menunggu panggilan aktif (maks. 15 detik) -> jeda 2 detik -> memutar video pre-transcoded. Video di-scale ke 480p, 24 fps, Baseline H.264 Level 3.1, dan audio 16kHz mono Float32 PCM. Cache-nya ada di `assets/.cache/` (`anticall_video_ready.h264`, `anticall_audio_ready.f32le`, `meta.json`), divalidasi dari waktu modifikasi dan ukuran file sumber. Kalau cache gagal dibuat, fallback ke transcode realtime. Saat playback, FFmpeg berjalan dalam mode copy passthrough (`-c:v copy`, `-c:a copy`).
- **Upgrade Panggilan**: Permintaan upgrade audio-ke-video (`UpgradeRequestV2`) otomatis disetujui dan langsung beralih ke stream video.

---

## Struktur Proyek

```text
.
├── assets/                         # Aset media panggilan suara dan video
│   ├── anticall.mp3                # Audio untuk panggilan suara masuk & prank call default
│   ├── anticall_video.mp4          # Video sumber untuk panggilan video masuk
│   └── .cache/                     # Cache H.264 & PCM pre-transcoded (otomatis dibuat, git-ignored)
├── data/                           # Database SQLite (kredensial auth & aplikasi, git-ignored)
│   ├── auth.db                     # Kredensial auth WhatsApp & session keys
│   ├── database.db                 # Database aplikasi (contacts, messages, muted, dll.)
│   └── rvo-baileys-auth/           # Sesi auth pendamping Baileys (Android 13 untuk RVO)
├── src/
│   ├── app.js                      # Lifecycle aplikasi, koneksi, pairing, reconnect, dan listener event
│   ├── config.js                   # Validasi variabel lingkungan & konfigurasi store
│   ├── core/
│   │   └── plugin-registry.js      # Registry command & reaksi, dedup reaksi
│   ├── handlers/
│   │   └── message-router.js       # Router pesan masuk, reaksi, dan perintah teks (termasuk !akses)
│   ├── features/
│   │   ├── moderation/             # silent-delete.js, fake-edit.js
│   │   ├── reactions/              # delete.js, mute.js, fake-text.js, notify.js, sticker.js, sprem.js
│   │   ├── rvo/                    # baileys-listener.js (pendamping Android 13 penangkap view-once)
│   │   ├── commands/               # add-ai.js, akses.js, buss.js, group-theme.js, help.js, index.js,
│   │   │                           # list-bungkam.js, menu.js, prank-call.js, rvo.js, set-pp.js,
│   │   │                           # sprem.js, sticker-audio.js, sw.js, sw-music.js, sw-spam.js
│   │   └── voip/                   # anti-call.js, call-media-stream.js, annexb.js, media-policy.js
│   ├── shared/
│   │   └── utils.js                # Normalisasi JID null-safe, isSelf, unwrapAll, serialisasi pesan
│   └── storage/
│       ├── database.js             # Buka SQLite, PRAGMA, dan jalankan migrasi
│       ├── lru.js                  # Fast in-memory LRU cache
│       ├── migrations/
│       │   ├── 001_initial.js      # Skema awal database
│       │   └── 002_public_access.js # Tabel allowed_user_commands untuk !akses
│       └── repositories/           # access-repo.js, contact-repo.js, message-repo.js,
│                                   # moderation-repo.js, status-repo.js
├── tests/                          # Rangkaian pengujian unit native Node.js
│   ├── access.test.js
│   ├── database.test.js
│   ├── features.test.js
│   ├── lru-cache.test.js
│   ├── plugin-registry.test.js
│   ├── rvo.test.js
│   ├── setup.js
│   ├── sticker-audio.test.js
│   ├── voip-annexb.test.js
│   ├── voip-anti-call.test.js
│   ├── voip-call-media-stream.test.js
│   └── voip-media-policy.test.js
├── main.js                         # Entry point, memanggil startApp() dari src/app.js
├── patch.js                        # Monkey-patcher otomatis untuk zapo-js (postinstall)
├── package.json
├── ARCHITECTURE.md
├── GEMINI.md
└── README.md
```

### Database (`data/database.db`)

Skema database ada di `src/storage/migrations/001_initial.js` dan `002_public_access.js` (tabel STRICT):

- `messages`: pesan masuk yang disimpan untuk moderasi & RVO, retensi 3 hari (dibersihkan tiap jam), plus LRU in-memory 5000 entri.
- `contacts`: pemetaan LID ↔ No. Telepon (`lid_jid`, `pn_jid`, `push_name`).
- `muted`: JID peserta yang di-mute.
- `fake_text`: template teks fake edit (satu baris, `id = 1`).
- `annotation_sticker`: payload stiker anotasi (satu baris, `id = 1`).
- `own_statuses`: ID status WhatsApp yang diunggah bot.
- `allowed_user_commands`: daftar izin perintah per `(scope_jid, user_jid, command)` yang diatur lewat `!akses`.

### Alur Runtime

1. `main.js` memanggil `startApp()` dari `src/app.js`. Config dan database diinisialisasi.
2. `WaClient` (`zapo-js`) terhubung dengan plugin VOIP (`maxConcurrentCalls: 1`) dan plugin tema grup, sementara `startRvoBaileysListener` menjalankan pendamping `@whiskeysockets/baileys` (`Browsers.android('13')`) untuk menangkap pesan view-once masuk ke `database.db`.
3. Setiap pesan dan panggilan masuk memperbarui pasangan identitas LID ↔ No. Telepon di `contacts`.
4. Router (`message-router.js`):
   - Pesan dari user yang di-mute di grup langsung dihapus senyap.
   - Reaksi dari akun bot sendiri di-dispatch ke handler reaksi.
   - Perintah teks `!` (di-unwrap via `unwrapAll`) dari akun bot sendiri, atau dari user/chat lain yang diizinkan di `repos.access` (selama bukan `ownerOnly`), di-dispatch ke handler command.
5. Panggilan masuk ditangani `anti-call.js`: pengecekan whitelist, throttling, inject audio, atau stream video pre-transcoded.

### `patch.js` — Postinstall Patcher

Berjalan otomatis via `npm run postinstall`. Menerapkan dua patch ke internal `zapo-js` (idempotent, ditandai marker):

- **Custom Node Override**: mengganti tag XML stanza yang duplikat, bukan menambahkannya (mencegah server menolak stanza yang malformed).
- **Album Collection Support**: menambahkan `WA_ENC_MEDIA_TYPES.COLLECTION = 'collection'` supaya `albumMessage` ter-encode dengan benar.

---

## Persyaratan Sistem

- **Node.js**: Versi 22 atau lebih baru (ES Modules).
- **Sistem Operasi**: Windows, Linux, atau macOS dengan dependensi compiler native (untuk SQLite & WebRTC).
- **Nomor WhatsApp**: Digunakan untuk autentikasi pairing code.

---

## Instalasi & Menjalankan Bot

1. **Clone repository dan pasang dependensi:**
   ```bash
   git clone https://github.com/Jarotttttt/X-BOT.git
   cd X-BOT
   npm install
   ```
   *(Script `patch.js` akan otomatis berjalan setelah instalasi paket)*

2. **Konfigurasi Environment:**
   Buat file `.env` di root direktori (salin dari `.env.example`):
   ```env
   BOT_NUMBER=628xxxxxxxxxx
   SESSION_ID=default
   # Opsional, default ke ./data
   # ICEL_DATA_DIR=/path/ke/data
   ```

3. **Jalankan Bot:**
   ```bash
   npm start
   ```

4. **Tautkan Perangkat:**
   Salin kode pairing yang muncul di terminal, lalu buka WhatsApp di ponsel:
   **Perangkat tertaut** -> **Tautkan perangkat** -> **Tautkan dengan nomor telepon saja**.

---

## Perintah Pengembangan & Pengujian

```bash
# Menjalankan linter
npm run lint

# Menjalankan unit tests
npm test

# Menjalankan patch zapo-js secara manual (jika diperlukan)
node patch.js
```

---

## Lisensi

Proyek ini dilisensikan di bawah [MIT License](LICENSE).
