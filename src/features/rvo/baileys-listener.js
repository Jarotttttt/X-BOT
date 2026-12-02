import fs from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import makeWASocket, {
  Browsers,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  useMultiFileAuthState,
} from "@whiskeysockets/baileys";
import pino from "pino";

const VIEW_ONCE_MEDIA_KEYS = [
  "imageMessage",
  "videoMessage",
  "ptvMessage",
  "audioMessage",
  "documentMessage",
  "stickerMessage",
];

export function isViewOncePayload(message) {
  let cur = message;
  for (let i = 0; i < 6 && cur; i++) {
    const vo =
      cur.viewOnceMessage ||
      cur.viewOnceMessageV2 ||
      cur.viewOnceMessageV2Extension;
    if (vo?.message) return true;

    const wrap =
      cur.ephemeralMessage ||
      cur.documentWithCaptionMessage ||
      cur.editedMessage;
    if (wrap?.message) {
      cur = wrap.message;
      continue;
    }
    break;
  }

  if (!cur) return false;
  return VIEW_ONCE_MEDIA_KEYS.some((k) => Boolean(cur[k]?.viewOnce));
}

/**
 * Menjalankan sesi pendamping Baileys beridentitas Android (Browser.android('13'))
 * yang khusus menangkap pesan view-once masuk dan menyimpannya ke repos.messages.
 */
export function startRvoBaileysListener({ cfg, repos }) {
  const authDir = cfg?.path?.rvoAuthDir;
  if (!authDir || !cfg?.botNumber || !repos?.messages) {
    return { stop: async () => {} };
  }

  const silentLogger = pino({ level: "silent" });
  let stopped = false;
  let sock = null;
  let reconnectTimer = null;
  let reconnectAttempt = 0;
  let pairingRequested = false;

  async function connect() {
    if (stopped) return;

    try {
      await fs.mkdir(authDir, { recursive: true });
      const { state, saveCreds } = await useMultiFileAuthState(authDir);
      const { version } = await fetchLatestBaileysVersion().catch(() => ({}));

      // Web saat pairing (Android mematahkan pairing code), Android setelah terdaftar.
      const browser = state.creds.registered
        ? Browsers.android("13")
        : ["Ubuntu", "Chrome", "20.0.04"];

      sock = makeWASocket({
        ...(version ? { version } : {}),
        auth: {
          creds: state.creds,
          keys: makeCacheableSignalKeyStore(state.keys, silentLogger),
        },
        browser,
        logger: silentLogger,
        markOnlineOnConnect: false,
        syncFullHistory: false,
        shouldSyncHistoryMessage: () => false,
        generateHighQualityLinkPreview: false,
        getMessage: async (key) => {
          const stored =
            repos.messages.get(key?.remoteJid, key?.id) ??
            repos.messages.getByKeyId(key?.id);
          return stored?.message ?? undefined;
        },
      });

      sock.ev.on("creds.update", saveCreds);

      sock.ev.on("messages.upsert", ({ messages }) => {
        for (const msg of messages || []) {
          if (!msg?.key?.id || !msg?.message) continue;
          if (!isViewOncePayload(msg.message)) continue;
          try {
            repos.messages.insert(msg);
          } catch (err) {
            console.error("[rvo-sidecar] gagal simpan view-once:", err?.message || err);
          }
        }
      });

      sock.ev.on("connection.update", async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if ((qr || connection === "connecting") && !state.creds.registered && !pairingRequested) {
          pairingRequested = true;
          void (async () => {
            try {
              await delay(2500);
              if (stopped || state.creds.registered) return;
              const code = await sock.requestPairingCode(cfg.botNumber);
              const formatted = code?.match(/.{1,4}/g)?.join("-") || code;
              console.log(`[rvo-sidecar] pairing code (linked device ke-2): ${formatted}`);
            } catch (err) {
              pairingRequested = false;
              console.error("[rvo-sidecar] pairing gagal:", err?.message || err);
            }
          })();
        }

        if (connection === "open") {
          reconnectAttempt = 0;
          pairingRequested = false;
          console.log(
            `[rvo-sidecar] connected (${state.creds.registered ? "Android 13" : "pairing"})`,
          );
          return;
        }

        if (connection === "close") {
          const statusCode = lastDisconnect?.error?.output?.statusCode;
          if (statusCode === DisconnectReason.loggedOut) {
            console.warn("[rvo-sidecar] logged out, menghapus sesi rvo-baileys-auth...");
            await fs.rm(authDir, { recursive: true, force: true }).catch(() => {});
            pairingRequested = false;
          }

          if (stopped || reconnectTimer) return;
          const isRestartReq = statusCode === DisconnectReason.restartRequired;
          const waitMs = isRestartReq ? 1000 : Math.min(30_000, 1000 * 2 ** reconnectAttempt);
          if (!isRestartReq) reconnectAttempt += 1;

          reconnectTimer = globalThis.setTimeout(() => {
            reconnectTimer = null;
            void connect();
          }, waitMs);
        }
      });
    } catch (err) {
      console.error("[rvo-sidecar] gagal start:", err?.message || err);
      if (!stopped && !reconnectTimer) {
        const waitMs = Math.min(30_000, 1000 * 2 ** reconnectAttempt);
        reconnectAttempt += 1;
        reconnectTimer = globalThis.setTimeout(() => {
          reconnectTimer = null;
          void connect();
        }, waitMs);
      }
    }
  }

  void connect();

  return {
    stop: async () => {
      stopped = true;
      if (reconnectTimer) {
        globalThis.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      try {
        sock?.end?.();
      } catch {
        // ignore
      }
    },
  };
}
