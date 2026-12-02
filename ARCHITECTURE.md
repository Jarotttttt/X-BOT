# X-BOT Architecture

X-BOT is a high-performance WhatsApp moderation and VOIP automation bot built with Node.js 22+, `zapo-js` (^1.12.2), `@zapo-js/voip` (^1.4.0), `@whiskeysockets/baileys` (^7.0.0 RVO sidecar), and SQLite (`better-sqlite3`).

## Project Layout

```text
.
├── assets/
│   ├── anticall.mp3                # Static payload for audio-only incoming calls & prank-call default
│   ├── anticall_video.mp4          # Video payload for incoming video calls & upgrades
│   └── .cache/                     # Pre-transcoded cache (auto-generated, git-ignored)
│       ├── anticall_video_ready.h264
│       ├── anticall_audio_ready.f32le
│       └── meta.json
├── data/                           # Local SQLite databases (git-ignored)
│   ├── auth.db                     # WhatsApp auth credentials & session keys
│   ├── database.db                 # Application store (contacts, messages, muted, etc.)
│   └── rvo-baileys-auth/           # Baileys RVO companion session credentials
├── patch.js                        # Postinstall monkey-patcher for zapo-js internals
├── src/
│   ├── app.js                      # Application entry, lifecycle, connection loop, event binding
│   ├── config.js                   # Environment validation & store provider setup
│   ├── core/
│   │   └── plugin-registry.js      # Registry for commands & reactions, reaction dedup
│   ├── handlers/
│   │   └── message-router.js       # Router for incoming messages, reactions & text commands
│   ├── features/
│   │   ├── moderation/
│   │   │   ├── silent-delete.js    # ProtocolMessage type 14 + group status silent revocation
│   │   │   └── fake-edit.js        # ProtocolMessage type 14 forced text override + group status revoke
│   │   ├── reactions/
│   │   │   ├── delete.js           # 👾 Silent delete target message
│   │   │   ├── mute.js             # 🤫 Toggle mute target user (LID & PN aware) + isKeyMuted
│   │   │   ├── fake-text.js        # 👍 Save fake text & ❤️ execute fake edit
│   │   │   ├── notify.js           # 💚 Session transparency notify reaction
│   │   │   ├── sticker.js          # ⭐ Save custom sticker & 🗿 sticker annotation spam
│   │   │   └── sprem.js            # 💎 Resend sticker with premium flag
│   │   ├── rvo/
│   │   │   └── baileys-listener.js # Baileys Android 13 companion listener capturing view-once
│   │   ├── commands/
│   │   │   ├── index.js            # registerCommands() — registers all text commands
│   │   │   ├── add-ai.js           # !addai — add Meta AI bot to group
│   │   │   ├── akses.js            # !akses — per-DM / per-group-user command permissions
│   │   │   ├── buss.js             # !buss — business greeting card (externalAdReply)
│   │   │   ├── group-theme.js      # !tema — group theme plugin + command handler
│   │   │   ├── list-bungkam.js     # !listbungkam — list muted users
│   │   │   ├── help.js             # Teks --help semua perintah (sumber tunggal)
│   │   │   ├── menu.js             # !menu / !help — help menu
│   │   │   ├── prank-call.js       # !prankcall / !setprank — outbound VOIP prank call
│   │   │   ├── rvo.js              # !rvo — reveal view-once media (all media formats)
│   │   │   ├── set-pp.js           # !setpp — set bot profile picture (reply / caption / URL)
│   │   │   ├── sprem.js            # !sprem — resend sticker with premium flag
│   │   │   ├── sticker-audio.js    # !sa — video/image/sticker + mono opus audio sticker
│   │   │   ├── sw.js               # !sw / !clearsw — upload & revoke WhatsApp status
│   │   │   ├── sw-music.js         # !swmusic — music status video (--sv audio + reply cover)
│   │   │   └── sw-spam.js          # !swspam — sequential text status spam
│   │   └── voip/
│   │       ├── anti-call.js        # Incoming call handling (whitelist, audio/video/upgrade)
│   │       ├── call-media-stream.js # FFmpeg pipeline feeding live video & PCM audio
│   │       ├── annexb.js           # H.264 Annex-B parser grouping NAL units by AUD
│   │       └── media-policy.js     # Determines if audio injection applies (audio calls only)
│   ├── shared/
│   │   └── utils.js                # Null-safe JID normalization, isSelf checker, unwrapAll, serializers
│   └── storage/
│       ├── database.js             # Open SQLite, PRAGMA tuning, run migrations
│       ├── lru.js                  # Fast in-memory LRU cache
│       ├── migrations/
│       │   ├── 001_initial.js      # Initial schema (STRICT tables)
│       │   └── 002_public_access.js # allowed_user_commands table (STRICT)
│       └── repositories/
│           ├── access-repo.js      # Per-scope, per-user command whitelist (!akses)
│           ├── contact-repo.js     # LID ↔ Phone identity mapping & formatting
│           ├── message-repo.js     # Message persistence, LRU 5000, 3-day retention
│           ├── moderation-repo.js  # muted, fake_text, annotation_sticker
│           └── status-repo.js      # own_statuses
├── tests/                          # Node.js native test runner suites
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
├── main.js                         # Entry point, calls startApp() from src/app.js
└── package.json
```

## Runtime Flow

1. **Bootstrapping**: `main.js` calls `startApp()` from `src/app.js`. Configuration (`BOT_NUMBER`, `SESSION_ID`, optional `ICEL_DATA_DIR`) and the SQLite database are initialized first.
2. **Client Startup**: `WaClient` connects with the `@zapo-js/voip` plugin (`maxConcurrentCalls: 1`) and the group-theme plugin (`markOnlineOnConnect: true`, history sync enabled without requiring full sync). In parallel, `startRvoBaileysListener` starts a lightweight `@whiskeysockets/baileys` companion session (`Browsers.android('13')` once registered, `markOnlineOnConnect: false`, `syncFullHistory: false`) that captures incoming view-once messages into `repos.messages` for `!rvo`.
3. **Contact Tracking**: Every message and call event resolves the participant's LID ↔ Phone identity pair (`extractIdentityPair`) and upserts it into `contacts`.
4. **Message Routing** (`src/handlers/message-router.js`):
   - Messages from muted participants in groups are silently deleted before any other handling.
   - Reactions from the bot account are dispatched through the plugin registry (`dispatchReaction`, with 10s dedup, max 500 recent reactions).
   - Text commands prefixed with `!` (unwrapped via `unwrapAll`) sent by the bot account — or by non-self senders explicitly allowed via `!akses` (`repos.access.isAllowed` with LID ↔ PN alias resolution, excluding `ownerOnly` commands) — are parsed and dispatched through the registry (`dispatchCommand`). `groupOnly` commands are rejected outside groups.
   - `message_addon` events for reactions are handled separately via `handleAddon`.
5. **VOIP Handling**: Incoming calls trigger `src/features/voip/anti-call.js`, checking `ANTICALL_WHITELIST` (LID & PN aware) first, then executing anti-spam throttling, audio injection, or pre-transcoded video playback via WebRTC media tracks. Outbound prank calls are started from `!prankcall` in `src/features/commands/prank-call.js`.
6. **Connection & Shutdown**: Pairing code is requested on `auth_qr` (and by the Baileys RVO sidecar when unregistered). Reconnect uses exponential backoff capped at 30s. On logout, the auth state file is removed. `SIGINT` / `SIGTERM` stop the Baileys sidecar and close the store and the database. `uncaughtException` and `unhandledRejection` are logged, and `debug_client_error` is listened to for full stack traces.

## Plugin Registry (`src/core/plugin-registry.js`)

- `registerCommand({ name, aliases, groupOnly, ownerOnly, help, handler })` — one entry per name plus one per alias.
- `registerReaction({ emojis, handler })` — emojis are normalized (variation selectors stripped) before lookup.
- `dispatchCommand` returns false for unknown commands and for `groupOnly` commands outside groups.
- `dispatchCommand` intercepts `--help` / `-h` / `help` (first arg, or `--help` / `-h` anywhere) before the handler runs and sends the command's `help` text from `src/features/commands/help.js` — so `!sw --help` never uploads a status and `!clearsw --help` never deletes statuses. The intercept runs before the `groupOnly` check, so help works from DM too.
- `dispatchReaction` ignores reactions without text or target id, and drops duplicates within 10s.
- Adding a new command: create a file in `src/features/commands/`, export its handler, add its help text to `src/features/commands/help.js`, and register it in `src/features/commands/index.js`. Do not add a `case` in a router — there is no `command-handler.js` anymore.

## Storage

- `src/storage/database.js` opens `better-sqlite3` with WAL mode, `busy_timeout 5000`, `foreign_keys ON`, `synchronous NORMAL`, and runs migrations by `PRAGMA user_version`.
- `src/storage/migrations/001_initial.js` creates STRICT tables: `fake_text` (id = 1), `annotation_sticker` (id = 1), `muted`, `messages` (UNIQUE `remote_jid, key_id`), `contacts` (`lid_jid` UNIQUE, `pn_jid` UNIQUE), `own_statuses`.
- `src/storage/migrations/002_public_access.js` creates STRICT table `allowed_user_commands` (`scope_jid, user_jid, command`).
- `message-repo.js`: LRU cache of 5000 entries, 3-day retention, prune every hour.
- `contact-repo.js`: status recipients are the stored LID JIDs; `formatContact` renders `+628xxx (Name)`.
- `access-repo.js`: manages per-chat / per-user allowed commands for `!akses`.

## VOIP Pipeline Mechanics

- **Audio Calls**: Accepted -> 1.5s delay -> injects `assets/anticall.mp3` via `loadAudio` -> terminates call when outbound audio finishes (`voip_call_outbound_audio_finished`).
- **Video Calls**: Accepted -> waits for the call to become active (up to 15s) -> 2s delay -> streams pre-transcoded video and audio. Video is scaled to 480p, 24 fps, Baseline H.264 Level 3.1, 1200k; audio is 16kHz mono Float32 PCM. Cache files are `assets/.cache/anticall_video_ready.h264`, `anticall_audio_ready.f32le`, and `meta.json` (validated by source mtime and size). Playback uses FFmpeg stream passthrough mode (`-c:v copy`, `-c:a copy`, `-threads 1`). If cache generation fails, it falls back to realtime transcode.
- **Audio policy**: `media-policy.js` (`shouldLoadIncomingCallAudio`) returns true only for audio calls, so the MP3 payload is never loaded for video calls.
- **Upgrades**: Audio-to-video upgrade requests (`UpgradeRequestV2`) are automatically accepted and immediately switch to video streaming.
- **Anti-spam**: `CALL_COOLDOWN_MS = 10_000` per caller JID; repeat calls within the window are rejected.
- **Prank calls**: `!prankcall` dials a phone JID (resolved via contacts when possible), waits for `CallState.Active`, injects the custom audio (`assets/prankcall_custom.mp3` if present, otherwise `assets/anticall.mp3`) after 1s, and ends the call when the audio finishes. Timeout is audio duration + 15s, or 60s if the duration cannot be detected.

## Verification & Development

- `npm start` — Start the bot via `main.js`.
- `npm run lint` — Lint the codebase with ESLint.
- `npm test` — Run Node.js native test runner suites.
- `node patch.js` — Manually re-apply zapo-js patches (automatically executed via `npm install`).
