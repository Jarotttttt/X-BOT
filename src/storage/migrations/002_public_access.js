export const version = 2;

export function up(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS allowed_user_commands (
      scope_jid TEXT NOT NULL,
      user_jid TEXT NOT NULL,
      command TEXT NOT NULL,
      updated_at INTEGER NOT NULL DEFAULT (unixepoch('now')),
      PRIMARY KEY (scope_jid, user_jid, command)
    ) STRICT;
  `);
}
