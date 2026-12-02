export function createAccessRepo(db) {
  const allowStmt = db.prepare(`
    INSERT INTO allowed_user_commands (scope_jid, user_jid, command, updated_at)
    VALUES (?, ?, ?, unixepoch('now'))
    ON CONFLICT(scope_jid, user_jid, command) DO UPDATE SET updated_at = excluded.updated_at
  `);
  const denyStmt = db.prepare(
    `DELETE FROM allowed_user_commands WHERE scope_jid = ? AND user_jid = ? AND command = ?`,
  );
  const clearUserStmt = db.prepare(
    `DELETE FROM allowed_user_commands WHERE scope_jid = ? AND user_jid = ?`,
  );
  const clearScopeStmt = db.prepare(`DELETE FROM allowed_user_commands WHERE scope_jid = ?`);
  const isAllowedStmt = db.prepare(
    `SELECT 1 FROM allowed_user_commands WHERE scope_jid = ? AND user_jid = ? AND command = ?`,
  );
  const listUserStmt = db.prepare(
    `SELECT user_jid, command, updated_at FROM allowed_user_commands WHERE scope_jid = ? AND user_jid = ? ORDER BY command ASC`,
  );
  const listScopeStmt = db.prepare(
    `SELECT user_jid, command, updated_at FROM allowed_user_commands WHERE scope_jid = ? ORDER BY user_jid ASC, command ASC`,
  );

  function normalizeCmd(command) {
    return String(command || "")
      .trim()
      .toLowerCase()
      .replace(/^!/, "");
  }

  return {
    allow(scopeJid, userJid, command) {
      const cmd = normalizeCmd(command);
      if (!scopeJid || !userJid || !cmd) return false;
      allowStmt.run(scopeJid, userJid, cmd);
      return true;
    },

    deny(scopeJid, userJid, command) {
      const cmd = normalizeCmd(command);
      if (!scopeJid || !userJid || !cmd) return false;
      return denyStmt.run(scopeJid, userJid, cmd).changes > 0;
    },

    clear(scopeJid, userJid = null) {
      if (!scopeJid) return 0;
      if (userJid) return clearUserStmt.run(scopeJid, userJid).changes;
      return clearScopeStmt.run(scopeJid).changes;
    },

    isAllowed(scopeJid, userJids, command) {
      const cmd = normalizeCmd(command);
      if (!scopeJid || !cmd) return false;
      const candidates = Array.isArray(userJids) ? userJids : [userJids];
      for (const u of candidates) {
        if (u && isAllowedStmt.get(scopeJid, u, cmd)) {
          return true;
        }
      }
      return false;
    },

    list(scopeJid, userJid = null) {
      if (!scopeJid) return [];
      if (userJid) return listUserStmt.all(scopeJid, userJid);
      return listScopeStmt.all(scopeJid);
    },
  };
}
