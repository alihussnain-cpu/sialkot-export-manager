import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { app } from 'electron';

let db: Database.Database | null = null;

/**
 * Returns the absolute path where the SQLite database file lives.
 * Windows (packaged):  %APPDATA%/Sialkot Export Manager/data/sialkot-export-manager.db
 * Dev mode:             ./dev-data/sialkot-export-manager.db (project root)
 */
export function getDbPath(): string {
  const base = app.isPackaged
    ? path.join(app.getPath('userData'), 'data')
    : path.join(process.cwd(), 'dev-data');
  if (!fs.existsSync(base)) fs.mkdirSync(base, { recursive: true });
  return path.join(base, 'sialkot-export-manager.db');
}

function getMigrationsDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'migrations')
    : path.join(process.cwd(), 'src', 'database', 'migrations');
}

export function getDb(): Database.Database {
  if (db) return db;

  const dbPath = getDbPath();
  db = new Database(dbPath);

  // Durability + integrity settings. WAL = safe against most crashes and
  // lets reads happen while a write is in flight; synchronous=FULL trades
  // a little speed for maximum safety against data loss on power failure.
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = FULL');
  db.pragma('foreign_keys = ON');

  runMigrations(db);
  return db;
}

function runMigrations(database: Database.Database) {
  database.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version TEXT PRIMARY KEY,
    applied_at TEXT DEFAULT (datetime('now'))
  )`);

  const dir = getMigrationsDir();
  const files = fs.readdirSync(dir).filter(f => f.endsWith('.sql')).sort();
  const applied = new Set(
    database.prepare('SELECT version FROM schema_migrations').all().map((r: any) => r.version)
  );

  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = fs.readFileSync(path.join(dir, file), 'utf-8');
    const runMigration = database.transaction(() => {
      database.exec(sql);
      database
        .prepare('INSERT INTO schema_migrations (version) VALUES (?)')
        .run(file);
    });
    runMigration();
    console.log(`[db] applied migration ${file}`);
  }
}

/** Run a function inside a single SQLite transaction (all-or-nothing). */
export function withTransaction<T>(fn: (database: Database.Database) => T): T {
  const database = getDb();
  return database.transaction(fn)(database);
}

export function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}
