-- Initial schema for Safari Homepage (Cloudflare Workers + D1)

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  client_type TEXT NOT NULL DEFAULT 'web',
  token_hash TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER NOT NULL,
  revoked_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_devices_active ON devices (revoked_at, last_seen_at);

CREATE TABLE IF NOT EXISTS pairing_codes (
  code_hash TEXT PRIMARY KEY,
  device_name TEXT NOT NULL,
  client_type TEXT NOT NULL DEFAULT 'web',
  created_by_device_id TEXT,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);

CREATE INDEX IF NOT EXISTS idx_pairing_expires ON pairing_codes (expires_at);

CREATE TABLE IF NOT EXISTS homepage_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL DEFAULT 1,
  payload TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  updated_by_device_id TEXT
);

CREATE TABLE IF NOT EXISTS state_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  version INTEGER NOT NULL,
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  device_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_snapshots_version ON state_snapshots (version DESC);
