# X-BOT — Knowledge Base & Agent Memory

X-BOT is a high-performance WhatsApp moderation and VOIP automation bot built with Node.js 22+, `zapo-js`, `@zapo-js/voip`, and SQLite.

## Core Stack & Environment
- **Runtime**: Node.js >= 22 (ES modules `"type": "module"`)
- **Core Library**: `zapo-js` (^1.12.2)
- **VOIP Plugin**: `@zapo-js/voip` (^1.4.0) with `@roamhq/wrtc`, `libmlow-wasm-fork`, `ffmpeg-static`
- **Database**: `better-sqlite3` (WAL mode) and `@zapo-js/store-sqlite`
- **Image Processing**: `sharp` (JPEG compress for profile picture and status images)
- **Entry Points**:
  - `main.js`: calls `startApp()` from `src/app.js`
  - `src/app.js`: Main application lifecycle, socket connection, pairing, reconnect loop, shutdown, and `debug_client_error` listener
- **Environment Variables** (`.env`):
  - `BOT_NUMBER`: WhatsApp phone number for pairing (e.g. `628xxxxxxxxxx`)
  - `SESSION_ID`: Identifier for session state (e.g. `default`)
  - `ICEL_DATA_DIR` *(optional)*: Path to data directory (defaults to `./data`)

## Architecture & Data Flow
```text
.
├── assets/
│   ├── anticall.mp3              # Audio payload for audio-only incoming calls & prank-call default
│   ├── anticall_video.mp4        # Video payload for incoming video calls & upgrades
│   └── .cache/                   # Pre-transcoded H.264 (.h264) + PCM (.f32le) — auto-generated
├── data/                         # Local database files (ignored in git)
│   ├── auth.db                   # Zapo-js auth/crypto credentials & session state
│   └── database.db               # Application database (better-sqlite3)
├── patch.js                      # Postinstall monkey-patcher for zapo-js customNodes & album collection
├── src/
│   ├── app.js                    # WaClient setup, pairing, reconnect loop, shutdown, debug_client_error listener
│   ├── config.js                 # Environment validation and store provider configuration
│   ├── core/
│   │   └── plugin-registry.js    # Registry for commands & reactions, reaction dedup (10s, max 500)
│   ├── handlers/
│   │   └── message-router.js     # Router: muted guard, reaction dispatch, command dispatch (prefix "!")
│   ├── features/
│   │   ├── moderation/
│   │   │   ├── silent-delete.js  # ProtocolMessage type 14 + status message silent revocation
│   │   │   └── fake-edit.js      # ProtocolMessage type 14 forced text override
│   │   ├── reactions/
│   │   │   ├── delete.js         # 👾 Silent delete reaction handler
│   │   │   ├── mute.js           # 🤫 Toggle mute + isKeyMuted helper (LID-aware)
│   │   │   ├── fake-text.js      # 👍 Save fake text + ❤️ fake edit reaction handlers
│   │   │   ├── notify.js         # 💚 Session transparency notify reaction handler
│   │   │   ├── sticker.js        # ⭐ Save custom sticker + 🗿 sticker annotation spam
│   │   │   └── sprem.js          # 💎 Resend sticker with premium flag
│   │   ├── commands/
│   │   │   ├── index.js          # registerCommands() — registers all text commands
│   │   │   ├── add-ai.js         # !addai — tambah Meta AI ke grup
│   │   │   ├── buss.js           # !buss — business greeting card
│   │   │   ├── group-theme.js    # !tema — group theme plugin + command handler (49 presets)
│   │   │   ├── list-bungkam.js   # !listbungkam — daftar user yang di-mute
│   │   │   ├── menu.js           # !menu / !help — menu ringkas bantuan bot
│   │   │   ├── prank-call.js     # !prankcall / !setprank — outbound VOIP prank call
│   │   │   ├── rvo.js            # !rvo — reveal media view-once (semua format)
│   │   │   ├── set-pp.js         # !setpp — ganti foto profil bot (reply gambar saja)
│   │   │   ├── sprem.js          # !sprem — resend sticker with premium flag
│   │   │   ├── sw.js             # !sw / !clearsw — upload & revoke status WhatsApp
│   │   │   ├── sw-music.js       # !swmusic — music status video
│   │   │   └── sw-spam.js        # !swspam — sequential text status spam
│   │   └── voip/
│   │       ├── anti-call.js      # Incoming call handling (audio/video/upgrade)
│   │       ├── call-media-stream.js # FFmpeg pipeline feeding live video & PCM audio
│   │       ├── annexb.js         # H.264 Annex-B parser grouping NAL units by AUD
│   │       └── media-policy.js   # Determines if audio injection applies (audio calls only)
│   ├── shared/
│   │   └── utils.js              # JID normalization (null-safe), isSelf checker, unwrapAll, serializers
│   └── storage/
│       ├── database.js           # SQLite open, PRAGMA tuning, run migrations
│       ├── lru.js                # Fast in-memory LRU cache
│       ├── migrations/
│       │   └── 001_initial.js    # Initial schema (STRICT tables)
│       └── repositories/
│           ├── contact-repo.js   # LID-to-phone contact tracking, resolution & formatting
│           ├── message-repo.js   # Message store with LRU 5000 and 3-day retention
│           ├── moderation-repo.js # muted, fake_text, annotation_sticker
│           └── status-repo.js    # own_statuses
└── tests/                        # Node.js native test runner suites
    ├── database.test.js
    ├── features.test.js
    ├── lru-cache.test.js
    ├── plugin-registry.test.js
    ├── setup.js
    ├── voip-annexb.test.js
    ├── voip-anti-call.test.js
    ├── voip-call-media-stream.test.js
    └── voip-media-policy.test.js
```

## Database Schema (`data/database.db`)
Defined in `src/storage/migrations/001_initial.js` (STRICT tables):
- `messages`: Stores incoming messages (excluding protocol/reaction messages) for up to 3 days (`RETENTION_MS = 3 days`, pruned hourly). Indexed on `key_id` and `timestamp`. Unique on (`remote_jid`, `key_id`).
- `contacts`: Stores mappings between WhatsApp LIDs (`lid_jid`), Phone numbers (`pn_jid`), and `push_name`.
- `muted`: Stores JIDs of participants muted via reaction (`jid TEXT PRIMARY KEY`, `updated_at`).
- `fake_text`: Single-row table (`id = 1`) storing the custom fake edit template text.
- `annotation_sticker`: Single-row table (`id = 1`) storing raw serialized sticker message for annotation spam.
- `own_statuses`: Stores message IDs of WhatsApp statuses uploaded by the bot (`id TEXT PRIMARY KEY, timestamp INTEGER NOT NULL`).

## Moderation Reaction Triggers
Triggered exclusively by reactions from the bot account (`isSelf(key, sock)`). Dispatched by `src/handlers/message-router.js` through `src/core/plugin-registry.js` (dedup 10s):
- 👾 : **Silent Delete** — [`reactions/delete.js`] Deletes the target message in a group silently using status message manipulation and immediate revocation.
- 🤫 : **Toggle Mute** — [`reactions/mute.js`] Adds/removes target participant to `muted` table (resolves both LID and phone number). Deletes target message and subsequent messages.
- 👍 : **Save Fake Text** — [`reactions/fake-text.js`] Fetches target message text from the message store and saves it to `fake_text` as the template.
- ❤️ / ❤ : **Fake Edit** — [`reactions/fake-text.js`] Edits target message to the saved `fake_text` (or fallback `"HIDUP JOKOWI!"`).
- 💚 : **Notify Reaction** — [`reactions/notify.js`] Fires 5 rapid reactions with `sessionTransparencyMetadata`, 500ms apart.
- ⭐ / ⭐️ : **Save Custom Sticker** — [`reactions/sticker.js`] Saves target message's sticker into `annotation_sticker`.
- 🗿 : **Sticker Annotation Spam** — [`reactions/sticker.js`] Dispatches 20 sticker messages linked to the target message via `associationType: 11` (parentMessageKey) at 200ms intervals.
- 💎 : **Sticker Premium (reaction)** — [`reactions/sprem.js`] Resends the target sticker with the premium flag, falling back to a normal sticker send on failure.

## Text Command System
Triggered exclusively by messages from the bot account (`isSelf(key, sock)`). Prefix: `!`.
Router: `src/handlers/message-router.js` + `src/core/plugin-registry.js`. Tambah command baru: buat file di `src/features/commands/`, export handler-nya, lalu daftarkan di `src/features/commands/index.js` lewat `registry.registerCommand({ name, aliases, groupOnly, help, handler })` — jangan lupa tambah teks bantuannya di `src/features/commands/help.js`.

Semua perintah mendukung `!<perintah> --help` (juga `-h`, atau `help` sebagai argumen pertama) dan `!help <perintah>`. Bantuan dicegat di `plugin-registry.js` sebelum handler berjalan, jadi `!sw --help` tidak mengupload status dan `!clearsw --help` tidak menghapus status.

- `!menu` / `!help` : **Menu Bantuan** — [`commands/menu.js`] Menampilkan menu ringkas bot. `!menu <perintah>` / `!help <perintah>` menampilkan bantuan perintah itu.
- `!addai` : **Add Meta AI** — [`commands/add-ai.js`] Tambah Meta AI (`867051314767696@bot`) ke grup. Hanya di grup.
- `!setpp` : **Set Profile Picture** — [`commands/set-pp.js`] Ganti foto profil bot. Mendukung 3 metode: reply gambar, kirim gambar dengan caption `!setpp`, atau `!setpp https://example.com/foto.jpg` (maks. 10 MiB, harus bertipe gambar). Compress ke JPEG 720×720 quality 80 via `sharp` sebelum upload.
- `!rvo` : **Reveal View-Once** — [`commands/rvo.js`] Mengunduh dan mengirim ulang media sekali-lihat (view-once) menjadi media biasa (gambar, video, audio/PTT, PTV, dokumen, stiker). Cara pakai: reply ke pesan view-once dengan `!rvo`.
- `!sw` : **Status WhatsApp** — [`commands/sw.js`] Upload status WhatsApp (teks / media). Sub-commands: `!sw hapus` (hapus status terakhir), `!sw clear` / `!clearsw` (hapus semua status aktif 24 jam terakhir, bisa dibatalkan dengan `!sw clear stop`). Gambar dioptimasi maks. 1280px JPEG 80, audio dikonversi ke Opus Ogg 48kHz mono 64k. Penerima: kontak LID yang tersimpan.
- `!swspam` : **Spam Status WhatsApp** — [`commands/sw-spam.js`] Upload status teks berurutan, default 100 kalau jumlah tidak diisi. Template mendukung `{n}`. Jeda 600ms. Berhenti dengan `!swspam stop`.
- `!swmusic` : **Status Musik** — [`commands/sw-music.js`] Membuat status video musik 720×1280 (maks. 25 detik) dari audio yang di-reply (atau `assets/anticall.mp3`) dan cover dari gambar yang di-reply (atau foto profil bot). Format: `!swmusic Judul | Artis`.
- `!buss` / `!card` : **Business Greeting Card** — [`commands/buss.js`] Mengirim kartu sapaan bisnis (`externalAdReply`). Format pipe `teks | judul | body` atau flag `--text`, `--title`, `--body`, `--url`, `--img`.
- `!sprem` : **Sticker Premium** — [`commands/sprem.js`] Reply stiker dengan `!sprem [nomor]` untuk mengirim ulang stiker itu dengan flag premium.
- `!listbungkam` / `!listmute` : **Daftar Bungkam** — [`commands/list-bungkam.js`] Menampilkan daftar user yang di-mute beserta waktunya (WIB).
- `!prankcall` / `!setprank` : **Prank Call** — [`commands/prank-call.js`] `!prankcall <nomor / @tag>` melakukan panggilan VOIP dan menyuntikkan audio prank saat diangkat. `!setprank` menyimpan audio VN yang di-reply sebagai `assets/prankcall_custom.mp3`.
- `!tema` / `!theme` / `!thema` : **Tema Grup** — [`commands/group-theme.js`] Mengubah tema / wallpaper grup. 49 preset, warna hex / nama warna, gambar via reply atau URL, bubble, dan reset. Hanya di grup, hanya admin / pembuat grup / owner. Bot harus jadi admin kalau grup membatasi perubahan info. Di `index.js` command ini didaftarkan dengan `owners: []`.

**API zapo-js penting untuk commands:**
- `sock.message.send(jid, { type: 'text', text })` — kirim pesan teks
- `sock.message.downloadBytes(event.message)` — download media dari message object (bukan event wrapper)
- `sock.message.downloadBytes(quotedMessage)` — download media dari quoted message
- `sock.group.addParticipants(groupJid, [jid])` — tambah participant ke grup
- `sock.profile.setProfilePicture(buffer)` — set foto profil bot

## VOIP Anti-Call Mechanics
- Single concurrent call policy (`maxConcurrentCalls: 1`).
- **Caller Anti-Spam Cooldown**: Throttles rapid repeat calls from the same JID (`CALL_COOLDOWN_MS = 10_000`), rejecting spam calls before initiating media pipelines.
- **Auto Pre-Transcoding Cache (`assets/.cache`)**: On startup, generates pre-transcoded Baseline H.264 video (`anticall_video_ready.h264`, 480p, 24 fps, Level 3.1, 1200k) and 16kHz mono Float32 audio (`anticall_audio_ready.f32le`), validated by source mtime/size in `meta.json`. Real-time playback runs via FFmpeg in stream passthrough mode (`-c:v copy` and `-c:a copy` with `-threads 1`). Falls back gracefully to dynamic transcode if cache generation fails.
- **Audio Calls**: Accepted -> 1.5s delay -> injects `assets/anticall.mp3` -> ends call when outbound audio finishes. Audio injection only applies to audio calls (`media-policy.js`).
- **Video Calls**: Accepted -> waits for active state (up to 15s) -> 2s delay -> streams cached video/audio -> ends call upon clip completion. MP3 is NEVER loaded for video calls.
- **Upgrade Requests (`UpgradeRequestV2`)**: Automatically accepted, immediately triggers video/audio stream.
- **Prank Calls**: Outbound calls from `!prankcall` wait for `CallState.Active`, inject custom/default audio after 1s, and end when audio finishes. Timeout is audio duration + 15s, or 60s if duration is unknown.

## patch.js — Postinstall Patcher
Runs automatically via `npm run postinstall`. Applies two patches to `zapo-js` internals (idempotent, marked):
- **Custom Node Override**: Replaces duplicate XML stanza tags instead of pushing them (prevents server rejection of malformed stanzas).
- **Album Collection Support**: Adds `WA_ENC_MEDIA_TYPES.COLLECTION = 'collection'` so `albumMessage` is encoded correctly.

## Contact Resolution (LID ↔ Phone Number)
Every incoming message and VOIP call captures the sender's identity pair (`lid_jid` ↔ `pn_jid`) via `extractIdentityPair()` and persists it to the `contacts` table. This enables:
- Mute checks that work regardless of whether WA delivers the message via LID or phone JID.
- Anti-call logs showing human-readable `+628xxx (Name)` instead of raw LID strings.
- Status recipients are the stored LID JIDs.

## Known Issues & Fixes
- **`toUserJid` null guard** (`src/shared/utils.js`): WA server occasionally delivers messages where `key.participant` and `key.remoteJid` are both `undefined` (e.g. system/protocol messages). Without a guard, this propagates into `zapo-js`'s `jid.indexOf('@')` and throws `TypeError`. Fixed by returning `null` early if the input is not a valid JID string containing `@`.
- **`debug_client_error` listener** (`src/app.js`): Listens to zapo-js's internal `debug_client_error` event to capture full stack traces from decode errors — previously these were swallowed by Pino with only `message` field logged (no stack).
- **`downloadBytes` source** (`src/features/commands/set-pp.js`): `sock.message.downloadBytes()` expects a **message object** (`event.message` or `quotedMessage`), NOT the full event wrapper. Passing the full event causes `message has no downloadable media` error.
## Verification & Development Commands
- `npm start` -> Start bot via `main.js`
- `npm run lint` -> Run ESLint
- `npm test` -> Run Node.js native tests (`node --import=./tests/setup.js --test`)
- `node patch.js` -> Manually re-apply zapo-js patches (runs automatically on `npm install`)
