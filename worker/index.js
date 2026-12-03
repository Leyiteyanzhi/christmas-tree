const TOTAL_SLOTS = 10000;
const ORNAMENT_MIN = 1;
const ORNAMENT_MAX = 16;
const WISH_MIN = 1;
const WISH_MAX = 16;
const DAILY_LIMIT = 5;
const COOLDOWN_MS = 8000;
const DAY_MS = 24 * 60 * 60 * 1000;

const TREE_KEYS = new Set(['pine', 'fir', 'spruce']);
const BACKDROPS = new Set(['room', 'market', 'bakery']);
const LIGHTS = new Set(['warm', 'colour', 'off']);
const GIFT_THEMES = new Set(['snowglobe', 'aurora', 'fireside', 'champagne']);
const STUDIO_ITEM_KEYS = new Set([
  'red', 'gold', 'blue', 'emerald', 'silver', 'rose',
  'bow', 'cane', 'star', 'angel', 'ice-star', 'flake',
  'icicle', 'cookie', 'bell', 'gift-red', 'gift-green',
  'orange', 'horse', 'heart', 'drum', 'cardinal', 'wreath',
  'pinecone', 'nutcracker', 'gingerbread-house', 'gift-cream', 'gift-tartan',
]);

// Tiered per-ornament real-friend unlock rules (14 locked = exact half of 28)
// - 10 standard locked ornaments: 1 unique friend visit each
// - 4 legendary glowing ornaments: 2~3 unique friend visits OR 1~2 unique friends hanging a note
const ORNAMENT_UNLOCK_RULES = {
  emerald: { tier: 'standard', visits: 1, notes: 0 },
  silver: { tier: 'standard', visits: 1, notes: 0 },
  rose: { tier: 'standard', visits: 1, notes: 0 },
  icicle: { tier: 'standard', visits: 1, notes: 0 },
  horse: { tier: 'standard', visits: 1, notes: 0 },
  drum: { tier: 'standard', visits: 1, notes: 0 },
  cardinal: { tier: 'standard', visits: 1, notes: 0 },
  wreath: { tier: 'standard', visits: 1, notes: 0 },
  pinecone: { tier: 'standard', visits: 1, notes: 0 },
  'gift-tartan': { tier: 'standard', visits: 1, notes: 0 },
  'ice-star': { tier: 'legendary', visits: 2, notes: 1 },
  'gingerbread-house': { tier: 'legendary', visits: 2, notes: 1 },
  nutcracker: { tier: 'legendary', visits: 3, notes: 2 },
  angel: { tier: 'legendary', visits: 3, notes: 2 },
};

const DEFAULT_UNLOCK_AT = Date.UTC(2026, 11, 25, 0, 0, 0); // Dec 25, 2026 00:00 UTC
const TREE_GOAL_NOTES = 10;
const MAX_NOTES_PER_FRIEND = 3;
const GIFT_UNLOCK_POINTS = 30;
const WORLD_GOLDEN_POINTS = 20;
const GIFT_OPEN_POINT_CAP = 20;

const PRODUCTS = {
  'gift-299': { type: 'gift', amountCents: 299, currency: 'USD', name: 'Deco My Tree – 3D Snowglobe Gift Keepsake' },
  'gift-499': { type: 'gift', amountCents: 499, currency: 'USD', name: 'Deco My Tree – 3D Snowglobe Gift Keepsake' },
  'gift-699': { type: 'gift', amountCents: 699, currency: 'USD', name: 'Deco My Tree – 3D Snowglobe Gift Keepsake' },
  'gift-990': { type: 'gift', amountCents: 990, currency: 'USD', name: 'Deco My Tree – 3D Snowglobe Gift Keepsake' },
  'world-golden-299': { type: 'world_golden', amountCents: 299, currency: 'USD', name: 'Deco My Tree – World Tree Golden Halo Upgrade' },
};

const SNAPSHOT_CACHE_KEY = 'https://world-tree.internal/v1/snapshot';
const META_CACHE_KEY = 'https://world-tree.internal/v1/meta';
const slotCacheKey = id => `https://world-tree.internal/v1/slot/${id}`;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-Owner-Token',
  'Access-Control-Expose-Headers': 'X-Total-Slots, X-Hung-Count, X-Latest-Slot, X-Updated-At, ETag',
};

const BLOCKED_PATTERNS = [
  /https?:\/\//i,
  /\bwww\./i,
  /\.(com|cn|net|org|io|vip|xyz|top|cc|me|tv|gg|ru|tk|shop|site|fun|app|dev)\b/i,
  /\b(t\.me|wa\.me|bit\.ly|tinyurl)\b/i,
  /(加微|微信|vx\s*[:：]?|v信|扣扣|qq\s*[:：]?\s*\d{5,}|代刷|博彩|赌博|色情|约炮|刷单)/i,
  /\b(fuck|shit|bitch|cunt|nigger|faggot|porn|casino|crypto\s*airdrop|telegram)\b/i,
  /(操你|傻逼|妈逼|草泥马|法轮|台独|习近)/i,
];

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function randomFromAlphabet(len, alphabet) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < len; i++) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

const genId = (len = 8) => randomFromAlphabet(len, 'abcdefghijklmnopqrstuvwxyz0123456789');
const genCode = () => randomFromAlphabet(6, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
const genSecret = (len = 24) => randomFromAlphabet(len, 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789');

async function sha256Hex(input, salt = '') {
  const buf = new TextEncoder().encode(salt ? `${salt}|${input}` : String(input));
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function sanitizeText(raw, { min = 1, max = 20, requiredErr = 'text_required', longErr = 'text_too_long', blockedErr = 'text_blocked' } = {}) {
  if (typeof raw !== 'string') return { ok: false, error: requiredErr };
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const chars = [...cleaned];
  if (chars.length < min) return { ok: false, error: requiredErr };
  if (chars.length > max) return { ok: false, error: longErr };
  for (const re of BLOCKED_PATTERNS) {
    if (re.test(cleaned)) return { ok: false, error: blockedErr };
  }
  return { ok: true, value: cleaned };
}

function sanitizeNickname(raw) {
  return sanitizeText(raw, {
    min: 1,
    max: 16,
    requiredErr: 'nickname_required',
    longErr: 'nickname_too_long',
    blockedErr: 'nickname_blocked',
  });
}

function sanitizeStudioItems(rawItems) {
  if (!Array.isArray(rawItems)) return [];
  const used = new Set();
  const out = [];
  for (const it of rawItems) {
    if (!it || typeof it !== 'object') continue;
    const key = String(it.key || '');
    const site = Number(it.site);
    if (!STUDIO_ITEM_KEYS.has(key)) continue;
    if (!Number.isInteger(site) || site < 0 || site > 300) continue;
    if (used.has(site)) continue;
    used.add(site);
    out.push({ key, site });
    if (out.length >= 60) break;
  }
  return out;
}

async function hashClient(request, env, clientId = '') {
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    '';
  const isLocal = !ip || ip === '127.0.0.1' || ip === '::1';
  const seed = isLocal
    ? `local:${String(clientId || 'dev').slice(0, 48)}`
    : `ip:${ip}`;
  const salt = env.RATE_SALT || 'world-tree-2026-v1';
  return (await sha256Hex(seed, salt)).slice(0, 32);
}

function getCountry(request) {
  const cc = request.cf?.country || request.headers.get('CF-IPCountry') || '';
  return /^[A-Z]{2}$/.test(cc) && cc !== 'XX' && cc !== 'T1' ? cc : '';
}

function getCache() {
  try {
    return caches.default || null;
  } catch {
    return null;
  }
}

async function purgeCaches(ctx, slotId) {
  const cache = getCache();
  if (!cache) return;
  const tasks = [
    cache.delete(SNAPSHOT_CACHE_KEY),
    cache.delete(META_CACHE_KEY),
  ];
  if (slotId) tasks.push(cache.delete(slotCacheKey(slotId)));
  ctx.waitUntil(Promise.allSettled(tasks));
}

function resolveUnlockAt(env) {
  const custom = Number(env.UNLOCK_AT);
  return Number.isFinite(custom) && custom > 0 ? custom : DEFAULT_UNLOCK_AT;
}

async function computeStarPoints(env, ownerTokens) {
  const tokens = [...new Set(
    (Array.isArray(ownerTokens) ? ownerTokens : [])
      .map(t => String(t || '').trim())
      .filter(t => t.length >= 8 && t.length <= 80)
  )].slice(0, 12);

  if (tokens.length === 0) {
    return { views: 0, grown: 0, giftOpens: 0, earned: 0, spent: 0, available: 0, hashes: [] };
  }

  const salt = env.RATE_SALT || 'world-tree-2026-v1';
  const hashes = await Promise.all(tokens.map(t => sha256Hex(t, salt)));
  const placeholders = hashes.map(() => '?').join(',');

  const [treeAgg, giftAgg, spendAgg] = await Promise.all([
    env.WORLD_TREE_DB.prepare(
      `SELECT COALESCE(SUM(views), 0) AS views,
              COALESCE(SUM(wave1_count + wave2_count + wave3_count + wave4_count + wave5_count), 0) AS grown
       FROM personal_trees WHERE owner_token_hash IN (${placeholders})`
    ).bind(...hashes).first().catch(() => ({ views: 0, grown: 0 })),
    env.WORLD_TREE_DB.prepare(
      `SELECT COALESCE(SUM(views), 0) AS gift_views
       FROM gift_reels WHERE owner_token_hash IN (${placeholders})`
    ).bind(...hashes).first().catch(() => ({ gift_views: 0 })),
    env.WORLD_TREE_DB.prepare(
      `SELECT COALESCE(SUM(points), 0) AS spent
       FROM point_spends WHERE owner_token_hash IN (${placeholders})`
    ).bind(...hashes).first().catch(() => ({ spent: 0 })),
  ]);

  const views = Number(treeAgg?.views || 0);
  const grown = Number(treeAgg?.grown || 0);
  const giftOpens = Math.min(Number(giftAgg?.gift_views || 0), GIFT_OPEN_POINT_CAP);
  const earned = views + grown + giftOpens;
  const spent = Number(spendAgg?.spent || 0);
  const available = Math.max(0, earned - spent);
  return { views, grown, giftOpens, earned, spent, available, hashes };
}

async function computeOrnamentUnlocks(env, ownerTokens) {
  const tokens = [...new Set(
    (Array.isArray(ownerTokens) ? ownerTokens : [])
      .map(t => String(t || '').trim())
      .filter(t => t.length >= 8 && t.length <= 80)
  )].slice(0, 12);

  if (tokens.length === 0) {
    return {
      hasOwnedTree: false,
      uniqueVisitors: 0,
      uniqueNoteFriends: 0,
      spentVisits: 0,
      spentNotes: 0,
      availableVisits: 0,
      availableNotes: 0,
      unlockedKeys: [],
      primaryOwnerHash: '',
    };
  }

  const salt = env.RATE_SALT || 'world-tree-2026-v1';
  const hashes = await Promise.all(tokens.map(t => sha256Hex(t, salt)));
  const placeholders = hashes.map(() => '?').join(',');

  const [ownedTreeRow, visitRow, noteRow, unlockRows] = await Promise.all([
    env.WORLD_TREE_DB.prepare(
      `SELECT owner_token_hash FROM personal_trees WHERE owner_token_hash IN (${placeholders}) ORDER BY created_at DESC LIMIT 1`
    ).bind(...hashes).first().catch(() => null),
    env.WORLD_TREE_DB.prepare(
      `SELECT COUNT(DISTINCT tv.client_hash) AS cnt
       FROM tree_visits tv
       JOIN personal_trees pt ON pt.id = tv.tree_id
       WHERE pt.owner_token_hash IN (${placeholders})
         AND tv.client_hash != pt.client_hash`
    ).bind(...hashes).first().catch(() => ({ cnt: 0 })),
    env.WORLD_TREE_DB.prepare(
      `SELECT COUNT(DISTINCT tn.client_hash) AS cnt
       FROM tree_notes tn
       JOIN personal_trees pt ON pt.id = tn.tree_id
       WHERE pt.owner_token_hash IN (${placeholders})
         AND tn.client_hash != pt.client_hash`
    ).bind(...hashes).first().catch(() => ({ cnt: 0 })),
    env.WORLD_TREE_DB.prepare(
      `SELECT reason, ref_id
       FROM point_spends
       WHERE owner_token_hash IN (${placeholders})
         AND reason IN ('ornament_unlock_visit', 'ornament_unlock_note')`
    ).bind(...hashes).all().catch(() => ({ results: [] })),
  ]);

  const unlockedMap = new Map();
  for (const r of (unlockRows?.results || [])) {
    const key = String(r.ref_id || '');
    if (!Object.hasOwn(ORNAMENT_UNLOCK_RULES, key)) continue;
    if (!unlockedMap.has(key)) unlockedMap.set(key, r.reason);
  }

  let spentVisits = 0;
  let spentNotes = 0;
  for (const [key, reason] of unlockedMap.entries()) {
    const rule = ORNAMENT_UNLOCK_RULES[key];
    if (reason === 'ornament_unlock_note' && rule.notes > 0) {
      spentNotes += rule.notes;
    } else {
      spentVisits += rule.visits;
    }
  }

  const uniqueVisitors = Number(visitRow?.cnt || 0);
  const uniqueNoteFriends = Number(noteRow?.cnt || 0);

  return {
    hasOwnedTree: Boolean(ownedTreeRow?.owner_token_hash),
    primaryOwnerHash: ownedTreeRow?.owner_token_hash || '',
    uniqueVisitors,
    uniqueNoteFriends,
    spentVisits,
    spentNotes,
    availableVisits: Math.max(0, uniqueVisitors - spentVisits),
    availableNotes: Math.max(0, uniqueNoteFriends - spentNotes),
    unlockedKeys: [...unlockedMap.keys()],
  };
}

/* ============================================================================
 * 1. WORLD TREE (10,000 shared 3D slots + Golden Halo Upgrades)
 * ============================================================================ */

async function handleSnapshot(request, env, ctx) {
  const cache = getCache();
  let cached = cache ? await cache.match(SNAPSHOT_CACHE_KEY) : null;
  if (cached) {
    const etag = cached.headers.get('ETag');
    if (etag && request.headers.get('If-None-Match') === etag) {
      return new Response(null, { status: 304, headers: { ...CORS_HEADERS, ETag: etag } });
    }
    return cached;
  }

  const { results } = await env.WORLD_TREE_DB
    .prepare('SELECT slot_id, ornament_id, created_at FROM ornaments')
    .all();

  const bytes = new Uint8Array(TOTAL_SLOTS);
  let hungCount = 0;
  let latestTs = 0;
  let latestSlot = 0;

  for (const row of results) {
    const idx = row.slot_id - 1;
    if (idx >= 0 && idx < TOTAL_SLOTS) {
      bytes[idx] = row.ornament_id & 0xff;
      hungCount++;
      if (row.created_at >= latestTs) {
        latestTs = row.created_at;
        latestSlot = row.slot_id;
      }
    }
  }

  const etag = `"wt-${hungCount}-${latestTs}"`;
  const resp = new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': 'application/octet-stream',
      'Cache-Control': 'public, max-age=5, s-maxage=5',
      'ETag': etag,
      'X-Total-Slots': String(TOTAL_SLOTS),
      'X-Hung-Count': String(hungCount),
      'X-Latest-Slot': String(latestSlot),
      'X-Updated-At': String(latestTs),
      ...CORS_HEADERS,
    },
  });

  if (cache) {
    ctx.waitUntil(cache.put(SNAPSHOT_CACHE_KEY, resp.clone()));
  }

  if (request.headers.get('If-None-Match') === etag) {
    return new Response(null, { status: 304, headers: { ...CORS_HEADERS, ETag: etag } });
  }
  return resp;
}

async function handleMeta(env, ctx) {
  const cache = getCache();
  if (cache) {
    const cached = await cache.match(META_CACHE_KEY);
    if (cached) return cached;
  }

  const [countRow, recentRes, goldenRes] = await Promise.all([
    env.WORLD_TREE_DB.prepare('SELECT COUNT(*) AS cnt FROM ornaments').first(),
    env.WORLD_TREE_DB
      .prepare(
        'SELECT slot_id, ornament_id, nickname, wish_id, likes, country, created_at FROM ornaments ORDER BY created_at DESC LIMIT 20'
      )
      .all(),
    env.WORLD_TREE_DB
      .prepare('SELECT slot_id, style, badge_text FROM world_tree_golden ORDER BY created_at DESC LIMIT 500')
      .all()
      .catch(() => ({ results: [] })),
  ]);

  const goldenSlots = (goldenRes.results || []).map(g => g.slot_id);
  const goldenSet = new Set(goldenSlots);

  const payload = {
    totalSlots: TOTAL_SLOTS,
    hungCount: Number(countRow?.cnt || 0),
    goldenSlots,
    recent: (recentRes.results || []).map(r => ({
      slotId: r.slot_id,
      ornamentId: r.ornament_id,
      nickname: r.nickname,
      wishId: r.wish_id,
      likes: r.likes,
      country: r.country || '',
      createdAt: r.created_at,
      isGolden: goldenSet.has(r.slot_id),
    })),
  };

  const resp = json(payload, 200, { 'Cache-Control': 'public, max-age=5, s-maxage=5' });
  if (cache) ctx.waitUntil(cache.put(META_CACHE_KEY, resp.clone()));
  return resp;
}

async function handleSlotDetail(slotId, env, ctx) {
  if (!Number.isInteger(slotId) || slotId < 1 || slotId > TOTAL_SLOTS) {
    return json({ error: 'invalid_slot' }, 400);
  }
  const cache = getCache();
  const key = slotCacheKey(slotId);
  if (cache) {
    const cached = await cache.match(key);
    if (cached) return cached;
  }

  const [row, goldenRow] = await Promise.all([
    env.WORLD_TREE_DB
      .prepare(
        'SELECT slot_id, ornament_id, nickname, wish_id, likes, country, created_at FROM ornaments WHERE slot_id = ?'
      )
      .bind(slotId)
      .first(),
    env.WORLD_TREE_DB
      .prepare('SELECT style, badge_text, created_at FROM world_tree_golden WHERE slot_id = ?')
      .bind(slotId)
      .first()
      .catch(() => null),
  ]);

  if (!row) {
    return json({ error: 'empty', slotId }, 404, { 'Cache-Control': 'no-store' });
  }

  const resp = json(
    {
      slotId: row.slot_id,
      ornamentId: row.ornament_id,
      nickname: row.nickname,
      wishId: row.wish_id,
      likes: row.likes,
      country: row.country || '',
      createdAt: row.created_at,
      isGolden: Boolean(goldenRow),
      golden: goldenRow ? { style: goldenRow.style, badgeText: goldenRow.badge_text } : null,
    },
    200,
    { 'Cache-Control': 'public, max-age=10, s-maxage=10' }
  );
  if (cache) ctx.waitUntil(cache.put(key, resp.clone()));
  return resp;
}

async function handleBatchSlots(url, env) {
  const raw = url.searchParams.get('ids') || '';
  const ids = [...new Set(
    raw
      .split(',')
      .map(s => Number(s.trim()))
      .filter(n => Number.isInteger(n) && n >= 1 && n <= TOTAL_SLOTS)
  )].slice(0, 20);

  if (ids.length === 0) return json({ items: [] });

  const placeholders = ids.map(() => '?').join(',');
  const [res, goldenRes] = await Promise.all([
    env.WORLD_TREE_DB
      .prepare(
        `SELECT slot_id, ornament_id, nickname, wish_id, likes, country, created_at FROM ornaments WHERE slot_id IN (${placeholders})`
      )
      .bind(...ids)
      .all(),
    env.WORLD_TREE_DB
      .prepare(`SELECT slot_id FROM world_tree_golden WHERE slot_id IN (${placeholders})`)
      .bind(...ids)
      .all()
      .catch(() => ({ results: [] })),
  ]);

  const goldenSet = new Set((goldenRes.results || []).map(g => g.slot_id));

  return json(
    {
      items: (res.results || []).map(r => ({
        slotId: r.slot_id,
        ornamentId: r.ornament_id,
        nickname: r.nickname,
        wishId: r.wish_id,
        likes: r.likes,
        country: r.country || '',
        createdAt: r.created_at,
        isGolden: goldenSet.has(r.slot_id),
      })),
    },
    200,
    { 'Cache-Control': 'no-store' }
  );
}

async function findSuggestedSlot(env, nearSlot) {
  const low = Math.max(1, nearSlot - 30);
  const high = Math.min(TOTAL_SLOTS, nearSlot + 30);
  const { results } = await env.WORLD_TREE_DB
    .prepare('SELECT slot_id FROM ornaments WHERE slot_id BETWEEN ? AND ?')
    .bind(low, high)
    .all();
  const taken = new Set((results || []).map(r => r.slot_id));
  for (let d = 1; d <= 30; d++) {
    if (nearSlot + d <= TOTAL_SLOTS && !taken.has(nearSlot + d)) return nearSlot + d;
    if (nearSlot - d >= 1 && !taken.has(nearSlot - d)) return nearSlot - d;
  }
  return null;
}

async function handleHang(request, env, ctx) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const slotId = Number(body?.slotId);
  const ornamentId = Number(body?.ornamentId);
  const wishId = Number(body?.wishId);

  if (!Number.isInteger(slotId) || slotId < 1 || slotId > TOTAL_SLOTS) {
    return json({ error: 'invalid_slot' }, 400);
  }
  if (!Number.isInteger(ornamentId) || ornamentId < ORNAMENT_MIN || ornamentId > ORNAMENT_MAX) {
    return json({ error: 'invalid_ornament' }, 400);
  }
  if (!Number.isInteger(wishId) || wishId < WISH_MIN || wishId > WISH_MAX) {
    return json({ error: 'invalid_wish' }, 400);
  }

  const nickCheck = sanitizeNickname(body?.nickname);
  if (!nickCheck.ok) {
    return json({ error: nickCheck.error }, 400);
  }

  const now = Date.now();
  const clientHash = await hashClient(request, env, body?.clientId);

  const rateRow = await env.WORLD_TREE_DB
    .prepare(
      'SELECT COUNT(*) AS cnt, COALESCE(MAX(created_at), 0) AS last_at FROM ornaments WHERE client_hash = ? AND created_at > ?'
    )
    .bind(clientHash, now - DAY_MS)
    .first();

  const usedToday = Number(rateRow?.cnt || 0);
  const lastAt = Number(rateRow?.last_at || 0);
  if (usedToday >= DAILY_LIMIT) {
    return json({ error: 'daily_limit', limit: DAILY_LIMIT }, 429);
  }
  if (lastAt > 0 && now - lastAt < COOLDOWN_MS) {
    return json({ error: 'cooldown', retryAfterMs: COOLDOWN_MS - (now - lastAt) }, 429);
  }

  const country = getCountry(request);
  const res = await env.WORLD_TREE_DB
    .prepare(
      'INSERT OR IGNORE INTO ornaments (slot_id, ornament_id, nickname, wish_id, likes, country, client_hash, created_at) VALUES (?, ?, ?, ?, 0, ?, ?, ?)'
    )
    .bind(slotId, ornamentId, nickCheck.value, wishId, country, clientHash, now)
    .run();

  if (!res.meta || res.meta.changes === 0) {
    const suggestedSlot = await findSuggestedSlot(env, slotId);
    return json({ error: 'slot_taken', slotId, suggestedSlot }, 409);
  }

  await purgeCaches(ctx, slotId);

  const countRow = await env.WORLD_TREE_DB
    .prepare('SELECT COUNT(*) AS cnt FROM ornaments')
    .first();

  return json(
    {
      ok: true,
      hungCount: Number(countRow?.cnt || 0),
      remainingToday: Math.max(0, DAILY_LIMIT - usedToday - 1),
      ornament: {
        slotId,
        ornamentId,
        nickname: nickCheck.value,
        wishId,
        likes: 0,
        country,
        createdAt: now,
        isGolden: false,
      },
    },
    201,
    { 'Cache-Control': 'no-store' }
  );
}

async function handleLike(request, slotId, env, ctx) {
  if (!Number.isInteger(slotId) || slotId < 1 || slotId > TOTAL_SLOTS) {
    return json({ error: 'invalid_slot' }, 400);
  }

  let body = {};
  try {
    body = await request.json();
  } catch {}

  const existing = await env.WORLD_TREE_DB
    .prepare('SELECT slot_id, likes FROM ornaments WHERE slot_id = ?')
    .bind(slotId)
    .first();

  if (!existing) {
    return json({ error: 'empty', slotId }, 404);
  }

  const clientHash = await hashClient(request, env, body?.clientId);
  const now = Date.now();
  const ins = await env.WORLD_TREE_DB
    .prepare('INSERT OR IGNORE INTO ornament_likes (slot_id, client_hash, created_at) VALUES (?, ?, ?)')
    .bind(slotId, clientHash, now)
    .run();

  let likes = Number(existing.likes || 0);
  const added = Boolean(ins.meta && ins.meta.changes > 0);
  if (added) {
    await env.WORLD_TREE_DB
      .prepare('UPDATE ornaments SET likes = likes + 1 WHERE slot_id = ?')
      .bind(slotId)
      .run();
    likes += 1;
    await purgeCaches(ctx, slotId);
  }

  return json(
    { ok: true, slotId, likes, liked: true, alreadyLiked: !added },
    200,
    { 'Cache-Control': 'no-store' }
  );
}

async function handleWorldGoldenUpgrade(request, slotId, env, ctx) {
  if (!Number.isInteger(slotId) || slotId < 1 || slotId > TOTAL_SLOTS) {
    return json({ error: 'invalid_slot' }, 400);
  }
  let body = {};
  try { body = await request.json(); } catch {}

  const existing = await env.WORLD_TREE_DB
    .prepare('SELECT slot_id FROM ornaments WHERE slot_id = ?')
    .bind(slotId)
    .first();
  if (!existing) return json({ error: 'empty', slotId }, 404);

  const already = await env.WORLD_TREE_DB
    .prepare('SELECT slot_id, badge_text FROM world_tree_golden WHERE slot_id = ?')
    .bind(slotId)
    .first();
  if (already) return json({ ok: true, slotId, alreadyGolden: true, badgeText: already.badge_text });

  const badgeRaw = typeof body?.badgeText === 'string' ? body.badgeText.trim() : '';
  let badgeText = '';
  if (badgeRaw) {
    const check = sanitizeText(badgeRaw, { min: 1, max: 24, longErr: 'badge_too_long', blockedErr: 'badge_blocked' });
    if (!check.ok) return json({ error: check.error }, 400);
    badgeText = check.value;
  }

  const pts = await computeStarPoints(env, body?.ownerTokens || []);
  if (pts.available < WORLD_GOLDEN_POINTS || pts.hashes.length === 0) {
    return json({
      error: 'insufficient_points',
      required: WORLD_GOLDEN_POINTS,
      available: pts.available,
    }, 402);
  }

  const now = Date.now();
  const clientHash = await hashClient(request, env, body?.clientId);
  await env.WORLD_TREE_DB.batch([
    env.WORLD_TREE_DB.prepare(
      'INSERT INTO point_spends (id, owner_token_hash, points, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(genId(10), pts.hashes[0], WORLD_GOLDEN_POINTS, 'world_golden', String(slotId), now),
    env.WORLD_TREE_DB.prepare(
      'INSERT OR IGNORE INTO world_tree_golden (slot_id, style, badge_text, unlock_method, order_id, client_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).bind(slotId, 'golden-halo', badgeText, 'points', '', clientHash, now),
  ]);

  await purgeCaches(ctx, slotId);
  return json({
    ok: true,
    slotId,
    isGolden: true,
    badgeText,
    remainingPoints: pts.available - WORLD_GOLDEN_POINTS,
  }, 201, { 'Cache-Control': 'no-store' });
}

/* ============================================================================
 * 2. PERSONAL 3D SOCIAL TREES + VIRAL 5-WAVE LOOP + DEC 25 TIME CAPSULE
 * ============================================================================ */

async function createPersonalTreeInternal(env, params) {
  const {
    ownerName,
    treeKey = 'pine',
    backdrop = 'room',
    light = 'warm',
    items = [],
    isPublic = true,
    recoveryPin = '',
    parentTreeId = '',
    clientHash = '',
  } = params;

  const salt = env.RATE_SALT || 'world-tree-2026-v1';
  const id = genId(8);
  let code = genCode();
  // Ensure unique 6-char code
  for (let i = 0; i < 4; i++) {
    const clash = await env.WORLD_TREE_DB
      .prepare('SELECT id FROM personal_trees WHERE code = ?')
      .bind(code)
      .first();
    if (!clash) break;
    code = genCode();
  }

  const ownerToken = genSecret(24);
  const ownerTokenHash = await sha256Hex(ownerToken, salt);
  const recoveryPinHash = recoveryPin ? await sha256Hex(recoveryPin.toLowerCase(), salt) : '';

  let validParent = '';
  let rootTreeId = id;
  let waveDepth = 0;
  const ancestors = [];

  if (parentTreeId && /^[a-z0-9]{6,16}$/.test(parentTreeId)) {
    let curId = parentTreeId;
    const seen = new Set([id]);
    for (let depth = 1; depth <= 5 && curId; depth++) {
      if (seen.has(curId)) break;
      seen.add(curId);
      const row = await env.WORLD_TREE_DB
        .prepare('SELECT id, parent_tree_id, root_tree_id, wave_depth FROM personal_trees WHERE id = ?')
        .bind(curId)
        .first();
      if (!row) break;
      if (depth === 1) {
        validParent = row.id;
        rootTreeId = row.root_tree_id || row.id;
        waveDepth = Math.min(99, Number(row.wave_depth || 0) + 1);
      }
      ancestors.push({ id: row.id, wave: depth });
      curId = row.parent_tree_id || '';
    }
  }

  const now = Date.now();
  const unlockAt = resolveUnlockAt(env);
  const safeTreeKey = TREE_KEYS.has(treeKey) ? treeKey : 'pine';
  const safeBackdrop = BACKDROPS.has(backdrop) ? backdrop : 'room';
  const safeLight = LIGHTS.has(light) ? light : 'warm';
  const safeItems = sanitizeStudioItems(items);

  const stmts = [
    env.WORLD_TREE_DB.prepare(
      `INSERT INTO personal_trees (
        id, code, owner_name, tree_key, backdrop, light, items_json,
        owner_token_hash, recovery_pin_hash, is_public,
        parent_tree_id, root_tree_id, wave_depth,
        views, notes_count, wave1_count, wave2_count, wave3_count, wave4_count, wave5_count,
        unlock_at, client_hash, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, 0, 0, ?, ?, ?)`
    ).bind(
      id, code, ownerName, safeTreeKey, safeBackdrop, safeLight, JSON.stringify(safeItems),
      ownerTokenHash, recoveryPinHash, isPublic ? 1 : 0,
      validParent, rootTreeId, waveDepth,
      unlockAt, clientHash, now
    ),
  ];

  for (const anc of ancestors) {
    const col = `wave${anc.wave}_count`;
    stmts.push(
      env.WORLD_TREE_DB.prepare(`UPDATE personal_trees SET ${col} = ${col} + 1 WHERE id = ?`).bind(anc.id)
    );
  }

  await env.WORLD_TREE_DB.batch(stmts);

  return {
    id,
    code,
    ownerName,
    ownerToken,
    hasRecoveryPin: Boolean(recoveryPinHash),
    treeKey: safeTreeKey,
    backdrop: safeBackdrop,
    light: safeLight,
    items: safeItems,
    isPublic: Boolean(isPublic),
    unlockAt,
    createdAt: now,
  };
}

async function handleCreateTree(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }

  const nameCheck = sanitizeText(body?.ownerName, {
    min: 1,
    max: 20,
    requiredErr: 'name_required',
    longErr: 'name_too_long',
    blockedErr: 'name_blocked',
  });
  if (!nameCheck.ok) return json({ error: nameCheck.error }, 400);

  let recoveryPin = '';
  if (typeof body?.recoveryPin === 'string' && body.recoveryPin.trim()) {
    const pin = body.recoveryPin.trim();
    if (pin.length < 4 || pin.length > 32) return json({ error: 'invalid_pin' }, 400);
    recoveryPin = pin;
  }

  const clientHash = await hashClient(request, env, body?.clientId);
  const created = await createPersonalTreeInternal(env, {
    ownerName: nameCheck.value,
    treeKey: body?.treeKey,
    backdrop: body?.backdrop,
    light: body?.light,
    items: body?.items,
    isPublic: body?.isPublic !== false,
    recoveryPin,
    parentTreeId: typeof body?.parentTreeId === 'string' ? body.parentTreeId.trim() : '',
    clientHash,
  });

  return json({ ok: true, tree: created }, 201, { 'Cache-Control': 'no-store' });
}

async function handleTopTrees(env) {
  const { results } = await env.WORLD_TREE_DB.prepare(
    `SELECT id, code, owner_name, tree_key, backdrop, light, notes_count, views, created_at
     FROM personal_trees
     WHERE is_public = 1
     ORDER BY notes_count DESC, views DESC, created_at DESC
     LIMIT 12`
  ).all();

  return json(
    {
      trees: (results || []).map(r => ({
        id: r.id,
        code: r.code,
        ownerName: r.owner_name,
        treeKey: r.tree_key,
        backdrop: r.backdrop,
        light: r.light,
        notesCount: Number(r.notes_count || 0),
        views: Number(r.views || 0),
        litUp: Number(r.notes_count || 0) >= TREE_GOAL_NOTES,
        createdAt: r.created_at,
      })),
    },
    200,
    { 'Cache-Control': 'public, max-age=10, s-maxage=10' }
  );
}

async function handleLookupCode(codeRaw, env) {
  const code = String(codeRaw || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4 || code.length > 12) return json({ error: 'invalid_code' }, 400);

  const row = await env.WORLD_TREE_DB.prepare(
    'SELECT id, code, owner_name, notes_count FROM personal_trees WHERE code = ?'
  ).bind(code).first();

  if (!row) return json({ error: 'not_found' }, 404);
  return json({
    ok: true,
    id: row.id,
    code: row.code,
    ownerName: row.owner_name,
    notesCount: Number(row.notes_count || 0),
  }, 200, { 'Cache-Control': 'no-store' });
}

async function handleGetTree(request, treeId, env) {
  if (!/^[a-z0-9]{6,16}$/.test(treeId)) return json({ error: 'invalid_id' }, 400);

  const url = new URL(request.url);
  const clientId = url.searchParams.get('cid') || '';
  const ownerToken = request.headers.get('X-Owner-Token') || url.searchParams.get('ot') || '';
  const salt = env.RATE_SALT || 'world-tree-2026-v1';

  const row = await env.WORLD_TREE_DB.prepare(
    `SELECT * FROM personal_trees WHERE id = ?`
  ).bind(treeId).first();

  if (!row) return json({ error: 'not_found' }, 404);

  const ownerTokenHash = ownerToken ? await sha256Hex(ownerToken, salt) : '';
  const isOwner = Boolean(ownerTokenHash && ownerTokenHash === row.owner_token_hash);
  const clientHash = await hashClient(request, env, clientId);

  let views = Number(row.views || 0);
  // Count unique non-owner visits (exclude tree creator's own IP/client_hash too so self-incognito cannot farm unlocks)
  if (!isOwner && clientHash !== row.client_hash) {
    const ins = await env.WORLD_TREE_DB.prepare(
      'INSERT OR IGNORE INTO tree_visits (tree_id, client_hash, created_at) VALUES (?, ?, ?)'
    ).bind(treeId, clientHash, Date.now()).run();
    if (ins.meta && ins.meta.changes > 0) {
      await env.WORLD_TREE_DB.prepare(
        'UPDATE personal_trees SET views = views + 1 WHERE id = ?'
      ).bind(treeId).run();
      views += 1;
    }
  }

  const { results: noteRows } = await env.WORLD_TREE_DB.prepare(
    `SELECT id, site, ornament_key, sender_name, note_text, is_public, is_anonymous, sender_tree_id, client_hash, created_at
     FROM tree_notes
     WHERE tree_id = ?
     ORDER BY created_at ASC`
  ).bind(treeId).all();

  const now = Date.now();
  const unlocked = now >= Number(row.unlock_at || DEFAULT_UNLOCK_AT);
  let myNotesCount = 0;

  const notes = (noteRows || []).map(n => {
    const isMine = n.client_hash === clientHash;
    if (isMine) myNotesCount++;
    const canRead = isMine || (unlocked && (isOwner || Boolean(n.is_public)));
    const hideSender = Boolean(n.is_anonymous) && !isMine;
    return {
      id: n.id,
      site: n.site,
      ornamentKey: n.ornament_key,
      senderName: hideSender ? 'Anonymous' : n.sender_name,
      isAnonymous: Boolean(n.is_anonymous),
      isPublic: Boolean(n.is_public),
      isMine,
      canRead,
      noteText: canRead ? n.note_text : null,
      senderTreeId: hideSender ? '' : (n.sender_tree_id || ''),
      createdAt: n.created_at,
    };
  });

  let baseItems = [];
  try { baseItems = JSON.parse(row.items_json || '[]'); } catch {}

  const waves = [
    Number(row.wave1_count || 0),
    Number(row.wave2_count || 0),
    Number(row.wave3_count || 0),
    Number(row.wave4_count || 0),
    Number(row.wave5_count || 0),
  ];

  return json({
    ok: true,
    isOwner,
    unlocked,
    daysLeft: Math.max(0, Math.ceil((Number(row.unlock_at || DEFAULT_UNLOCK_AT) - now) / DAY_MS)),
    myNotesCount,
    maxNotesPerFriend: MAX_NOTES_PER_FRIEND,
    goalNotes: TREE_GOAL_NOTES,
    tree: {
      id: row.id,
      code: row.code,
      ownerName: row.owner_name,
      treeKey: row.tree_key,
      backdrop: row.backdrop,
      light: row.light,
      items: baseItems,
      isPublic: Boolean(row.is_public),
      hasRecoveryPin: Boolean(row.recovery_pin_hash),
      views,
      notesCount: notes.length,
      litUp: notes.length >= TREE_GOAL_NOTES,
      waves,
      grownTotal: waves.reduce((a, b) => a + b, 0),
      unlockAt: Number(row.unlock_at || DEFAULT_UNLOCK_AT),
      createdAt: row.created_at,
    },
    notes,
  }, 200, { 'Cache-Control': 'no-store' });
}

async function handleVerifyOwner(request, treeId, env) {
  if (!/^[a-z0-9]{6,16}$/.test(treeId)) return json({ error: 'invalid_id' }, 400);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }

  const row = await env.WORLD_TREE_DB.prepare(
    'SELECT id, owner_name, owner_token_hash, recovery_pin_hash FROM personal_trees WHERE id = ?'
  ).bind(treeId).first();
  if (!row) return json({ error: 'not_found' }, 404);

  const salt = env.RATE_SALT || 'world-tree-2026-v1';
  const token = typeof body?.ownerToken === 'string' ? body.ownerToken.trim() : '';
  const pin = typeof body?.recoveryPin === 'string' ? body.recoveryPin.trim() : '';

  if (token) {
    const h = await sha256Hex(token, salt);
    if (h === row.owner_token_hash) {
      return json({ ok: true, ownerToken: token, ownerName: row.owner_name }, 200, { 'Cache-Control': 'no-store' });
    }
  }

  if (pin && row.recovery_pin_hash) {
    const ph = await sha256Hex(pin.toLowerCase(), salt);
    if (ph === row.recovery_pin_hash) {
      // Mint a fresh device token and rotate owner_token_hash OR issue a recovery token.
      // To avoid invalidating the original device, keep a fresh token only if requested; wait:
      // Rotating would log out old browser, so instead return a deterministic signed session? Better:
      // Update owner_token_hash to the new token so this recovered device owns it cleanly!
      const newToken = genSecret(24);
      const newHash = await sha256Hex(newToken, salt);
      await env.WORLD_TREE_DB.batch([
        env.WORLD_TREE_DB.prepare(
          'UPDATE personal_trees SET owner_token_hash = ? WHERE id = ?'
        ).bind(newHash, treeId),
        env.WORLD_TREE_DB.prepare(
          'UPDATE point_spends SET owner_token_hash = ? WHERE owner_token_hash = ?'
        ).bind(newHash, row.owner_token_hash),
      ]);
      return json({ ok: true, ownerToken: newToken, ownerName: row.owner_name, rotated: true }, 200, { 'Cache-Control': 'no-store' });
    }
  }

  return json({ error: 'invalid_credentials' }, 403);
}

async function handlePatchTree(request, treeId, env) {
  if (!/^[a-z0-9]{6,16}$/.test(treeId)) return json({ error: 'invalid_id' }, 400);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }

  const ownerToken = request.headers.get('X-Owner-Token') || body?.ownerToken || '';
  if (!ownerToken) return json({ error: 'unauthorized' }, 401);

  const row = await env.WORLD_TREE_DB.prepare(
    'SELECT id, owner_token_hash, notes_count FROM personal_trees WHERE id = ?'
  ).bind(treeId).first();
  if (!row) return json({ error: 'not_found' }, 404);

  const salt = env.RATE_SALT || 'world-tree-2026-v1';
  if ((await sha256Hex(ownerToken, salt)) !== row.owner_token_hash) {
    return json({ error: 'unauthorized' }, 403);
  }

  const updates = [];
  const binds = [];

  if (typeof body?.isPublic === 'boolean') {
    updates.push('is_public = ?');
    binds.push(body.isPublic ? 1 : 0);
  }
  if (typeof body?.recoveryPin === 'string' && body.recoveryPin.trim().length >= 4 && body.recoveryPin.trim().length <= 32) {
    updates.push('recovery_pin_hash = ?');
    binds.push(await sha256Hex(body.recoveryPin.trim().toLowerCase(), salt));
  }
  if (Number(row.notes_count || 0) === 0) {
    if (typeof body?.ownerName === 'string') {
      const check = sanitizeText(body.ownerName, { min: 1, max: 20 });
      if (check.ok) { updates.push('owner_name = ?'); binds.push(check.value); }
    }
    if (TREE_KEYS.has(body?.treeKey)) { updates.push('tree_key = ?'); binds.push(body.treeKey); }
    if (BACKDROPS.has(body?.backdrop)) { updates.push('backdrop = ?'); binds.push(body.backdrop); }
    if (LIGHTS.has(body?.light)) { updates.push('light = ?'); binds.push(body.light); }
    if (Array.isArray(body?.items)) {
      updates.push('items_json = ?');
      binds.push(JSON.stringify(sanitizeStudioItems(body.items)));
    }
  }

  if (updates.length > 0) {
    binds.push(treeId);
    await env.WORLD_TREE_DB.prepare(`UPDATE personal_trees SET ${updates.join(', ')} WHERE id = ?`).bind(...binds).run();
  }

  return json({ ok: true }, 200, { 'Cache-Control': 'no-store' });
}

async function handleAddTreeNote(request, treeId, env) {
  if (!/^[a-z0-9]{6,16}$/.test(treeId)) return json({ error: 'invalid_id' }, 400);
  let body;
  try { body = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }

  const treeRow = await env.WORLD_TREE_DB.prepare(
    'SELECT * FROM personal_trees WHERE id = ?'
  ).bind(treeId).first();
  if (!treeRow) return json({ error: 'not_found' }, 404);

  const ornamentKey = String(body?.ornamentKey || 'red');
  if (!STUDIO_ITEM_KEYS.has(ornamentKey)) return json({ error: 'invalid_ornament' }, 400);

  const site = Number(body?.site);
  if (!Number.isInteger(site) || site < 0 || site > 300) return json({ error: 'invalid_site' }, 400);

  const senderCheck = sanitizeText(body?.senderName, {
    min: 1,
    max: 20,
    requiredErr: 'sender_required',
    longErr: 'sender_too_long',
    blockedErr: 'sender_blocked',
  });
  if (!senderCheck.ok) return json({ error: senderCheck.error }, 400);

  const noteCheck = sanitizeText(body?.noteText, {
    min: 1,
    max: 200,
    requiredErr: 'note_required',
    longErr: 'note_too_long',
    blockedErr: 'note_blocked',
  });
  if (!noteCheck.ok) return json({ error: noteCheck.error }, 400);

  const clientHash = await hashClient(request, env, body?.clientId);

  const countRow = await env.WORLD_TREE_DB.prepare(
    'SELECT COUNT(*) AS cnt FROM tree_notes WHERE tree_id = ? AND client_hash = ?'
  ).bind(treeId, clientHash).first();
  if (Number(countRow?.cnt || 0) >= MAX_NOTES_PER_FRIEND) {
    return json({ error: 'friend_limit_reached', limit: MAX_NOTES_PER_FRIEND }, 429);
  }

  // Optional 1-tap viral auto-tree creation in the SAME tap!
  let createdTree = null;
  let senderTreeId = typeof body?.senderTreeId === 'string' && /^[a-z0-9]{6,16}$/.test(body.senderTreeId)
    ? body.senderTreeId
    : '';

  if (body?.alsoCreateTree === true && !senderTreeId) {
    createdTree = await createPersonalTreeInternal(env, {
      ownerName: senderCheck.value,
      treeKey: TREE_KEYS.has(body?.newTreeKey) ? body.newTreeKey : treeRow.tree_key,
      backdrop: BACKDROPS.has(body?.newBackdrop) ? body.newBackdrop : treeRow.backdrop,
      light: 'warm',
      items: Array.isArray(body?.newTreeItems) ? body.newTreeItems : [{ key: 'star', site: 90 }],
      isPublic: true,
      parentTreeId: treeId,
      clientHash,
    });
    senderTreeId = createdTree.id;
  }

  const now = Date.now();
  const noteId = genId(10);
  await env.WORLD_TREE_DB.batch([
    env.WORLD_TREE_DB.prepare(
      `INSERT INTO tree_notes (
        id, tree_id, site, ornament_key, sender_name, note_text,
        is_public, is_anonymous, sender_tree_id, client_hash, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      noteId,
      treeId,
      site,
      ornamentKey,
      senderCheck.value,
      noteCheck.value,
      body?.isPublic ? 1 : 0,
      body?.isAnonymous ? 1 : 0,
      senderTreeId,
      clientHash,
      now
    ),
    env.WORLD_TREE_DB.prepare(
      'UPDATE personal_trees SET notes_count = notes_count + 1 WHERE id = ?'
    ).bind(treeId),
  ]);

  const newTotal = Number(treeRow.notes_count || 0) + 1;

  return json({
    ok: true,
    notesCount: newTotal,
    litUp: newTotal >= TREE_GOAL_NOTES,
    note: {
      id: noteId,
      site,
      ornamentKey,
      senderName: senderCheck.value,
      noteText: noteCheck.value,
      isPublic: Boolean(body?.isPublic),
      isAnonymous: Boolean(body?.isAnonymous),
      isMine: true,
      canRead: true,
      senderTreeId,
      createdAt: now,
    },
    createdTree,
  }, 201, { 'Cache-Control': 'no-store' });
}

/* ============================================================================
 * 3. STAR POINTS + 3D CINEMATIC HOLIDAY GIFT REELS + GUEST CHECKOUT
 * ============================================================================ */

async function handlePoints(request, env) {
  let body = {};
  try { body = await request.json(); } catch {}
  const pts = await computeStarPoints(env, body?.ownerTokens || []);
  return json({
    ok: true,
    views: pts.views,
    grown: pts.grown,
    giftOpens: pts.giftOpens,
    earned: pts.earned,
    spent: pts.spent,
    available: pts.available,
    giftUnlockCost: GIFT_UNLOCK_POINTS,
    worldGoldenCost: WORLD_GOLDEN_POINTS,
  }, 200, { 'Cache-Control': 'no-store' });
}

async function handleOrnamentStatus(request, env) {
  let body = {};
  try { body = await request.json(); } catch {}
  const st = await computeOrnamentUnlocks(env, body?.ownerTokens || []);
  return json({
    ok: true,
    hasOwnedTree: st.hasOwnedTree,
    uniqueVisitors: st.uniqueVisitors,
    uniqueNoteFriends: st.uniqueNoteFriends,
    spentVisits: st.spentVisits,
    spentNotes: st.spentNotes,
    availableVisits: st.availableVisits,
    availableNotes: st.availableNotes,
    unlockedKeys: st.unlockedKeys,
  }, 200, { 'Cache-Control': 'no-store' });
}

async function handleOrnamentUnlock(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }

  const ornamentKey = String(body?.ornamentKey || '').trim();
  const rule = ORNAMENT_UNLOCK_RULES[ornamentKey];
  if (!rule) return json({ error: 'invalid_ornament' }, 400);

  const methodReq = body?.method === 'visit' || body?.method === 'note' ? body.method : 'auto';
  const ownerTokens = body?.ownerTokens || [];
  const st = await computeOrnamentUnlocks(env, ownerTokens);

  if (!st.hasOwnedTree || !st.primaryOwnerHash) {
    return json({ error: 'no_tree_yet' }, 400);
  }

  if (st.unlockedKeys.includes(ornamentKey)) {
    return json({
      ok: true,
      alreadyUnlocked: true,
      ornamentKey,
      hasOwnedTree: st.hasOwnedTree,
      uniqueVisitors: st.uniqueVisitors,
      uniqueNoteFriends: st.uniqueNoteFriends,
      spentVisits: st.spentVisits,
      spentNotes: st.spentNotes,
      availableVisits: st.availableVisits,
      availableNotes: st.availableNotes,
      unlockedKeys: st.unlockedKeys,
    }, 200, { 'Cache-Control': 'no-store' });
  }

  let chosen = '';
  if (methodReq === 'note') {
    if (rule.notes > 0 && st.availableNotes >= rule.notes) chosen = 'note';
  } else if (methodReq === 'visit') {
    if (st.availableVisits >= rule.visits) chosen = 'visit';
  } else {
    // Auto: prefer friend note credit for legendary items when available, else visit credit
    if (rule.notes > 0 && st.availableNotes >= rule.notes) chosen = 'note';
    else if (st.availableVisits >= rule.visits) chosen = 'visit';
  }

  if (!chosen) {
    return json({
      error: 'insufficient_progress',
      ornamentKey,
      neededVisits: rule.visits,
      neededNotes: rule.notes,
      availableVisits: st.availableVisits,
      availableNotes: st.availableNotes,
      uniqueVisitors: st.uniqueVisitors,
      uniqueNoteFriends: st.uniqueNoteFriends,
    }, 400);
  }

  const rowId = `ou_${st.primaryOwnerHash.slice(0, 12)}_${ornamentKey}`;
  const reason = chosen === 'note' ? 'ornament_unlock_note' : 'ornament_unlock_visit';
  await env.WORLD_TREE_DB.prepare(
    'INSERT OR IGNORE INTO point_spends (id, owner_token_hash, points, reason, ref_id, created_at) VALUES (?, ?, 0, ?, ?, ?)'
  ).bind(rowId, st.primaryOwnerHash, reason, ornamentKey, Date.now()).run();

  const updated = await computeOrnamentUnlocks(env, ownerTokens);
  return json({
    ok: true,
    unlocked: true,
    ornamentKey,
    method: chosen,
    hasOwnedTree: updated.hasOwnedTree,
    uniqueVisitors: updated.uniqueVisitors,
    uniqueNoteFriends: updated.uniqueNoteFriends,
    spentVisits: updated.spentVisits,
    spentNotes: updated.spentNotes,
    availableVisits: updated.availableVisits,
    availableNotes: updated.availableNotes,
    unlockedKeys: updated.unlockedKeys,
  }, 200, { 'Cache-Control': 'no-store' });
}

async function handleCreateGift(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }

  const recipientCheck = sanitizeText(body?.recipientName, {
    min: 1, max: 24, requiredErr: 'recipient_required', longErr: 'recipient_too_long', blockedErr: 'recipient_blocked',
  });
  if (!recipientCheck.ok) return json({ error: recipientCheck.error }, 400);

  const senderCheck = sanitizeText(body?.senderName || 'Your Friend', {
    min: 1, max: 24, requiredErr: 'sender_required', longErr: 'sender_too_long', blockedErr: 'sender_blocked',
  });
  if (!senderCheck.ok) return json({ error: senderCheck.error }, 400);

  const greetingCheck = sanitizeText(body?.greeting || 'Merry Christmas & Happy Holidays', {
    min: 1, max: 160, requiredErr: 'greeting_required', longErr: 'greeting_too_long', blockedErr: 'greeting_blocked',
  });
  if (!greetingCheck.ok) return json({ error: greetingCheck.error }, 400);

  const relationship = typeof body?.relationship === 'string' ? body.relationship.trim().slice(0, 32) : '';
  const theme = GIFT_THEMES.has(body?.theme) ? body.theme : 'snowglobe';
  const treeKey = TREE_KEYS.has(body?.treeKey) ? body.treeKey : 'pine';
  const backdrop = BACKDROPS.has(body?.backdrop) ? body.backdrop : 'room';
  const light = LIGHTS.has(body?.light) ? body.light : 'warm';
  const items = sanitizeStudioItems(body?.items);
  const sourceTreeId = typeof body?.sourceTreeId === 'string' && /^[a-z0-9]{6,16}$/.test(body.sourceTreeId)
    ? body.sourceTreeId : '';

  const allowedPrices = new Set([299, 499, 699, 990]);
  const priceCents = allowedPrices.has(Number(body?.priceCents)) ? Number(body.priceCents) : 499;

  const salt = env.RATE_SALT || 'world-tree-2026-v1';
  const id = genId(8);
  const existingToken = typeof body?.ownerToken === 'string' && body.ownerToken.trim().length >= 8
    ? body.ownerToken.trim() : '';
  const ownerToken = existingToken || genSecret(24);
  const ownerTokenHash = await sha256Hex(ownerToken, salt);
  const clientHash = await hashClient(request, env, body?.clientId);
  const now = Date.now();

  await env.WORLD_TREE_DB.prepare(
    `INSERT INTO gift_reels (
      id, recipient_name, sender_name, relationship, greeting, theme,
      tree_key, backdrop, light, items_json, source_tree_id,
      tier, unlock_method, price_cents, owner_token_hash, views, client_hash, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'preview', '', ?, ?, 0, ?, ?)`
  ).bind(
    id, recipientCheck.value, senderCheck.value, relationship, greetingCheck.value, theme,
    treeKey, backdrop, light, JSON.stringify(items), sourceTreeId,
    priceCents, ownerTokenHash, clientHash, now
  ).run();

  return json({
    ok: true,
    ownerToken,
    gift: {
      id,
      recipientName: recipientCheck.value,
      senderName: senderCheck.value,
      relationship,
      greeting: greetingCheck.value,
      theme,
      treeKey,
      backdrop,
      light,
      items,
      sourceTreeId,
      tier: 'preview',
      unlocked: false,
      priceCents,
      views: 0,
      createdAt: now,
    },
  }, 201, { 'Cache-Control': 'no-store' });
}

async function handleGetGift(request, giftId, env) {
  if (!/^[a-z0-9]{6,16}$/.test(giftId)) return json({ error: 'invalid_id' }, 400);

  const url = new URL(request.url);
  const clientId = url.searchParams.get('cid') || '';
  const ownerToken = request.headers.get('X-Owner-Token') || url.searchParams.get('ot') || '';
  const salt = env.RATE_SALT || 'world-tree-2026-v1';

  const row = await env.WORLD_TREE_DB.prepare('SELECT * FROM gift_reels WHERE id = ?').bind(giftId).first();
  if (!row) return json({ error: 'not_found' }, 404);

  const isOwner = Boolean(ownerToken && (await sha256Hex(ownerToken, salt)) === row.owner_token_hash);
  const clientHash = await hashClient(request, env, clientId);

  let views = Number(row.views || 0);
  if (!isOwner) {
    const ins = await env.WORLD_TREE_DB.prepare(
      'INSERT OR IGNORE INTO gift_visits (gift_id, client_hash, created_at) VALUES (?, ?, ?)'
    ).bind(giftId, clientHash, Date.now()).run();
    if (ins.meta && ins.meta.changes > 0) {
      await env.WORLD_TREE_DB.prepare('UPDATE gift_reels SET views = views + 1 WHERE id = ?').bind(giftId).run();
      views += 1;
    }
  }

  let items = [];
  try { items = JSON.parse(row.items_json || '[]'); } catch {}

  return json({
    ok: true,
    isOwner,
    unlockCostPoints: GIFT_UNLOCK_POINTS,
    gift: {
      id: row.id,
      recipientName: row.recipient_name,
      senderName: row.sender_name,
      relationship: row.relationship,
      greeting: row.greeting,
      theme: row.theme,
      treeKey: row.tree_key,
      backdrop: row.backdrop,
      light: row.light,
      items,
      sourceTreeId: row.source_tree_id,
      tier: row.tier,
      unlocked: row.tier === 'unlocked',
      unlockMethod: row.unlock_method,
      priceCents: Number(row.price_cents || 499),
      views,
      createdAt: row.created_at,
    },
  }, 200, { 'Cache-Control': 'no-store' });
}

async function handleUnlockGiftWithPoints(request, giftId, env) {
  if (!/^[a-z0-9]{6,16}$/.test(giftId)) return json({ error: 'invalid_id' }, 400);
  let body = {};
  try { body = await request.json(); } catch {}

  const row = await env.WORLD_TREE_DB.prepare('SELECT id, tier, owner_token_hash FROM gift_reels WHERE id = ?').bind(giftId).first();
  if (!row) return json({ error: 'not_found' }, 404);
  if (row.tier === 'unlocked') return json({ ok: true, unlocked: true, alreadyUnlocked: true });

  const pts = await computeStarPoints(env, body?.ownerTokens || []);
  if (pts.available < GIFT_UNLOCK_POINTS || pts.hashes.length === 0) {
    return json({
      error: 'insufficient_points',
      required: GIFT_UNLOCK_POINTS,
      available: pts.available,
    }, 402);
  }

  const now = Date.now();
  await env.WORLD_TREE_DB.batch([
    env.WORLD_TREE_DB.prepare(
      'INSERT INTO point_spends (id, owner_token_hash, points, reason, ref_id, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).bind(genId(10), pts.hashes[0], GIFT_UNLOCK_POINTS, 'gift_unlock', giftId, now),
    env.WORLD_TREE_DB.prepare(
      "UPDATE gift_reels SET tier = 'unlocked', unlock_method = 'points' WHERE id = ?"
    ).bind(giftId),
  ]);

  return json({
    ok: true,
    unlocked: true,
    unlockMethod: 'points',
    remainingPoints: pts.available - GIFT_UNLOCK_POINTS,
  }, 200, { 'Cache-Control': 'no-store' });
}

async function fulfillOrder(env, ctx, order, paidEmail = '') {
  const now = Date.now();
  const finalEmail = (paidEmail || order.email || '').trim().toLowerCase().slice(0, 120);
  const stmts = [
    env.WORLD_TREE_DB.prepare(
      "UPDATE gift_orders SET status = 'paid', paid_at = ?, email = ? WHERE order_id = ?"
    ).bind(now, finalEmail, order.order_id),
  ];

  if (order.product_type === 'gift') {
    stmts.push(
      env.WORLD_TREE_DB.prepare(
        "UPDATE gift_reels SET tier = 'unlocked', unlock_method = 'paid' WHERE id = ?"
      ).bind(order.target_id)
    );
  } else if (order.product_type === 'world_golden') {
    const slotId = Number(order.target_id);
    if (Number.isInteger(slotId) && slotId >= 1 && slotId <= TOTAL_SLOTS) {
      stmts.push(
        env.WORLD_TREE_DB.prepare(
          "INSERT OR IGNORE INTO world_tree_golden (slot_id, style, badge_text, unlock_method, order_id, client_hash, created_at) VALUES (?, 'golden-halo', '', 'paid', ?, '', ?)"
        ).bind(slotId, order.order_id, now)
      );
    }
  }

  await env.WORLD_TREE_DB.batch(stmts);
  if (order.product_type === 'world_golden') {
    await purgeCaches(ctx, Number(order.target_id));
  }
}

function safeReturnUrl(raw, fallbackOrigin) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return fallbackOrigin;
    const host = u.hostname.toLowerCase();
    const fallbackHost = new URL(fallbackOrigin).hostname.toLowerCase();
    if (
      host === fallbackHost ||
      host === 'decomytree.christmas' ||
      host.endsWith('.decomytree.christmas') ||
      host === 'christmastree.fun' ||
      host.endsWith('.christmastree.fun') ||
      host === 'localhost' ||
      host === '127.0.0.1'
    ) {
      return u.toString();
    }
  } catch {}
  return fallbackOrigin;
}

async function handleCheckout(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }

  const productKey = String(body?.productKey || '');
  const product = PRODUCTS[productKey];
  if (!product) return json({ error: 'invalid_product' }, 400);

  const targetId = String(body?.targetId || '').trim();
  if (!targetId) return json({ error: 'target_required' }, 400);

  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase().slice(0, 120) : '';
  const returnUrl = safeReturnUrl(body?.returnUrl, new URL(request.url).origin);

  const salt = env.RATE_SALT || 'world-tree-2026-v1';
  const ownerToken = typeof body?.ownerToken === 'string' ? body.ownerToken.trim() : '';
  const ownerTokenHash = ownerToken ? await sha256Hex(ownerToken, salt) : '';
  const orderId = `ord_${genId(12)}`;
  const now = Date.now();

  await env.WORLD_TREE_DB.prepare(
    `INSERT INTO gift_orders (
      order_id, product_type, target_id, product_key, amount_cents, currency,
      status, email, provider, provider_session_id, owner_token_hash, created_at, paid_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, '', '', ?, ?, 0)`
  ).bind(
    orderId, product.type, targetId, productKey, product.amountCents, product.currency,
    email, ownerTokenHash, now
  ).run();

  // Provider 1: Stripe Checkout (Zero-account Guest Checkout + Cards / Apple Pay / Google Pay / Link)
  if (env.STRIPE_SECRET_KEY) {
    const successUrl = new URL(returnUrl);
    successUrl.searchParams.set('paid', '1');
    successUrl.searchParams.set('order', orderId);
    const cancelUrl = new URL(returnUrl);
    cancelUrl.searchParams.set('canceled', '1');

    const form = new URLSearchParams();
    form.set('mode', 'payment');
    form.set('success_url', successUrl.toString());
    form.set('cancel_url', cancelUrl.toString());
    form.set('client_reference_id', orderId);
    form.set('allow_promotion_codes', 'true');
    form.set('metadata[order_id]', orderId);
    form.set('metadata[product_type]', product.type);
    form.set('metadata[target_id]', targetId);
    if (email) form.set('customer_email', email);
    form.set('line_items[0][quantity]', '1');
    form.set('line_items[0][price_data][currency]', product.currency.toLowerCase());
    form.set('line_items[0][price_data][unit_amount]', String(product.amountCents));
    form.set('line_items[0][price_data][product_data][name]', product.name);
    form.set('line_items[0][price_data][product_data][tax_code]', env.STRIPE_TAX_CODE || 'txcd_10000000');
    form.set(
      'line_items[0][price_data][product_data][description]',
      product.type === 'gift'
        ? 'One-time digital unlock: 1080p watermark-free 3D orbit video, 4K PNG, and interactive 3D gift page.'
        : `Permanent 3D Golden Halo shimmer upgrade for World Tree ornament #${targetId}.`
    );

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
    const stripeData = await stripeRes.json();
    if (!stripeRes.ok || !stripeData.url) {
      return json({ error: 'provider_error', detail: stripeData?.error?.message || 'Stripe error' }, 502);
    }

    await env.WORLD_TREE_DB.prepare(
      "UPDATE gift_orders SET provider = 'stripe', provider_session_id = ? WHERE order_id = ?"
    ).bind(stripeData.id || '', orderId).run();

    return json({
      ok: true,
      orderId,
      provider: 'stripe',
      checkoutUrl: stripeData.url,
      amountCents: product.amountCents,
      currency: product.currency,
    }, 200, { 'Cache-Control': 'no-store' });
  }

  // Provider 2: External hosted checkout URL (fallback)
  if (env.PAYMENT_CHECKOUT_URL) {
    const u = new URL(env.PAYMENT_CHECKOUT_URL);
    u.searchParams.set('order_id', orderId);
    u.searchParams.set('product', productKey);
    u.searchParams.set('amount', String(product.amountCents));
    u.searchParams.set('return_url', returnUrl);
    if (email) u.searchParams.set('email', email);

    await env.WORLD_TREE_DB.prepare(
      "UPDATE gift_orders SET provider = 'hosted' WHERE order_id = ?"
    ).bind(orderId).run();

    return json({
      ok: true,
      orderId,
      provider: 'hosted',
      checkoutUrl: u.toString(),
      amountCents: product.amountCents,
      currency: product.currency,
    }, 200, { 'Cache-Control': 'no-store' });
  }

  return json({
    ok: false,
    error: 'checkout_not_configured',
    orderId,
    amountCents: product.amountCents,
    currency: product.currency,
  }, 503, { 'Cache-Control': 'no-store' });
}

async function handleOrderStatus(orderId, env, ctx) {
  if (!/^ord_[a-z0-9]{8,20}$/.test(orderId)) return json({ error: 'invalid_order' }, 400);
  const order = await env.WORLD_TREE_DB.prepare('SELECT * FROM gift_orders WHERE order_id = ?').bind(orderId).first();
  if (!order) return json({ error: 'not_found' }, 404);

  // Actively verify with Stripe API if Checkout returned before webhook arrived
  if (order.status === 'pending' && order.provider === 'stripe' && order.provider_session_id && env.STRIPE_SECRET_KEY) {
    try {
      const res = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(order.provider_session_id)}`, {
        headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` },
      });
      if (res.ok) {
        const sess = await res.json();
        if (sess.payment_status === 'paid') {
          const paidEmail = sess.customer_details?.email || sess.customer_email || '';
          await fulfillOrder(env, ctx, order, paidEmail);
          order.status = 'paid';
          order.paid_at = Date.now();
        }
      }
    } catch {}
  }

  return json({
    ok: true,
    orderId: order.order_id,
    status: order.status,
    productType: order.product_type,
    targetId: order.target_id,
    amountCents: order.amount_cents,
    currency: order.currency,
    paidAt: order.paid_at,
  }, 200, { 'Cache-Control': 'no-store' });
}

function timingSafeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function handlePaymentWebhook(request, env, ctx) {
  const rawBody = await request.text();
  const sharedSecret = env.PAYMENT_WEBHOOK_SECRET || '';
  const headerSecret = request.headers.get('X-Webhook-Secret') || '';

  if (sharedSecret && headerSecret && timingSafeHexEqual(headerSecret, sharedSecret)) {
    let payload;
    try { payload = JSON.parse(rawBody); } catch { return json({ error: 'invalid_json' }, 400); }
    const orderId = String(payload?.orderId || payload?.order_id || '');
    if (!orderId) return json({ error: 'order_required' }, 400);
    const order = await env.WORLD_TREE_DB.prepare('SELECT * FROM gift_orders WHERE order_id = ?').bind(orderId).first();
    if (!order) return json({ error: 'not_found' }, 404);
    if (order.status !== 'paid') await fulfillOrder(env, ctx, order, payload?.email || '');
    return json({ ok: true, fulfilled: true });
  }

  // Stripe Webhook verification (HMAC-SHA256 + timestamp replay window + multi-v1 key rotation support)
  if (env.STRIPE_WEBHOOK_SECRET) {
    const sig = request.headers.get('Stripe-Signature') || '';
    let timestamp = '';
    const v1Sigs = [];
    for (const part of sig.split(',')) {
      const idx = part.indexOf('=');
      if (idx === -1) continue;
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (k === 't') timestamp = v;
      else if (k === 'v1') v1Sigs.push(v);
    }
    const tsNum = Number(timestamp);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!timestamp || !Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > 300 || v1Sigs.length === 0) {
      return json({ error: 'invalid_signature' }, 400);
    }

    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(env.STRIPE_WEBHOOK_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${rawBody}`));
    const expectedHex = [...new Uint8Array(mac)].map(b => b.toString(16).padStart(2, '0')).join('');
    if (!v1Sigs.some(candidate => timingSafeHexEqual(candidate, expectedHex))) {
      return json({ error: 'signature_mismatch' }, 401);
    }

    let event;
    try { event = JSON.parse(rawBody); } catch { return json({ error: 'invalid_json' }, 400); }
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const sess = event.data?.object || {};
      const orderId = sess.client_reference_id || sess.metadata?.order_id;
      const paidEmail = sess.customer_details?.email || sess.customer_email || '';
      if (orderId && (sess.payment_status === 'paid' || event.type === 'checkout.session.async_payment_succeeded')) {
        const order = await env.WORLD_TREE_DB.prepare('SELECT * FROM gift_orders WHERE order_id = ?').bind(orderId).first();
        if (order && order.status !== 'paid') await fulfillOrder(env, ctx, order, paidEmail);
      }
    }
    return json({ ok: true, received: true });
  }

  return json({ error: 'webhook_not_configured' }, 403);
}

async function handleCheckoutRestore(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'invalid_json' }, 400); }
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!email || !email.includes('@')) return json({ error: 'invalid_email' }, 400);

  const { results } = await env.WORLD_TREE_DB.prepare(
    "SELECT order_id, product_type, target_id, paid_at FROM gift_orders WHERE email = ? AND status = 'paid' ORDER BY paid_at DESC LIMIT 10"
  ).bind(email).all();

  return json({
    ok: true,
    orders: (results || []).map(r => ({
      orderId: r.order_id,
      productType: r.product_type,
      targetId: r.target_id,
      paidAt: r.paid_at,
    })),
  }, 200, { 'Cache-Control': 'no-store' });
}

/* ============================================================================
 * ROUTER
 * ============================================================================ */

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname.startsWith('/api/')) {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }

      try {
        // --- World Tree APIs ---
        if (pathname.startsWith('/api/world-tree')) {
          if (request.method === 'GET' && pathname === '/api/world-tree/snapshot') {
            return await handleSnapshot(request, env, ctx);
          }
          if (request.method === 'GET' && pathname === '/api/world-tree/meta') {
            return await handleMeta(env, ctx);
          }
          if (request.method === 'GET' && pathname === '/api/world-tree/slots') {
            return await handleBatchSlots(url, env);
          }
          if (request.method === 'POST' && pathname === '/api/world-tree/hang') {
            return await handleHang(request, env, ctx);
          }
          const slotMatch = pathname.match(/^\/api\/world-tree\/slot\/(\d+)$/);
          if (request.method === 'GET' && slotMatch) {
            return await handleSlotDetail(Number(slotMatch[1]), env, ctx);
          }
          const likeMatch = pathname.match(/^\/api\/world-tree\/slot\/(\d+)\/like$/);
          if (request.method === 'POST' && likeMatch) {
            return await handleLike(request, Number(likeMatch[1]), env, ctx);
          }
          const goldenMatch = pathname.match(/^\/api\/world-tree\/slot\/(\d+)\/golden$/);
          if (request.method === 'POST' && goldenMatch) {
            return await handleWorldGoldenUpgrade(request, Number(goldenMatch[1]), env, ctx);
          }
          return json({ error: 'not_found' }, 404);
        }

        // --- Personal 3D Social Trees ---
        if (request.method === 'POST' && pathname === '/api/trees') {
          return await handleCreateTree(request, env);
        }
        if (request.method === 'GET' && pathname === '/api/trees/top') {
          return await handleTopTrees(env);
        }
        const codeMatch = pathname.match(/^\/api\/trees\/code\/([A-Za-z0-9]+)$/);
        if (request.method === 'GET' && codeMatch) {
          return await handleLookupCode(codeMatch[1], env);
        }
        const treeMatch = pathname.match(/^\/api\/trees\/([a-z0-9]+)$/);
        if (treeMatch) {
          if (request.method === 'GET') return await handleGetTree(request, treeMatch[1], env);
          if (request.method === 'PATCH') return await handlePatchTree(request, treeMatch[1], env);
        }
        const verifyMatch = pathname.match(/^\/api\/trees\/([a-z0-9]+)\/verify-owner$/);
        if (request.method === 'POST' && verifyMatch) {
          return await handleVerifyOwner(request, verifyMatch[1], env);
        }
        const notesMatch = pathname.match(/^\/api\/trees\/([a-z0-9]+)\/notes$/);
        if (request.method === 'POST' && notesMatch) {
          return await handleAddTreeNote(request, notesMatch[1], env);
        }

        // --- Star Points & Tiered Ornament Unlocks ---
        if (request.method === 'POST' && pathname === '/api/points') {
          return await handlePoints(request, env);
        }
        if (request.method === 'POST' && pathname === '/api/ornaments/status') {
          return await handleOrnamentStatus(request, env);
        }
        if (request.method === 'POST' && pathname === '/api/ornaments/unlock') {
          return await handleOrnamentUnlock(request, env);
        }

        // --- 3D Gift Reels ---
        if (request.method === 'POST' && pathname === '/api/gifts') {
          return await handleCreateGift(request, env);
        }
        const giftMatch = pathname.match(/^\/api\/gifts\/([a-z0-9]+)$/);
        if (request.method === 'GET' && giftMatch) {
          return await handleGetGift(request, giftMatch[1], env);
        }
        const unlockPtsMatch = pathname.match(/^\/api\/gifts\/([a-z0-9]+)\/unlock-points$/);
        if (request.method === 'POST' && unlockPtsMatch) {
          return await handleUnlockGiftWithPoints(request, unlockPtsMatch[1], env);
        }

        // --- Guest Checkout & Webhooks ---
        if (request.method === 'POST' && pathname === '/api/checkout') {
          return await handleCheckout(request, env);
        }
        if (request.method === 'POST' && pathname === '/api/checkout/restore') {
          return await handleCheckoutRestore(request, env);
        }
        const orderMatch = pathname.match(/^\/api\/checkout\/(ord_[a-z0-9]+)$/);
        if (request.method === 'GET' && orderMatch) {
          return await handleOrderStatus(orderMatch[1], env, ctx);
        }
        if (request.method === 'POST' && pathname === '/api/webhooks/payment') {
          return await handlePaymentWebhook(request, env, ctx);
        }

        return json({ error: 'not_found' }, 404);
      } catch (err) {
        return json({ error: 'server_error', message: err?.message || 'Unknown error' }, 500);
      }
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not found', { status: 404 });
  },
};
