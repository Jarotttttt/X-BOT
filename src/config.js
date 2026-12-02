import { config } from "dotenv";
import path from "node:path";

import { createStore } from "zapo-js";
import { createSqliteStore } from "@zapo-js/store-sqlite";

/**
 * Load and validate runtime configuration from environment variables.
 * @returns {Readonly<{botNumber: string, sessionId: string, path: Readonly<{authState: string, database: string}>, store: object}>}
 */
export function loadConfig(env = process.env) {
  config();

  const requiredEnv = ["BOT_NUMBER", "SESSION_ID"];
  const missing = requiredEnv.filter((key) => !env[key]?.trim());

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(", ")}`,
    );
  }

  const botNumber = env.BOT_NUMBER.replace(/\D/g, "");
  if (!botNumber) {
    throw new Error("BOT_NUMBER must contain a valid WhatsApp number.");
  }

  const rootDir = path.resolve(import.meta.dirname, "..", "..");
  const dataRoot = env.ICEL_DATA_DIR?.trim()
    ? path.resolve(env.ICEL_DATA_DIR)
    : path.join(rootDir, "data");

  const pathConfig = Object.freeze({
    authState: path.join(dataRoot, "auth.db"),
    database: path.join(dataRoot, "database.db"),
    rvoAuthDir: path.join(dataRoot, "rvo-baileys-auth"),
  });

  const store = createStore({
    backends: {
      sqlite: createSqliteStore({
        path: pathConfig.authState,
        driver: "auto",
      }),
    },
    providers: {
      auth: "sqlite",
      signal: "sqlite",
      preKey: "sqlite",
      session: "sqlite",
      identity: "sqlite",
      senderKey: "sqlite",
      appState: "sqlite",
      privacyToken: "sqlite",
      messages: "none",
      threads: "none",
      contacts: "none",
    },
  });

  return Object.freeze({
    botNumber,
    sessionId: env.SESSION_ID.trim(),
    path: pathConfig,
    store,
  });
}
