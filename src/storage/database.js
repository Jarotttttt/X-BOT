import Database from "better-sqlite3";
import path from "node:path";
import { mkdirSync } from "node:fs";

import * as m001 from "./migrations/001_initial.js";
import * as m002 from "./migrations/002_public_access.js";

const MIGRATIONS = [m001, m002];

/**
 * Open SQLite database, apply PRAGMAs, and run pending PRAGMA user_version migrations.
 * @param {string} dbPath - File path or ":memory:"
 * @returns {import("better-sqlite3").Database}
 */
export function createDatabase(dbPath) {
  if (dbPath !== ":memory:") {
    mkdirSync(path.dirname(dbPath), { recursive: true });
  }

  const db = new Database(dbPath, { timeout: 5000 });

  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA synchronous = NORMAL;
    PRAGMA journal_size_limit = 67108864;
    PRAGMA mmap_size = 268435456;
    PRAGMA cache_size = -32000;
    PRAGMA temp_store = MEMORY;
  `);

  const currentVersion = db.pragma("user_version", { simple: true });
  const runMigrations = db.transaction(() => {
    for (const migration of MIGRATIONS) {
      if (migration.version > currentVersion) {
        migration.up(db);
        db.pragma(`user_version = ${migration.version}`);
      }
    }
  });

  runMigrations();
  return db;
}
