import { openDatabaseSync } from 'expo-sqlite';

/**
 * Local database. SQLite is the source of truth on the phone; Supabase sync is layered on top.
 * Migrations run in order at import time and are tracked with PRAGMA user_version.
 * (The old v1 database was `mytrail.db`; this one starts fresh as `trayl.db`.)
 */
export const db = openDatabaseSync('trayl.db');

const MIGRATIONS: string[] = [
  // 1: initial schema
  `
  CREATE TABLE settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    theme TEXT NOT NULL DEFAULT 'system',          -- system | light | dark
    units TEXT NOT NULL DEFAULT 'km',              -- km | mi
    goal_type TEXT NOT NULL DEFAULT 'time',        -- time | distance
    goal_value REAL NOT NULL DEFAULT 14400,        -- seconds (time) or metres (distance)
    week_start TEXT NOT NULL DEFAULT 'mon',        -- mon | sun
    auto_pause INTEGER NOT NULL DEFAULT 1,
    mock_realtime INTEGER NOT NULL DEFAULT 1,
    local_auth INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE routes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    start_lat REAL NOT NULL, start_lng REAL NOT NULL,
    end_lat REAL NOT NULL, end_lng REAL NOT NULL,
    length_m REAL NOT NULL,
    polyline TEXT NOT NULL,                        -- JSON [[lat,lng],...], simplified
    starred INTEGER NOT NULL DEFAULT 0,
    best_run_id INTEGER,
    run_count INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL DEFAULT 'solo',             -- solo | solo_race | together_friend | together_stranger
    status TEXT NOT NULL DEFAULT 'active',         -- active | done
    route_id INTEGER REFERENCES routes(id) ON DELETE SET NULL,
    ghost_run_id INTEGER,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    distance_m REAL NOT NULL DEFAULT 0,
    moving_time_s REAL NOT NULL DEFAULT 0,
    elapsed_time_s REAL NOT NULL DEFAULT 0,
    paused_at INTEGER,                             -- set while paused
    paused_by TEXT,                                -- user | auto
    paused_ms INTEGER NOT NULL DEFAULT 0,          -- total paused so far
    race_offset_ms INTEGER,                        -- moving ms when the runner crossed the start line
    race_offset_m REAL,                            -- distance at that moment
    result TEXT,                                   -- e.g. "+6s" vs ghost
    partner_id TEXT,
    partner_name TEXT,
    remote_id TEXT
  );

  CREATE TABLE run_points (
    run_id INTEGER NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
    t_offset_ms INTEGER NOT NULL,                  -- wall-clock ms since run start
    moving_ms INTEGER NOT NULL,                    -- unpaused ms since run start
    seg INTEGER NOT NULL DEFAULT 0,                -- increments on each resume
    lat REAL NOT NULL, lng REAL NOT NULL,
    accuracy REAL, speed REAL, alt REAL,
    paused INTEGER NOT NULL DEFAULT 0
  );
  CREATE INDEX run_points_run ON run_points(run_id, t_offset_ms);

  CREATE TABLE pins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,                            -- sound | photo | note
    lat REAL NOT NULL, lng REAL NOT NULL,
    run_id INTEGER REFERENCES runs(id) ON DELETE SET NULL,
    file_uri TEXT,
    duration_s REAL,
    text TEXT,
    category TEXT,
    visibility TEXT NOT NULL DEFAULT 'private',    -- public | friends | private
    created_at INTEGER NOT NULL,
    author_id TEXT,
    unlocked_at INTEGER,
    heard_at INTEGER,
    remote_id TEXT
  );

  CREATE TABLE notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT,
    created_at INTEGER NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    link TEXT,
    dedupe_key TEXT UNIQUE
  );

  CREATE TABLE friends (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    name TEXT,
    status TEXT NOT NULL DEFAULT 'pending',        -- pending | accepted
    source TEXT NOT NULL,                          -- room | stranger_run
    created_at INTEGER NOT NULL
  );

  CREATE TABLE privacy_zones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    lat REAL NOT NULL, lng REAL NOT NULL,
    radius_m REAL NOT NULL
  );
  `,
  // 2: segment counter on runs (bumped on every resume, stamped on each point)
  `ALTER TABLE runs ADD COLUMN seg INTEGER NOT NULL DEFAULT 0;`,
  // 3: weather when the run finished
  `ALTER TABLE runs ADD COLUMN weather_c REAL; ALTER TABLE runs ADD COLUMN weather_code INTEGER;`,
  // 4: profile (per account on this phone) and more settings
  `
  CREATE TABLE profile (
    user_id TEXT PRIMARY KEY,
    display_name TEXT,
    nickname TEXT,
    bio TEXT,
    avatar_uri TEXT,
    joined_at INTEGER NOT NULL
  );
  ALTER TABLE settings ADD COLUMN voice_cues INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE settings ADD COLUMN haptics INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE settings ADD COLUMN default_visibility TEXT NOT NULL DEFAULT 'private';
  ALTER TABLE settings ADD COLUMN notify_goal INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE settings ADD COLUMN notify_streak INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE settings ADD COLUMN notify_partners INTEGER NOT NULL DEFAULT 1;
  `,
  // 5: reversible / mid-route ghost races
  `
  ALTER TABLE runs ADD COLUMN race_dir TEXT NOT NULL DEFAULT 'same';
  ALTER TABLE runs ADD COLUMN race_from_m REAL NOT NULL DEFAULT 0;
  ALTER TABLE runs ADD COLUMN race_start_lat REAL;
  ALTER TABLE runs ADD COLUMN race_start_lng REAL;
  `,
];

// Connection pragmas: WAL can't be switched inside a transaction, and foreign keys are per connection.
db.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

function migrate() {
  const row = db.getFirstSync<{ user_version: number }>('PRAGMA user_version');
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    db.withTransactionSync(() => {
      db.execSync(MIGRATIONS[version]);
      db.execSync(`PRAGMA user_version = ${version + 1}`);
    });
    version++;
  }
}

migrate();

/** Wipe all user data (dev only). Settings are kept. */
export function clearAllData() {
  db.execSync(`
    DELETE FROM run_points; DELETE FROM pins; DELETE FROM runs; DELETE FROM routes;
    DELETE FROM notifications; DELETE FROM friends; DELETE FROM privacy_zones; DELETE FROM profile;
  `);
}
