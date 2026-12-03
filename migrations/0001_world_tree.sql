-- World Christmas Tree (10,000 shared ornament slots)
CREATE TABLE IF NOT EXISTS ornaments (
  slot_id INTEGER PRIMARY KEY CHECK (slot_id >= 1 AND slot_id <= 10000),
  ornament_id INTEGER NOT NULL CHECK (ornament_id >= 1 AND ornament_id <= 16),
  nickname TEXT NOT NULL,
  wish_id INTEGER NOT NULL CHECK (wish_id >= 1 AND wish_id <= 16),
  likes INTEGER NOT NULL DEFAULT 0,
  country TEXT NOT NULL DEFAULT '',
  client_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ornaments_created ON ornaments(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ornaments_client_time ON ornaments(client_hash, created_at DESC);

CREATE TABLE IF NOT EXISTS ornament_likes (
  slot_id INTEGER NOT NULL,
  client_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (slot_id, client_hash)
);
