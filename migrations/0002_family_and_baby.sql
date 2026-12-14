CREATE TABLE IF NOT EXISTS members(
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'general',
  birthday TEXT DEFAULT '',
  note TEXT DEFAULT '',
  schema_version INTEGER NOT NULL DEFAULT 1
);

ALTER TABLE temperatures ADD COLUMN member_id TEXT NOT NULL DEFAULT '';
ALTER TABLE medications ADD COLUMN member_id TEXT NOT NULL DEFAULT '';
ALTER TABLE medications ADD COLUMN prescribed_at TEXT DEFAULT '';
ALTER TABLE medications ADD COLUMN planned_days INTEGER NOT NULL DEFAULT 0;
ALTER TABLE medication_logs ADD COLUMN member_id TEXT NOT NULL DEFAULT '';
ALTER TABLE labs ADD COLUMN member_id TEXT NOT NULL DEFAULT '';
ALTER TABLE events ADD COLUMN member_id TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS feedings(
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL DEFAULT '',
  fed_at TEXT NOT NULL,
  amount_ml REAL NOT NULL,
  feeding_type TEXT NOT NULL DEFAULT '配方奶',
  note TEXT DEFAULT '',
  schema_version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS night_wakings(
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL DEFAULT '',
  woke_at TEXT NOT NULL,
  duration_min INTEGER NOT NULL DEFAULT 0,
  reasons TEXT NOT NULL DEFAULT '[]',
  note TEXT DEFAULT '',
  schema_version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS naps(
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL DEFAULT '',
  start_at TEXT NOT NULL,
  end_at TEXT DEFAULT '',
  duration_min INTEGER NOT NULL DEFAULT 0,
  sleep_type TEXT NOT NULL DEFAULT '午睡',
  note TEXT DEFAULT '',
  schema_version INTEGER NOT NULL DEFAULT 1
);
