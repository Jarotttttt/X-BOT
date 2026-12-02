import fs from "node:fs/promises";
import path from "node:path";
import { clearTimeout } from "node:timers";

import { createPinoLogger, WaClient } from "zapo-js";
import { voipPlugin } from "@zapo-js/voip";
import { WebSocket } from "ws";

import { loadConfig } from "./config.js";
import { createPluginRegistry } from "./core/plugin-registry.js";
import { createDatabase } from "./storage/database.js";
import { createMessageRepo } from "./storage/repositories/message-repo.js";
import { createContactRepo } from "./storage/repositories/contact-repo.js";
import { createModerationRepo } from "./storage/repositories/moderation-repo.js";
import { createStatusRepo } from "./storage/repositories/status-repo.js";
import { createAccessRepo } from "./storage/repositories/access-repo.js";
import { createMessageRouter } from "./handlers/message-router.js";
import { registerCommands } from "./features/commands/index.js";
import { registerDeleteReaction } from "./features/reactions/delete.js";
import { registerMuteReaction } from "./features/reactions/mute.js";
import { registerFakeTextReactions } from "./features/reactions/fake-text.js";
import { registerNotifyReaction } from "./features/reactions/notify.js";
import { registerStickerReactions } from "./features/reactions/sticker.js";
import { registerSpremReaction } from "./features/reactions/sprem.js";
import { bindVoipEvents } from "./features/voip/anti-call.js";
import { createGroupThemePlugin } from "./features/commands/group-theme.js";
import { startRvoBaileysListener } from "./features/rvo/baileys-listener.js";
import { isSelf, toTimestamp } from "./shared/utils.js";

process.on("uncaughtException", (err) => {
  console.error("[uncaught-exception]", err?.stack || err?.message || err);
});

process.on("unhandledRejection", (reason) => {
  console.error("[unhandled-rejection]", reason);
});

globalThis.WebSocket = WebSocket;

export async function startApp() {
  const cfg = loadConfig();
  const logger = await createPinoLogger({ level: "error" });

  await fs.mkdir(path.dirname(cfg.path.authState), { recursive: true });

  const db = createDatabase(cfg.path.database);
  const repos = {
    messages: createMessageRepo(db),
    contacts: createContactRepo(db),
    moderation: createModerationRepo(db),
    statuses: createStatusRepo(db),
    access: createAccessRepo(db),
  };

  const registry = createPluginRegistry();
  registerCommands(registry);
  registerDeleteReaction(registry);
  registerMuteReaction(registry);
  registerFakeTextReactions(registry);
  registerNotifyReaction(registry);
  registerStickerReactions(registry);
  registerSpremReaction(registry);

  const router = createMessageRouter({ registry, repos, cfg });

  const sock = new WaClient(
    {
      sessionId: cfg.sessionId,
      store: cfg.store,
      markOnlineOnConnect: true,
      history: {
        enabled: true,
        requireFullSync: false,
      },
      addons: {
        autoDecrypt: true,
        persistAllSecrets: true,
      },
      plugins: [voipPlugin({ maxConcurrentCalls: 1 }), createGroupThemePlugin()],
    },
    logger,
  );

  let pairingRequested = false;
  let reconnectTimer = null;
  let reconnectAttempt = 0;

  async function requestPairingCode() {
    try {
      const code = await sock.auth.requestPairingCode(cfg.botNumber);
      console.log(`pairing code: ${code.match(/.{1,4}/g).join("-")}`);
    } catch (err) {
      pairingRequested = false;
      console.error("[bot] pairing failed:", err);
    }
  }

  sock.on("auth_qr", () => {
    if (pairingRequested) return;
    pairingRequested = true;
    void requestPairingCode();
  });

  sock.on("auth_paired", ({ credentials }) => {
    console.log("paired as", credentials.meJid);
  });

  sock.on("debug_client_error", ({ error }) => {
    console.error("[wa-internal-error]", error?.stack || error?.message || error);
  });

  sock.on("connection", (event) => {
    if (event.status === "open") {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = null;
      reconnectAttempt = 0;
      console.log("bot connected");
      return;
    }

    if (event.isLogout) {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = null;
      void fs.rm(cfg.path.authState, { recursive: true, force: true });
      return;
    }

    if (event.status === "close" && !reconnectTimer) {
      const delayMs = Math.min(30_000, 1000 * 2 ** reconnectAttempt);
      reconnectAttempt += 1;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        void sock.connect();
      }, delayMs);
    }
  });

  sock.on("message", (event) => {
    if (event?.key) {
      const { lidJid, pnJid } = repos.contacts.extractIdentityPair(event.key);
      if (lidJid && pnJid) {
        repos.contacts.saveOrUpdate({ lidJid, pnJid, pushName: event.pushName });
      }
    }

    if (event?.key?.id && !event.message?.reactionMessage) {
      repos.messages.insert(event);
      if (
        event.key.remoteJid === "status@broadcast" &&
        (event.key.fromMe || isSelf(event.key, sock))
      ) {
        repos.statuses.insert(
          event.key.id,
          toTimestamp(event.messageTimestamp) || Math.floor(Date.now() / 1000),
        );
      }
    }

    void router.handleMessage(event, sock);
  });

  sock.on("message_addon", (event) => {
    if (event?.key) {
      const { lidJid, pnJid } = repos.contacts.extractIdentityPair(event.key);
      if (lidJid && pnJid) {
        repos.contacts.saveOrUpdate({ lidJid, pnJid, pushName: event.pushName });
      }
    }
    void router.handleAddon(event, sock);
  });

  bindVoipEvents(sock, { contactRepo: repos.contacts });
  const rvoSidecar = startRvoBaileysListener({ cfg, repos });

  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`shutting down (${signal})...`);
    try {
      await rvoSidecar.stop();
    } catch (err) {
      console.error("[bot] rvo sidecar stop failed:", err);
    }
    try {
      await cfg.store.destroy();
    } catch (err) {
      console.error("[bot] store cleanup failed:", err);
    }
    try {
      db.close();
    } catch (err) {
      console.error("[bot] db close failed:", err);
    }
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await sock.connect();
  return { sock, db, repos, registry };
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, "/")}`) {
  void startApp();
}
