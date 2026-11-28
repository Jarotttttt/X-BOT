import { toUserJid } from "../../shared/utils.js";

export function extractIdentityPair(key) {
  if (!key) return { lidJid: null, pnJid: null };

  const candidates = [
    key.participant,
    key.participantAlt,
    key.remoteJid,
    key.remoteJidAlt,
  ]
    .map(toUserJid)
    .filter(Boolean);

  let lidJid = null;
  let pnJid = null;

  for (const jid of candidates) {
    if (jid.endsWith("@lid") && !lidJid) lidJid = jid;
    else if (jid.endsWith("@s.whatsapp.net") && !pnJid) pnJid = jid;
  }

  return { lidJid, pnJid };
}

export function createContactRepo(db) {
  const stmts = {
    upsert: db.prepare(`
      INSERT INTO contacts (lid_jid, pn_jid, push_name, created_at, updated_at)
      VALUES (:lid_jid, :pn_jid, :push_name, :now, :now)
      ON CONFLICT(lid_jid) DO UPDATE SET
        pn_jid = excluded.pn_jid,
        push_name = COALESCE(excluded.push_name, contacts.push_name),
        updated_at = excluded.updated_at
    `),
    getByLid: db.prepare(`SELECT * FROM contacts WHERE lid_jid = :lid_jid`),
    getByPn: db.prepare(`SELECT * FROM contacts WHERE pn_jid = :pn_jid`),
    listStatusLids: db.prepare(`SELECT lid_jid FROM contacts WHERE lid_jid IS NOT NULL`),
  };

  return {
    extractIdentityPair,

    saveOrUpdate({ lidJid, pnJid, pushName = null }) {
      if (!lidJid || !pnJid) return;
      const now = Math.floor(Date.now() / 1000);
      stmts.upsert.run({
        lid_jid: lidJid,
        pn_jid: pnJid,
        push_name: pushName ?? null,
        now,
      });
    },

    getByLid(lidJid) {
      return stmts.getByLid.get({ lid_jid: lidJid }) ?? null;
    },

    getByPn(pnJid) {
      return stmts.getByPn.get({ pn_jid: pnJid }) ?? null;
    },

    resolve(jid) {
      const normalized = toUserJid(jid);
      if (!normalized) return null;
      if (normalized.endsWith("@lid")) return stmts.getByLid.get({ lid_jid: normalized }) ?? null;
      if (normalized.endsWith("@s.whatsapp.net")) return stmts.getByPn.get({ pn_jid: normalized }) ?? null;
      return null;
    },

    formatContact(jid) {
      const normalized = toUserJid(jid);
      if (!normalized) return String(jid ?? "Unknown");
      const contact = this.resolve(normalized);
      if (contact) {
        const phone = contact.pn_jid.split("@")[0];
        return contact.push_name ? `+${phone} (${contact.push_name})` : `+${phone}`;
      }
      return normalized.split("@")[0];
    },

    getStatusRecipients() {
      const recipients = new Set();
      for (const row of stmts.listStatusLids.all()) {
        if (row.lid_jid && row.lid_jid.endsWith("@lid")) {
          recipients.add(row.lid_jid);
        }
      }
      return Array.from(recipients);
    },
  };
}
