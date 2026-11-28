export function createStatusRepo(db) {
  const stmts = {
    insert: db.prepare(`
      INSERT OR IGNORE INTO own_statuses (id, timestamp)
      VALUES (:id, :timestamp)
    `),
    listAll: db.prepare(`
      SELECT id, timestamp FROM own_statuses ORDER BY timestamp DESC
    `),
    getRecent: db.prepare(`
      SELECT id, timestamp FROM own_statuses
      WHERE timestamp >= :threshold
      ORDER BY timestamp DESC
    `),
    getLatest: db.prepare(`
      SELECT id, timestamp FROM own_statuses ORDER BY timestamp DESC LIMIT 1
    `),
    deleteById: db.prepare(`DELETE FROM own_statuses WHERE id = :id`),
    deleteAll: db.prepare(`DELETE FROM own_statuses`),
  };

  return {
    insert(id, timestamp) {
      stmts.insert.run({ id, timestamp });
    },
    listAll() {
      return stmts.listAll.all();
    },
    getRecent(thresholdSec) {
      return stmts.getRecent.all({ threshold: thresholdSec });
    },
    getLatest() {
      return stmts.getLatest.get() ?? null;
    },
    deleteById(id) {
      stmts.deleteById.run({ id });
    },
    deleteAll() {
      stmts.deleteAll.run();
    },
  };
}
