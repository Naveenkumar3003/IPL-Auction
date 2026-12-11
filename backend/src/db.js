import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDbPath = path.resolve(__dirname, '../data/crickauction.db');
const schemaPath = path.resolve(__dirname, './schema.sql');

/**
 * Wraps Node's built-in `node:sqlite` DatabaseSync with a Cloudflare D1-compatible
 * async API (`prepare(sql).bind(...).first() / .all() / .run()` and `batch()`).
 */
export function createDatabase(dbPath = process.env.DATABASE_PATH || defaultDbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec('PRAGMA foreign_keys = ON;');

  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  sqlite.exec(schemaSql);
  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS room_states (
      id TEXT PRIMARY KEY,
      state TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ai_lease (
      room_id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      expires INTEGER NOT NULL
    );
  `);

  class PreparedStatement {
    constructor(sql, params = []) {
      this.sql = sql;
      this.params = params;
    }

    bind(...params) {
      return new PreparedStatement(this.sql, params);
    }

    async first() {
      const stmt = sqlite.prepare(this.sql);
      const row = stmt.get(...this.params);
      return row ?? null;
    }

    async all() {
      const stmt = sqlite.prepare(this.sql);
      const results = stmt.all(...this.params);
      return { results };
    }

    async run() {
      const stmt = sqlite.prepare(this.sql);
      const info = stmt.run(...this.params);
      return { success: true, meta: { changes: info.changes, last_row_id: info.lastInsertRowid } };
    }
  }

  return {
    sqlite,
    prepare(sql) {
      return new PreparedStatement(sql);
    },
    async batch(statements) {
      const results = [];
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        for (const s of statements) {
          const stmt = sqlite.prepare(s.sql);
          if (/^\s*(SELECT|WITH)\b/i.test(s.sql)) {
            results.push({ results: stmt.all(...s.params) });
          } else {
            const info = stmt.run(...s.params);
            results.push({ results: [], meta: { changes: info.changes } });
          }
        }
        sqlite.exec('COMMIT');
        return results;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
  };
}
