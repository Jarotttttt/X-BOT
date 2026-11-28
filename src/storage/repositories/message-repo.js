import { LRUCache } from "../lru.js";
import {
  deserializeMessage,
  serializeMessage,
  toTimestamp,
  toUserJid,
} from "../../shared/utils.js";

const RETENTION_MS = 3 * 24 * 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

export function createMessageRepo(db) {
  const cache = new LRUCache(5000);

  const stmts = {
    upsert: db.prepare(`
      INSERT INTO messages (remote_jid, key_id, timestamp, raw)
      VALUES (:remote_jid, :key_id, :timestamp, :raw)
      ON CONFLICT (remote_jid, key_id) DO UPDATE SET
        timestamp = excluded.timestamp,
        raw = excluded.raw
    `),
    get: db.prepare(`
      SELECT raw FROM messages
      WHERE remote_jid = :remote_jid AND key_id = :key_id
    `),
    getByKeyId: db.prepare(`
      SELECT remote_jid, key_id, timestamp, raw FROM messages
      WHERE key_id = :key_id
      ORDER BY timestamp DESC
      LIMIT 1
    `),
    getRecentStatus: db.prepare(`
      SELECT key_id, raw FROM messages
      WHERE remote_jid = 'status@broadcast' AND timestamp >= :threshold
      ORDER BY timestamp DESC
    `),
    deleteOld: db.prepare(`
      DELETE FROM messages
      WHERE timestamp IS NOT NULL AND timestamp < :cutoff
    `),
  };

  function prune() {
    try {
      const cutoff = Math.floor((Date.now() - RETENTION_MS) / 1000);
      const res = stmts.deleteOld.run({ cutoff });
      if (res.changes > 0) {
        db.pragma("wal_checkpoint(TRUNCATE)");
      }
    } catch (err) {
      console.error("[message-repo] prune error:", err?.message || err);
    }
  }

  prune();
  const pruneTimer = globalThis.setInterval(prune, CLEANUP_INTERVAL_MS);
  pruneTimer?.unref?.();

  return {
    prune,

    insert(event) {
      if (!event?.key?.id || !event?.message) return;
      if (event.message.protocolMessage || event.message.reactionMessage) return;

      const remoteJid = toUserJid(event.key.remoteJid);
      if (!remoteJid) return;

      const keyId = event.key.id;
      const timestamp = toTimestamp(event.messageTimestamp) ?? Math.floor(Date.now() / 1000);
      const raw = serializeMessage(event);
      if (!raw) return;

      cache.set(`${remoteJid}:${keyId}`, event);
      cache.set(`id:${keyId}`, event);
      stmts.upsert.run({ remote_jid: remoteJid, key_id: keyId, timestamp, raw });
    },

    get(remoteJid, keyId) {
      if (!keyId) return null;
      const normalized = toUserJid(remoteJid);
      if (normalized) {
        const cached = cache.get(`${normalized}:${keyId}`);
        if (cached) return cached;

        const row = stmts.get.get({ remote_jid: normalized, key_id: keyId });
        if (row?.raw) {
          const parsed = deserializeMessage(row.raw);
          cache.set(`${normalized}:${keyId}`, parsed);
          return parsed;
        }
      }
      return this.getByKeyId(keyId);
    },

    getByKeyId(keyId) {
      if (!keyId) return null;
      const cached = cache.get(`id:${keyId}`);
      if (cached) return cached;

      const row = stmts.getByKeyId.get({ key_id: keyId });
      if (!row?.raw) return null;

      const parsed = deserializeMessage(row.raw);
      cache.set(`id:${keyId}`, parsed);
      return parsed;
    },

    getRecentStatusMessages(thresholdSec) {
      return stmts.getRecentStatus.all({ threshold: thresholdSec });
    },
  };
}
