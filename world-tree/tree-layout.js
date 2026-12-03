import { TOTAL_SLOTS } from './catalog.js';

// Golden-ratio monumental European plaza Christmas tree (~20.5m total height, ~12.5m wide skirt)
export const PLINTH_TOP = 1.28;
export const CROWN_BASE = 1.65;
export const CROWN_TOP = 18.85;
export const TREE_HEIGHT = CROWN_TOP - CROWN_BASE;
export const R_BASE = 6.25;
export const R_TOP = 0.28;
export const STAR_Y = 19.65;
export const ORNAMENT_RADIUS = 0.088;

const GOLDEN_ANGLE = 2.399963229728653;

function hash01(n) {
  let x = (n + 0x9e3779b9) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

/**
 * Natural Norway spruce silhouette radius at normalized height t in [0, 1] (0 = lush bottom skirt, 1 = spire).
 * Features gentle outward sweep near the bottom skirt and organic tiered bough undulation.
 */
export function crownRadiusAt(t) {
  const u = Math.max(0, Math.min(1, 1 - t));
  // Full graceful holiday fir curve: lush skirt at bottom, elegant taper toward summit
  const base = R_TOP + (R_BASE - R_TOP) * Math.pow(u, 0.87);
  const skirtFlare = Math.exp(-t * 9.5) * 0.32;
  const tiers = 19;
  const ripple = 1 + 0.055 * Math.sin(t * tiers * Math.PI * 2) * (1 - t * 0.42);
  return (base + skirtFlare) * ripple;
}

/**
 * Deterministically compute all 10,000 ornament slot transforms nestled along outer spruce bough tips.
 * Area-preserving sampling along the cone guarantees uniform visual spacing from apex (#1) to skirt (#10000).
 */
export function createSlotTable() {
  const posX = new Float32Array(TOTAL_SLOTS);
  const posY = new Float32Array(TOTAL_SLOTS);
  const posZ = new Float32Array(TOTAL_SLOTS);
  const normX = new Float32Array(TOTAL_SLOTS);
  const normY = new Float32Array(TOTAL_SLOTS);
  const normZ = new Float32Array(TOTAL_SLOTS);
  const yaw = new Float32Array(TOTAL_SLOTS);
  const tilt = new Float32Array(TOTAL_SLOTS);

  for (let i = 0; i < TOTAL_SLOTS; i++) {
    const u = (i + 0.5) / TOTAL_SLOTS;
    const tRaw = 1 - Math.sqrt(u);
    const tJitter = (hash01(i * 3 + 1) - 0.5) * 0.0024;
    const t = Math.min(0.994, Math.max(0.008, tRaw + tJitter));

    const y = CROWN_BASE + t * TREE_HEIGHT;
    const theta = i * GOLDEN_ANGLE + (hash01(i * 3 + 2) - 0.5) * 0.045;
    const rOuter = crownRadiusAt(t);
    // Nestle right along outer pine needle tips
    const r = rOuter + 0.06 + (hash01(i * 3 + 3) - 0.45) * 0.12;

    const cx = Math.cos(theta);
    const sz = Math.sin(theta);

    posX[i] = cx * r;
    posY[i] = y;
    posZ[i] = sz * r;

    const slope = 0.34;
    const invLen = 1 / Math.hypot(cx, slope, sz);
    normX[i] = cx * invLen;
    normY[i] = slope * invLen;
    normZ[i] = sz * invLen;

    yaw[i] = Math.atan2(cx, sz);
    tilt[i] = (hash01(i * 5 + 7) - 0.5) * 0.16;
  }

  return {
    count: TOTAL_SLOTS,
    posX,
    posY,
    posZ,
    normX,
    normY,
    normZ,
    yaw,
    tilt,
    getSlot(slotId) {
      const i = slotId - 1;
      if (i < 0 || i >= TOTAL_SLOTS) return null;
      return {
        slotId,
        x: posX[i],
        y: posY[i],
        z: posZ[i],
        nx: normX[i],
        ny: normY[i],
        nz: normZ[i],
        yaw: yaw[i],
      };
    },
  };
}

/**
 * Pick an inviting open slot near the camera's current facing angle (or scenic mid-crown).
 */
export function pickRecommendedEmptySlot(table, snapshot, preferredAzimuth = null) {
  const { posX, posY, posZ } = table;
  const candidates = [];
  const totalChecks = 600;
  const seedBase = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  for (let k = 0; k < totalChecks; k++) {
    const idx = Math.floor(hash01(seedBase + k * 17) * TOTAL_SLOTS);
    if (snapshot[idx] !== 0) continue;
    const y = posY[idx];
    let score = y >= 4.0 && y <= 15.0 ? 2.0 : 0.85;
    if (preferredAzimuth !== null) {
      const a = Math.atan2(posX[idx], posZ[idx]);
      let d = Math.abs(a - preferredAzimuth);
      if (d > Math.PI) d = Math.PI * 2 - d;
      score += Math.max(0, 1.5 - d);
    }
    candidates.push({ slotId: idx + 1, score: score + Math.random() * 0.9 });
  }
  if (candidates.length > 0) {
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0].slotId;
  }
  const start = Math.floor(Math.random() * TOTAL_SLOTS);
  for (let k = 0; k < TOTAL_SLOTS; k++) {
    const idx = (start + k) % TOTAL_SLOTS;
    if (snapshot[idx] === 0) return idx + 1;
  }
  return null;
}

/**
 * Find up to `maxCount` empty slots nearest to the camera's focus point on the camera-facing side of the tree.
 */
export function findVisibleEmptySlots(table, snapshot, camPos, focusY, maxCount = 96) {
  const { posX, posY, posZ, normX, normZ } = table;
  const cx = camPos.x;
  const cz = camPos.z;
  const camHorizDist = Math.hypot(cx, cz) || 1;
  const camDirX = cx / camHorizDist;
  const camDirZ = cz / camHorizDist;

  const tFocus = Math.min(0.98, Math.max(0.02, (focusY - CROWN_BASE) / TREE_HEIGHT));
  const rFocus = crownRadiusAt(tFocus);
  const fx = camDirX * rFocus;
  const fy = focusY;
  const fz = camDirZ * rFocus;

  const picked = [];
  let worstScore = Infinity;
  let worstIdx = -1;

  for (let i = 0; i < TOTAL_SLOTS; i++) {
    if (snapshot[i] !== 0) continue;
    const facing = normX[i] * camDirX + normZ[i] * camDirZ;
    if (facing < 0.30) continue;

    const dx = posX[i] - fx;
    const dy = (posY[i] - fy) * 1.15;
    const dz = posZ[i] - fz;
    const distSq = dx * dx + dy * dy + dz * dz;

    if (picked.length < maxCount) {
      picked.push({ idx: i, score: distSq });
      if (picked.length === maxCount) {
        worstScore = -1;
        for (let j = 0; j < maxCount; j++) {
          if (picked[j].score > worstScore) {
            worstScore = picked[j].score;
            worstIdx = j;
          }
        }
      }
    } else if (distSq < worstScore) {
      picked[worstIdx].idx = i;
      picked[worstIdx].score = distSq;
      worstScore = -1;
      for (let j = 0; j < maxCount; j++) {
        if (picked[j].score > worstScore) {
          worstScore = picked[j].score;
          worstIdx = j;
        }
      }
    }
  }

  picked.sort((a, b) => a.score - b.score);
  return picked.map(p => p.idx);
}

/**
 * Ultra-fast analytic ray-sphere picker across all 10,000 slots (< 0.4 ms).
 */
export function pickSlotByRay(ray, table, snapshot, { visibleEmptyIndices = null, hitScale = 1.4 } = {}) {
  const ox = ray.origin.x;
  const oy = ray.origin.y;
  const oz = ray.origin.z;
  const dx = ray.direction.x;
  const dy = ray.direction.y;
  const dz = ray.direction.z;
  const { posX, posY, posZ } = table;

  let bestSlot = 0;
  let bestKind = null;
  let bestT = Infinity;

  for (let i = 0; i < TOTAL_SLOTS; i++) {
    if (snapshot[i] === 0) continue;
    const vx = posX[i] - ox;
    const vy = posY[i] - oy;
    const vz = posZ[i] - oz;
    const proj = vx * dx + vy * dy + vz * dz;
    if (proj <= 0.2 || proj >= bestT) continue;
    const perpSq = vx * vx + vy * vy + vz * vz - proj * proj;
    const r = Math.min(0.42, Math.max(ORNAMENT_RADIUS * hitScale, proj * 0.017));
    if (perpSq <= r * r) {
      bestT = proj;
      bestSlot = i + 1;
      bestKind = 'hung';
    }
  }

  if (visibleEmptyIndices && visibleEmptyIndices.length > 0) {
    for (let k = 0; k < visibleEmptyIndices.length; k++) {
      const i = visibleEmptyIndices[k];
      if (snapshot[i] !== 0) continue;
      const vx = posX[i] - ox;
      const vy = posY[i] - oy;
      const vz = posZ[i] - oz;
      const proj = vx * dx + vy * dy + vz * dz;
      if (proj <= 0.2 || proj >= bestT) continue;
      const perpSq = vx * vx + vy * vy + vz * vz - proj * proj;
      const r = Math.min(0.38, Math.max(ORNAMENT_RADIUS * 1.5, proj * 0.018));
      if (perpSq <= r * r) {
        bestT = proj;
        bestSlot = i + 1;
        bestKind = 'empty';
      }
    }
  }

  return bestSlot ? { slotId: bestSlot, kind: bestKind, distance: bestT } : null;
}
