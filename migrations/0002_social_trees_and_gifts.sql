-- Personal 3D Invite Trees (social co-decorating, Dec 25 time-capsule notes, 5-wave viral attribution)
CREATE TABLE IF NOT EXISTS personal_trees (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  owner_name TEXT NOT NULL,
  tree_key TEXT NOT NULL DEFAULT 'pine',
  backdrop TEXT NOT NULL DEFAULT 'room',
  light TEXT NOT NULL DEFAULT 'warm',
  items_json TEXT NOT NULL DEFAULT '[]',
  owner_token_hash TEXT NOT NULL,
  recovery_pin_hash TEXT NOT NULL DEFAULT '',
  is_public INTEGER NOT NULL DEFAULT 1,
  parent_tree_id TEXT NOT NULL DEFAULT '',
  root_tree_id TEXT NOT NULL DEFAULT '',
  wave_depth INTEGER NOT NULL DEFAULT 0,
  views INTEGER NOT NULL DEFAULT 0,
  notes_count INTEGER NOT NULL DEFAULT 0,
  wave1_count INTEGER NOT NULL DEFAULT 0,
  wave2_count INTEGER NOT NULL DEFAULT 0,
  wave3_count INTEGER NOT NULL DEFAULT 0,
  wave4_count INTEGER NOT NULL DEFAULT 0,
  wave5_count INTEGER NOT NULL DEFAULT 0,
  unlock_at INTEGER NOT NULL,
  client_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_personal_trees_public_rank
  ON personal_trees(is_public, notes_count DESC, views DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_personal_trees_code ON personal_trees(code);
CREATE INDEX IF NOT EXISTS idx_personal_trees_parent ON personal_trees(parent_tree_id);

-- Friend ornaments & secret holiday notes hung on a personal 3D tree
CREATE TABLE IF NOT EXISTS tree_notes (
  id TEXT PRIMARY KEY,
  tree_id TEXT NOT NULL,
  site INTEGER NOT NULL,
  ornament_key TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  note_text TEXT NOT NULL,
  is_public INTEGER NOT NULL DEFAULT 0,
  is_anonymous INTEGER NOT NULL DEFAULT 0,
  sender_tree_id TEXT NOT NULL DEFAULT '',
  client_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tree_notes_tree ON tree_notes(tree_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_tree_notes_client_tree ON tree_notes(tree_id, client_hash);

-- Deduplicated unique visitor tracking (1 visitor = 1 view & 1 Star Point)
CREATE TABLE IF NOT EXISTS tree_visits (
  tree_id TEXT NOT NULL,
  client_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (tree_id, client_hash)
);

-- Star Points spend ledger (earned points are derived live from views + waves + gift opens)
CREATE TABLE IF NOT EXISTS point_spends (
  id TEXT PRIMARY KEY,
  owner_token_hash TEXT NOT NULL,
  points INTEGER NOT NULL,
  reason TEXT NOT NULL,
  ref_id TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_point_spends_owner ON point_spends(owner_token_hash);

-- 3D Cinematic Holiday Snowglobe / Orbit Greeting Gift Reels
CREATE TABLE IF NOT EXISTS gift_reels (
  id TEXT PRIMARY KEY,
  recipient_name TEXT NOT NULL,
  sender_name TEXT NOT NULL,
  relationship TEXT NOT NULL DEFAULT '',
  greeting TEXT NOT NULL,
  theme TEXT NOT NULL DEFAULT 'snowglobe',
  tree_key TEXT NOT NULL DEFAULT 'pine',
  backdrop TEXT NOT NULL DEFAULT 'room',
  light TEXT NOT NULL DEFAULT 'warm',
  items_json TEXT NOT NULL DEFAULT '[]',
  source_tree_id TEXT NOT NULL DEFAULT '',
  tier TEXT NOT NULL DEFAULT 'preview',
  unlock_method TEXT NOT NULL DEFAULT '',
  price_cents INTEGER NOT NULL DEFAULT 499,
  owner_token_hash TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  client_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_gift_reels_source ON gift_reels(source_tree_id);

CREATE TABLE IF NOT EXISTS gift_visits (
  gift_id TEXT NOT NULL,
  client_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (gift_id, client_hash)
);

-- Guest Checkout orders (one-time digital keepsakes & World Tree Golden Halo upgrades)
CREATE TABLE IF NOT EXISTS gift_orders (
  order_id TEXT PRIMARY KEY,
  product_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  product_key TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL DEFAULT 'pending',
  email TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL DEFAULT '',
  provider_session_id TEXT NOT NULL DEFAULT '',
  owner_token_hash TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  paid_at INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_gift_orders_target ON gift_orders(product_type, target_id);
CREATE INDEX IF NOT EXISTS idx_gift_orders_email ON gift_orders(email);

-- World Tree Golden Halo Ornament upgrades (3D featured glowing halos on the 10,000-spot Giant Tree)
CREATE TABLE IF NOT EXISTS world_tree_golden (
  slot_id INTEGER PRIMARY KEY CHECK (slot_id >= 1 AND slot_id <= 10000),
  style TEXT NOT NULL DEFAULT 'golden-halo',
  badge_text TEXT NOT NULL DEFAULT '',
  unlock_method TEXT NOT NULL DEFAULT 'points',
  order_id TEXT NOT NULL DEFAULT '',
  client_hash TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
