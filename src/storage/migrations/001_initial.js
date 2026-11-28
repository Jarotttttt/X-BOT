export const version = 1;

export function up(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS fake_text (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      text TEXT NOT NULL
    ) STRICT;

    CREATE TABLE IF NOT EXISTS annotation_sticker (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      raw BLOB NOT NULL
    ) STRICT;

    CREATE TABLE IF NOT EXISTS muted (
      jid TEXT NOT NULL PRIMARY KEY,
      updated_at INTEGER NOT NULL DEFAULT (unixepoch('now'))
    ) STRICT;

    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY,
      remote_jid TEXT NOT NULL,
      key_id TEXT NOT NULL,
      timestamp INTEGER,
      raw BLOB NOT NULL,
      UNIQUE (remote_jid, key_id)
    ) STRICT;

    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lid_jid TEXT UNIQUE NOT NULL,
      pn_jid TEXT UNIQUE NOT NULL,
      push_name TEXT DEFAULT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    ) STRICT;

    CREATE TABLE IF NOT EXISTS own_statuses (
      id TEXT PRIMARY KEY,
      timestamp INTEGER NOT NULL
    ) STRICT;

    CREATE INDEX IF NOT EXISTS idx_messages_key ON messages(key_id);
    CREATE INDEX IF NOT EXISTS idx_messages_ts ON messages(timestamp);
    CREATE INDEX IF NOT EXISTS idx_contacts_lid ON contacts(lid_jid);
    CREATE INDEX IF NOT EXISTS idx_contacts_pn ON contacts(pn_jid);
    CREATE INDEX IF NOT EXISTS idx_own_statuses_ts ON own_statuses(timestamp);
  `);
}
