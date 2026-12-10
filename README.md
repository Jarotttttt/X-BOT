<div align="center">
  <h1>⚡ X-BOT — WhatsApp Moderation & VOIP Bot</h1>
  <p><b>High-performance WhatsApp bot built on zapo-js for group moderation, command automation, WhatsApp status management, and VOIP call handling.</b></p>

  [![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
  [![zapo-js](https://img.shields.io/badge/Engine-zapo--js-7C3AED?style=flat-square)](https://zapo.to/)
  [![License](https://img.shields.io/badge/License-MIT-F59E0B?style=flat-square)](LICENSE)
</div>

---

## Core Features

All text commands (`!`) and moderation reactions are triggered by the **bot's own account** by default (except commands explicitly delegated to specific users or chats via `!akses`). Routing lives in `src/handlers/message-router.js` and registration in `src/core/plugin-registry.js` (with 10-second reaction deduplication capped at the last 500 reactions).

### 1. Emoji Reaction Moderation

| Reaction | Action & Behavior |
| :---: | :--- |
| 👾 | **Silent Delete** — Silently deletes the target message (groups only). Sends a temporary `groupStatusMessageV2`, edits it using `ProtocolMessage` type 14, and revokes the temporary message with `is_group_status` metadata. |
| 🤫 | **Toggle Mute** — Toggles mute status for the target message sender (groups only, LID & phone number aware). Deletes the target message silently on mute, and automatically deletes future messages from muted users. |
| 👍 | **Save Fake Text** — Reads text from the target message (via the message store) and saves it as a fake-edit template in the database. |
| ❤️ / ❤ | **Fake Edit** — Replaces the target message text with the saved template and revokes the temporary status (groups only). |
| 💚 | **Notify Reaction** — Sends 5 reactions with WhatsApp session transparency metadata (`sessionTransparencyMetadata`) spaced 500ms apart. |
| ⭐ | **Save Custom Sticker** — Saves the target sticker into the database as an annotation sticker payload. |
| 🗿 | **Sticker Annotation Spam** — Sends 20 stickers linked to the target message via message association (`associationType: 11`) at 200ms intervals. |
| 💎 | **Sticker Premium (Reaction)** — Resends the target sticker with the premium flag enabled, falling back to a standard sticker if delivery fails. |

### 2. Text Command System (`!`)

Every command supports built-in help: pass `!<command> --help` (or `-h`, or `help` as the first argument), e.g., `!sw --help` or `!tema --help`. Help can also be opened via `!help <command>`. Help requests are intercepted in `src/core/plugin-registry.js` before handler execution (using copy defined in `src/features/commands/help.js`).

| Command | Description |
| :--- | :--- |
| `!menu` / `!help` | Displays a concise bot menu, or shows help for a specific command with `!help <command>`. |
| `!addai` | **Add Meta AI to Group** — Adds the Meta AI account (`867051314767696@bot`) to the active group (groups only). |
| `!setpp` | **Change Bot Profile Picture** — Supports replying to an image with `!setpp`, sending an image with caption `!setpp`, or passing an image URL. Resizes and compresses to 720×720 JPEG (quality 80) via `sharp` (10 MiB max for URLs). |
| `!rvo` | **Reveal View-Once** — Reply to a view-once message with `!rvo` (or `!rvo --dm` to send to self chat). Aliases: `!vv`, `!vo`, `!viewonce`. Powered by `@whiskeysockets/baileys` (`Browsers.android('13')`) capturing view-once payloads into the database. Supports images, videos, audio/PTT, PTV, documents, and stickers. |
| `!sa` / `!stickeraudio` | **Sticker Audio** — Combines video/image/sticker media with mono audio into an animated sticker. Reply to audio/video/sticker with `!sa --save` (`--sv`) to cache audio for 24h, then reply to media with `!sa [flags]`. Flags: `--crop`, `--prem`, `--static`, `--mirror`, `--fps N`, `--dur N`, `--q N`. |
| `!akses` / `!allow` | **Public Access Control** *(owner only)* — Grants specific commands to other users (`list`, `add`, `del`, `clear`). Example: `!akses add @user sa sprem` or `!akses add 628xxx sa sprem`. |
| `!sw <text>` | **Upload WhatsApp Status** — Posts a text status, or reply to image/video/audio with `!sw [caption]`. Images are resized up to 1280px JPEG (q80), audio converted to Opus Ogg 48kHz mono 64k. Sent to all LID contacts stored in the database. |
| `!sw hapus` | Deletes the most recent status uploaded by the bot in the current session. |
| `!sw clear` / `!sw hapus semua` | Deletes all active statuses from the last 24 hours (can be stopped with `!sw clear stop`). |
| `!clearsw` | Alias to clear statuses. Other aliases: `!swclear`, `!delsw`, `!hapussw`. |
| `!swspam [count] [text]` | **Status Spam** — Posts sequential text statuses (defaults to 100), supporting `{n}` numbering at 600ms intervals. Stop via `!swspam stop`. |
| `!swmusic [title \| artist]` | **Music Status** — Generates a 720×1280 video status (max 25s). Save audio first via `!swmusic --sv` (24h), then reply to an image with `!swmusic [title \| artist]`. |
| `!buss` / `!card` | **Business Greeting Card** — Sends an `externalAdReply` business card (`!buss text \| title \| body` or `--text`, `--title`, `--body`, `--url`, `--img`). |
| `!sprem [number]` | **Sticker Premium (Command)** — Resends a replied sticker with the premium flag (optionally to a target number), falling back to a standard sticker on failure. |
| `!listbungkam` / `!listmute` | Lists currently muted users with timestamps (WIB). |
| `!prankcall <number / @tag>` | **Prank Call** — Places an outbound VOIP voice call and injects prank audio on answer (default: `assets/anticall.mp3`; timeout: audio duration + 15s, or 60s fallback). |
| `!setprank` / `!setsuara` | **Set Prank Audio** — Reply to an audio/voice note with `!setprank` to save it as `assets/prankcall_custom.mp3`. |
| `!tema` / `!theme` / `!thema` | **Group Theme** — Changes the group theme/wallpaper (groups only, restricted to admins/creator/owner). Supports 49 presets (`!tema list`), colors (`!tema #FF2400`), preset+bubble, or image/URL (`--dim=0.5`, max 10 MiB / 20 MP). |

### 3. Incoming Call Handling (VOIP Anti-Call)

Incoming calls are handled automatically by the WebRTC VOIP subsystem (`src/features/voip/anti-call.js`, `call-media-stream.js`, `annexb.js`, `media-policy.js`):

- **Single Concurrent Call:** `maxConcurrentCalls: 1`.
- **Whitelist:** Numbers listed in `ANTICALL_WHITELIST` (LID & PN aware) bypass auto-answer so they ring normally.
- **Anti-Spam Throttling:** Repeated calls from the same caller within 10 seconds are rejected automatically.
- **Voice Calls:** Auto-answers -> waits 1.5s -> injects `assets/anticall.mp3` into the WebRTC audio track -> hangs up upon completion.
- **Video Calls:** Auto-answers -> waits up to 15s for active state -> waits 2s -> streams pre-transcoded 480p 24fps Baseline H.264 Level 3.1 + 16kHz mono Float32 PCM cached in `assets/.cache/` (falling back to real-time transcoding if cache generation fails).
- **Call Upgrades:** Audio-to-video upgrade requests (`UpgradeRequestV2`) are automatically accepted and switch to the video stream.

---

## Project Structure

```text
.
├── assets/                         # Audio and video assets for calls
│   ├── anticall.mp3                # Default incoming call & prank call audio
│   ├── anticall_video.mp4          # Source video for incoming video calls
│   └── .cache/                     # Pre-transcoded H.264 & PCM cache (git-ignored)
├── data/                           # SQLite databases & sessions (git-ignored)
│   ├── auth.db                     # WhatsApp auth credentials & session keys
│   ├── database.db                 # App database (contacts, messages, muted, etc.)
│   └── rvo-baileys-auth/           # Companion Baileys session (Android 13 for RVO)
├── src/
│   ├── app.js                      # App lifecycle, connection, pairing, and event listeners
│   ├── config.js                   # Environment validation & store configuration
│   ├── core/
│   │   └── plugin-registry.js      # Command & reaction registry with deduplication
│   ├── handlers/
│   │   └── message-router.js       # Incoming message, reaction, and command router
│   ├── features/
│   │   ├── moderation/             # silent-delete.js, fake-edit.js
│   │   ├── reactions/              # delete.js, mute.js, fake-text.js, notify.js, sticker.js, sprem.js
│   │   ├── rvo/                    # baileys-listener.js (Android 13 companion for view-once)
│   │   ├── commands/               # Command modules (akses, buss, group-theme, rvo, sa, sw, etc.)
│   │   └── voip/                   # anti-call.js, call-media-stream.js, annexb.js, media-policy.js
│   ├── shared/
│   │   └── utils.js                # Null-safe JID normalization, isSelf, unwrapAll, serialization
│   └── storage/
│       ├── database.js             # SQLite initialization, PRAGMA setup, and migrations
│       ├── lru.js                  # Fast in-memory LRU cache
│       ├── migrations/             # 001_initial.js, 002_public_access.js
│       └── repositories/           # access, contact, message, moderation, status repositories
├── tests/                          # Native Node.js unit test suite
├── main.js                         # Entry point calling startApp()
├── patch.js                        # Automatic idempotent zapo-js postinstall patcher
├── package.json
├── ARCHITECTURE.md
└── README.md
```

### Database (`data/database.db`)

Schema migrations in `src/storage/migrations/` define STRICT SQLite tables:
- `messages`: Stored incoming messages for moderation & RVO (3-day retention cleaned hourly + 5,000-entry in-memory LRU).
- `contacts`: LID ↔ phone number mappings (`lid_jid`, `pn_jid`, `push_name`).
- `muted`: Muted participant JIDs.
- `fake_text` & `annotation_sticker`: Single-row (`id = 1`) stored moderation payloads.
- `own_statuses`: Uploaded WhatsApp status IDs.
- `allowed_user_commands`: Delegated command permissions per `(scope_jid, user_jid, command)`.

### `patch.js` — Postinstall Patcher

Runs automatically via `npm run postinstall` to apply two idempotent patches to `zapo-js`:
- **Custom Node Override:** Replaces duplicate XML stanza tags instead of appending them.
- **Album Collection Support:** Adds `WA_ENC_MEDIA_TYPES.COLLECTION = 'collection'` so `albumMessage` encodes properly.

---

## Requirements

- **Node.js:** v22 or later (ES Modules)
- **Operating System:** Windows, Linux, or macOS with native build tools (for `better-sqlite3` and `@roamhq/wrtc`)
- **WhatsApp Account:** Required for pairing/QR authentication

---

## Installation & Usage

1. **Clone the repository and install dependencies:**
   ```bash
   git clone https://github.com/Jarotttttt/X-BOT.git
   cd X-BOT
   npm install
   ```
   *(Runs `patch.js` automatically after install)*

2. **Configure environment variables:**
   Copy `.env.example` to `.env`:
   ```env
   BOT_NUMBER=628xxxxxxxxxx
   SESSION_ID=default
   # Optional, defaults to ./data
   # ICEL_DATA_DIR=/path/to/data
   ```

3. **Start the bot:**
   ```bash
   npm start
   ```

4. **Link device:** Scan or pair via WhatsApp **Linked Devices** in the terminal prompt.

---

## Development & Testing

```bash
# Run ESLint
npm run lint

# Run unit tests
npm test

# Re-apply zapo-js patches manually if needed
node patch.js
```

---

## License

Licensed under the [MIT License](LICENSE).
