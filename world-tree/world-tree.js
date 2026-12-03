import * as T from '../studio/vendor/three.js';
import { createEnvironmentMap, glowSpriteTexture } from '../studio/textures.js';
import { createStudioAudio } from '../studio/audio.js';
import { composePhotoCard } from '../studio/postcard.js';
import { getAllOwnerTokens } from '../studio/social.js';
import {
  TOTAL_SLOTS,
  ORNAMENTS,
  ORNAMENT_BY_ID,
  WISHES,
  ornamentSvg,
  countryFlag,
  createWorldI18n,
} from './catalog.js';
import {
  createSlotTable,
  crownRadiusAt,
  CROWN_BASE,
  TREE_HEIGHT,
  pickRecommendedEmptySlot,
  findVisibleEmptySlots,
  pickSlotByRay,
} from './tree-layout.js';
import { createOrnamentBlueprints } from './ornament-geometries.js';
import { buildWorldTreeEnvironment } from './giant-tree.js';

const $ = sel => document.querySelector(sel);
const clamp = T.MathUtils.clamp;

const STORAGE_CLIENT = 'world-tree-client-id-v1';
const STORAGE_NICK = 'world-tree-nick-v1';
const STORAGE_MY = 'world-tree-my-slots-v1';
const STORAGE_LIKED = 'world-tree-liked-v1';

const i18n = createWorldI18n();
i18n.initDoc();
const audio = createStudioAudio();
audio.setWorld('market');

function getOrCreateClientId() {
  try {
    let id = localStorage.getItem(STORAGE_CLIENT);
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
      localStorage.setItem(STORAGE_CLIENT, id);
    }
    return id;
  } catch {
    return `anon-${Math.random().toString(36).slice(2, 12)}`;
  }
}

function loadJsonStorage(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}

function saveJsonStorage(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
}

const clientId = getOrCreateClientId();
const mySlots = new Set(loadJsonStorage(STORAGE_MY, []));
const likedSlots = new Set(loadJsonStorage(STORAGE_LIKED, []));

const apiBase = new URLSearchParams(location.search).get('api') || '';
const apiUrl = path => `${apiBase}${path}`;

const isEmbedded = (() => {
  try { return window.self !== window.top; } catch { return true; }
})();
if (isEmbedded) {
  document.documentElement.classList.add('is-embedded');
  const backLink = $('#back-studio');
  if (backLink && /decomytree\.christmas/i.test(document.referrer || '')) {
    backLink.href = 'https://decomytree.christmas/';
    backLink.target = '_top';
  }
}

function buildCanonicalSlotUrl(slotId) {
  const params = new URLSearchParams(location.search);
  const customBase = params.get('shareBase');
  if (customBase) {
    const u = new URL(customBase, location.href);
    u.searchParams.set('slot', String(slotId));
    return u.toString();
  }
  const host = location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') {
    const u = new URL(location.href);
    u.searchParams.delete('api');
    u.searchParams.set('slot', String(slotId));
    return u.toString();
  }
  return `https://decomytree.christmas/world-tree?slot=${slotId}`;
}

// Core state
const slotTable = createSlotTable();
let snapshot = new Uint8Array(TOTAL_SLOTS);
let snapshotEtag = '';
let hungCount = 0;
let recentEvents = [];
let tickerIdx = 0;
let lightModeIdx = 0;
const LIGHT_MODES = ['warm', 'colour', 'starlight'];

let autoOrbit = true;
let selectedSlotId = null;
let inspectedRecord = null;
let pendingHangSlotId = null;
let chosenOrnamentId = 7; // Default: Golden Star
let chosenWishId = 1;
let cardRatio = 'portrait';
let cardContextRecord = null;
let lastVisibleEmpty = [];
let emptyRefreshAccum = 0;
let toastTimer = null;

// Smooth damped camera state — responsive full-tree framing so the entire 20.5m tree + summit star fits cleanly!
function computeFullDistance() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  // Portrait phones need extra pullback so both the wide 12.5m tree skirt AND 20.5m summit star stay in frame
  return aspect < 0.85 ? 39.0 : aspect < 1.2 ? 34.5 : 30.5;
}
const FULL_VIEW = { azimuth: 0.28, elevation: 0.11, distance: computeFullDistance(), targetY: 10.2 };
const camTarget = { ...FULL_VIEW };
const camCurrent = { ...FULL_VIEW };

// Three.js scene setup
const canvas = $('#world-canvas');
const scene = new T.Scene();
scene.background = new T.Color(0x0b152a);
scene.fog = new T.FogExp2(0x101d36, 0.0072);

const camera = new T.PerspectiveCamera(48, 1, 0.15, 240);
const renderer = new T.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;

scene.environment = createEnvironmentMap(renderer, 'market');

// Balanced European winter market lighting rig (matches buildMarketWorld!)
const hemiLight = new T.HemisphereLight(0xa4c6f8, 0x352936, 0.98);
const keyLight = new T.DirectionalLight(0xffe4bc, 1.85);
keyLight.position.set(-16, 26, 20);
const rimLight = new T.DirectionalLight(0x9ac6ff, 1.38);
rimLight.position.set(16, 20, -22);
const treeGlowLow = new T.PointLight(0xffb858, 28, 36, 1.55);
treeGlowLow.position.set(0, 6.0, 0);
const treeGlowMid = new T.PointLight(0xffcb72, 22, 32, 1.55);
treeGlowMid.position.set(0, 13.5, 0);
const plazaFill = new T.PointLight(0xffb45c, 16, 38, 1.5);
plazaFill.position.set(12, 8.5, 14);
scene.add(hemiLight, keyLight, rimLight, treeGlowLow, treeGlowMid, plazaFill);

// Build Giant Tree & Winter Plaza environment
const envWorld = buildWorldTreeEnvironment(scene);

// 16 InstancedMesh pools for up to 10,000 3D ornaments (max 16 draw calls total!)
const blueprints = createOrnamentBlueprints();
const ornamentPools = new Map();
const ornamentGroup = new T.Group();
scene.add(ornamentGroup);

// Allocate flexible capacities (grows seamlessly if > capacity for one type)
function createPool(id, capacity = 1200) {
  const bp = blueprints.get(id);
  const mesh = new T.InstancedMesh(bp.geo, bp.mat, capacity);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  ornamentGroup.add(mesh);
  const pool = { id, mesh, capacity, slotToInstance: new Map() };
  ornamentPools.set(id, pool);
  return pool;
}

for (let id = 1; id <= 16; id++) {
  createPool(id, 1200);
}

// Track recently placed pop-in animation (slotId -> { startMs, ornId, instIdx })
const popAnimations = new Map();

const dummyObj = new T.Object3D();
function composeSlotMatrix(slotIdx, scale = 1.0) {
  dummyObj.position.set(slotTable.posX[slotIdx], slotTable.posY[slotIdx], slotTable.posZ[slotIdx]);
  dummyObj.rotation.set(slotTable.tilt[slotIdx], slotTable.yaw[slotIdx], 0);
  dummyObj.scale.setScalar(scale);
  dummyObj.updateMatrix();
  return dummyObj.matrix;
}

function rebuildOrnamentInstances() {
  // Count each ornament type first so we resize any pool exceeding initial capacity
  const counts = new Int32Array(17);
  let total = 0;
  for (let i = 0; i < TOTAL_SLOTS; i++) {
    const id = snapshot[i];
    if (id >= 1 && id <= 16) {
      counts[id]++;
      total++;
    }
  }
  hungCount = total;

  for (let id = 1; id <= 16; id++) {
    let pool = ornamentPools.get(id);
    if (counts[id] > pool.capacity) {
      ornamentGroup.remove(pool.mesh);
      pool.mesh.dispose();
      pool = createPool(id, Math.max(counts[id] + 512, pool.capacity * 2));
    }
    pool.mesh.count = 0;
    pool.slotToInstance.clear();
  }

  for (let i = 0; i < TOTAL_SLOTS; i++) {
    const id = snapshot[i];
    if (id < 1 || id > 16) continue;
    const pool = ornamentPools.get(id);
    const idx = pool.mesh.count++;
    pool.mesh.setMatrixAt(idx, composeSlotMatrix(i, 1.0));
    pool.slotToInstance.set(i + 1, idx);
  }

  for (const pool of ornamentPools.values()) {
    pool.mesh.instanceMatrix.needsUpdate = true;
  }

  updateCounterUI();
}

// Dynamic empty-slot golden marker pool (only shows up to 96 nearby open spots in view!)
const EMPTY_MARKER_MAX = 96;
const emptyGeo = new T.OctahedronGeometry(0.068, 0);
const emptyMat = new T.MeshBasicMaterial({
  color: 0xffe49a,
  transparent: true,
  opacity: 0.78,
});
const emptyMarkers = new T.InstancedMesh(emptyGeo, emptyMat, EMPTY_MARKER_MAX);
emptyMarkers.count = 0;
emptyMarkers.frustumCulled = false;
scene.add(emptyMarkers);

const MIN_Y = 2.6;
const MAX_Y = 18.6;
const MAX_DIST = 54.0;
const minDistAtY = y => crownRadiusAt(clamp((y - CROWN_BASE) / TREE_HEIGHT, 0, 1)) + 1.75;

function updateEmptyMarkers(time) {
  // Show glowing open spots when zoomed closer to the tree surface or actively picking/hanging
  const surfaceDist = camCurrent.distance - crownRadiusAt(clamp((camCurrent.targetY - CROWN_BASE) / TREE_HEIGHT, 0, 1));
  const showMarkers = surfaceDist < 12.5 || pendingHangSlotId !== null;
  if (!showMarkers || hungCount >= TOTAL_SLOTS) {
    emptyMarkers.count = 0;
    lastVisibleEmpty = [];
    return;
  }

  lastVisibleEmpty = findVisibleEmptySlots(
    slotTable,
    snapshot,
    camera.position,
    camCurrent.targetY,
    surfaceDist < 6.5 ? 96 : 64
  );

  const pulse = 0.88 + 0.24 * Math.sin(time * 3.4);
  for (let k = 0; k < lastVisibleEmpty.length; k++) {
    const slotIdx = lastVisibleEmpty[k];
    dummyObj.position.set(slotTable.posX[slotIdx], slotTable.posY[slotIdx], slotTable.posZ[slotIdx]);
    dummyObj.rotation.set(0, time * 0.9 + k * 0.3, 0);
    dummyObj.scale.setScalar(pulse);
    dummyObj.updateMatrix();
    emptyMarkers.setMatrixAt(k, dummyObj.matrix);
  }
  emptyMarkers.count = lastVisibleEmpty.length;
  emptyMarkers.instanceMatrix.needsUpdate = true;
}

// Shimmering 3D Golden Halo rings for upgraded World Tree ornaments (single draw call!)
const GOLDEN_HALO_MAX = 500;
const goldenHaloGeo = new T.TorusGeometry(0.28, 0.026, 10, 28);
const goldenHaloMat = new T.MeshBasicMaterial({
  color: 0xffe07a,
  transparent: true,
  opacity: 0.92,
});
const goldenHaloMesh = new T.InstancedMesh(goldenHaloGeo, goldenHaloMat, GOLDEN_HALO_MAX);
goldenHaloMesh.count = 0;
goldenHaloMesh.frustumCulled = false;
scene.add(goldenHaloMesh);
let goldenSlotsSet = new Set();

function syncGoldenHalos(ids) {
  goldenSlotsSet = new Set(Array.isArray(ids) ? ids : []);
  let idx = 0;
  for (const slotId of goldenSlotsSet) {
    if (idx >= GOLDEN_HALO_MAX) break;
    const s = slotTable.getSlot(slotId);
    if (!s) continue;
    dummyObj.position.set(s.x, s.y, s.z);
    dummyObj.lookAt(s.x + s.nx, s.y + s.ny, s.z + s.nz);
    dummyObj.scale.setScalar(1.0);
    dummyObj.updateMatrix();
    goldenHaloMesh.setMatrixAt(idx++, dummyObj.matrix);
  }
  goldenHaloMesh.count = idx;
  goldenHaloMesh.instanceMatrix.needsUpdate = true;
}

// Highlight beacon ring around the currently focused / selected slot
const beaconGroup = new T.Group();
beaconGroup.visible = false;
const beaconRing = new T.Mesh(
  new T.TorusGeometry(0.24, 0.022, 10, 28),
  new T.MeshBasicMaterial({ color: 0xffe28a, transparent: true, opacity: 0.92 })
);
const beaconGlow = new T.Sprite(
  new T.SpriteMaterial({
    map: glowSpriteTexture(),
    color: 0xffd778,
    transparent: true,
    opacity: 0.85,
    blending: T.AdditiveBlending,
    depthWrite: false,
  })
);
beaconGlow.scale.setScalar(0.92);
beaconGroup.add(beaconRing, beaconGlow);
scene.add(beaconGroup);

function setBeacon(slotId) {
  selectedSlotId = slotId;
  if (!slotId) {
    beaconGroup.visible = false;
    return;
  }
  const s = slotTable.getSlot(slotId);
  if (!s) return;
  beaconGroup.visible = true;
  beaconGroup.position.set(s.x, s.y, s.z);
  beaconGroup.lookAt(s.x + s.nx, s.y + s.ny, s.z + s.nz);
}

// Smooth camera navigation (positions camera `offsetFromSurface` meters cleanly in front of the ornament!)
function flyToSlot(slotId, offsetFromSurface = 3.6) {
  const s = slotTable.getSlot(slotId);
  if (!s) return;
  autoOrbit = false;
  updateOrbitButton();

  const desiredAz = Math.atan2(s.x, s.z);
  let diff = desiredAz - camTarget.azimuth;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  const slotR = Math.hypot(s.x, s.z);
  camTarget.azimuth += diff;
  camTarget.elevation = clamp(0.05, -0.14, 0.45);
  camTarget.targetY = clamp(s.y, MIN_Y, MAX_Y);
  camTarget.distance = clamp(slotR + offsetFromSurface, minDistAtY(camTarget.targetY), MAX_DIST);
  $('#height-slider').value = String(camTarget.targetY.toFixed(1));
  setBeacon(slotId);
}

function resetFullView() {
  camTarget.elevation = FULL_VIEW.elevation;
  camTarget.distance = computeFullDistance();
  camTarget.targetY = FULL_VIEW.targetY;
  $('#height-slider').value = String(FULL_VIEW.targetY.toFixed(1));
  setBeacon(null);
  hideInspectCard();
}

function updateCamera(dt) {
  if (autoOrbit) {
    camTarget.azimuth += dt * 0.14;
  }
  const damp = 1 - Math.exp(-dt * 6.5);
  camCurrent.azimuth += (camTarget.azimuth - camCurrent.azimuth) * damp;
  camCurrent.elevation += (camTarget.elevation - camCurrent.elevation) * damp;
  camCurrent.distance += (camTarget.distance - camCurrent.distance) * damp;
  camCurrent.targetY += (camTarget.targetY - camCurrent.targetY) * damp;

  const cosE = Math.cos(camCurrent.elevation);
  const sinE = Math.sin(camCurrent.elevation);
  // Keep camera smoothly above the cozy 4.5m market chalet roofs whenever zoomed far out (> 26m)
  const minCamY = camCurrent.distance > 25 ? 6.2 : 1.5;
  camera.position.set(
    Math.sin(camCurrent.azimuth) * cosE * camCurrent.distance,
    Math.max(minCamY, camCurrent.targetY + sinE * camCurrent.distance),
    Math.cos(camCurrent.azimuth) * cosE * camCurrent.distance
  );
  camera.lookAt(0, camCurrent.targetY, 0);
}

// Toast helper
function showToast(msg, duration = 3200) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, duration);
}

function setHint(text) {
  $('#hint-banner').textContent = text;
}

// API client
async function fetchSnapshot(force = false) {
  try {
    const headers = {};
    if (!force && snapshotEtag) headers['If-None-Match'] = snapshotEtag;
    const res = await fetch(apiUrl('/api/world-tree/snapshot'), { headers });
    if (res.status === 304) return false;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const etag = res.headers.get('ETag');
    if (etag) snapshotEtag = etag;
    const buf = await res.arrayBuffer();
    if (buf.byteLength === TOTAL_SLOTS) {
      snapshot = new Uint8Array(buf);
      rebuildOrnamentInstances();
      return true;
    }
  } catch (err) {
    console.warn('[world-tree] snapshot sync failed:', err);
  }
  return false;
}

async function fetchMeta() {
  try {
    const res = await fetch(apiUrl('/api/world-tree/meta'));
    if (!res.ok) return;
    const data = await res.json();
    if (typeof data.hungCount === 'number' && data.hungCount !== hungCount) {
      hungCount = data.hungCount;
      updateCounterUI();
    }
    if (Array.isArray(data.recent)) {
      recentEvents = data.recent;
      renderTicker();
    }
    if (Array.isArray(data.goldenSlots)) {
      syncGoldenHalos(data.goldenSlots);
    }
  } catch {}
}

async function fetchSlotDetail(slotId) {
  const res = await fetch(apiUrl(`/api/world-tree/slot/${slotId}`));
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// UI Updates
function updateCounterUI() {
  const t = i18n.t();
  const rem = Math.max(0, TOTAL_SLOTS - hungCount);
  $('#hung-counter').textContent = t.hungCounter(hungCount, TOTAL_SLOTS);
  $('#remaining-counter').textContent = t.remaining(rem);
  const pct = Math.min(100, (hungCount / TOTAL_SLOTS) * 100);
  $('#progress-fill').style.width = `${pct.toFixed(2)}%`;
  $('#progress-bar-wrap').setAttribute('aria-valuenow', String(hungCount));
  if (rem === 0) {
    setHint(t.hintTreeFull);
  }
}

function updateMyBadge() {
  const badge = $('#my-badge');
  if (mySlots.size > 0) {
    badge.textContent = String(mySlots.size);
    badge.hidden = false;
  } else {
    badge.hidden = true;
  }
}

function updateOrbitButton() {
  const t = i18n.t();
  const btn = $('#btn-orbit');
  btn.setAttribute('aria-pressed', String(autoOrbit));
  $('#btn-orbit-label').textContent = autoOrbit ? t.orbitPause : t.orbitAuto;
}

function updateLightButton() {
  const t = i18n.t();
  const mode = LIGHT_MODES[lightModeIdx];
  $('#btn-lights-label').textContent =
    mode === 'warm' ? t.lightsWarm : mode === 'colour' ? t.lightsColour : t.lightsStar;
}

function renderTicker() {
  const btn = $('#live-ticker');
  const txt = $('#ticker-text');
  const t = i18n.t();
  btn.hidden = false;
  if (recentEvents.length === 0) {
    txt.textContent = t.tickerEmpty;
    btn.dataset.slotId = '';
    return;
  }
  const ev = recentEvents[tickerIdx % recentEvents.length];
  txt.textContent = `${countryFlag(ev.country)} ${t.tickerItem(ev.nickname, i18n.ornamentName(ev.ornamentId), ev.slotId.toLocaleString())}`;
  btn.dataset.slotId = String(ev.slotId);
}

function applyAllLanguageStrings() {
  const t = i18n.t();
  document.title = t.pageTitle;
  $('#back-studio-label').textContent = t.backStudio;
  $('#brand-title').textContent = t.brandTitle;
  $('#brand-sub').textContent = t.brandSub;
  $('#jump-input').placeholder = t.jumpPlaceholder;
  $('#jump-btn').textContent = t.jumpBtn;
  $('#btn-my-label').textContent = t.myOrnaments;
  $('#btn-card-label').textContent = t.photoBtn;
  $('#btn-hang-label').textContent = t.hangCta;
  $('#btn-find-label').textContent = t.findSpot;
  $('#btn-reset-label').textContent = t.resetView;
  $('#hang-title').textContent = t.hangModalTitle;
  $('#hang-reroll').textContent = `${t.findSpot} ↻`;
  $('#lbl-ornament').textContent = t.chooseOrnament;
  $('#lbl-nickname').textContent = t.nicknameLabel;
  $('#nickname-input').placeholder = t.nicknamePlaceholder;
  $('#lbl-wish').textContent = t.wishLabel;
  $('#btn-cancel-hang').textContent = t.cancel;
  $('#btn-submit-hang').textContent = `✦ ${t.submitHang}`;
  $('#inspect-copy').textContent = t.copySlotLink;
  $('#inspect-card-btn').textContent = t.makeCard;
  if ($('#inspect-golden')) $('#inspect-golden').textContent = '✨ Golden Halo';
  $('#inspect-hang-here').textContent = `✦ ${t.hangHere}`;
  $('#celebrate-title').textContent = t.celebrateTitle;
  $('#celebrate-copy').textContent = t.copySlotLink;
  $('#celebrate-card').textContent = t.makeCard;
  $('#celebrate-done').textContent = t.done;
  $('#card-title').textContent = t.cardTitle;
  $('#card-save-btn').textContent = t.savePng;
  $('#my-title').textContent = t.myTitle;
  $('#copy-title').textContent = t.copySlotLink;
  $('#copy-desc').textContent = t.copyFallbackDesc;
  const fsBtn = $('#btn-fullscreen');
  if (fsBtn) {
    const inFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    fsBtn.title = inFs ? t.exitFullscreen : t.fullscreen;
    fsBtn.setAttribute('aria-label', fsBtn.title);
    fsBtn.setAttribute('aria-pressed', String(inFs));
  }

  setHint(t.hintDefault);
  updateCounterUI();
  updateOrbitButton();
  updateLightButton();
  renderOrnamentPicker();
  renderWishPicker();
  renderTicker();
  if (inspectedRecord) showInspectRecord(inspectedRecord);
}

// Render Hang Modal pickers
function renderOrnamentPicker() {
  const grid = $('#ornament-grid');
  grid.innerHTML = ORNAMENTS.map(item => `
    <button type="button" class="orn-card" role="radio"
      aria-checked="${item.id === chosenOrnamentId}"
      data-orn-id="${item.id}">
      ${ornamentSvg(item)}
      <span>${item.en}</span>
    </button>
  `).join('');
}

function renderWishPicker() {
  const list = $('#wish-list');
  list.innerHTML = WISHES.map(w => `
    <button type="button" class="wish-option" role="radio"
      aria-checked="${w.id === chosenWishId}"
      data-wish-id="${w.id}">
      ${w.en}
    </button>
  `).join('');
}

// Inspect Card
function hideInspectCard() {
  $('#inspect-card').hidden = true;
  inspectedRecord = null;
}

function showInspectRecord(rec) {
  const t = i18n.t();
  inspectedRecord = rec;
  const orn = ORNAMENT_BY_ID.get(rec.ornamentId) || ORNAMENTS[0];
  $('#inspect-icon').innerHTML = ornamentSvg(orn);
  $('#inspect-slot').textContent = `#${rec.slotId.toLocaleString()}`;
  $('#inspect-orn-name').textContent = i18n.ornamentName(rec.ornamentId);
  $('#inspect-flag').textContent = countryFlag(rec.country);
  $('#inspect-nick').textContent = rec.nickname;
  $('#inspect-time').textContent = i18n.relativeTime(rec.createdAt);
  $('#inspect-wish').textContent = `“${i18n.wishText(rec.wishId)}”`;
  $('#inspect-like-count').textContent = String(rec.likes || 0);

  const isLiked = likedSlots.has(rec.slotId);
  const likeBtn = $('#inspect-like');
  likeBtn.classList.toggle('is-liked', isLiked);
  $('#inspect-like-label').textContent = isLiked ? t.likedBtn : t.likeBtn;

  $('#inspect-hung-actions').hidden = false;
  $('#inspect-empty-actions').hidden = true;
  $('#inspect-card').hidden = false;
}

function showInspectEmpty(slotId) {
  const t = i18n.t();
  inspectedRecord = null;
  pendingHangSlotId = slotId;
  $('#inspect-icon').innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="10" fill="none" stroke="#f0c97a" stroke-width="2" stroke-dasharray="4 3"/><text x="20" y="25" text-anchor="middle" fill="#f0c97a" font-size="16">✦</text></svg>`;
  $('#inspect-slot').textContent = `#${slotId.toLocaleString()}`;
  $('#inspect-orn-name').textContent = '';
  $('#inspect-flag').textContent = '✨';
  $('#inspect-nick').textContent = t.slotBadge(slotId);
  $('#inspect-time').textContent = '';
  $('#inspect-wish').textContent = t.inspectEmpty(slotId);
  $('#inspect-hung-actions').hidden = true;
  $('#inspect-empty-actions').hidden = false;
  $('#inspect-card').hidden = false;
}

async function inspectSlot(slotId, { fly = true } = {}) {
  const t = i18n.t();
  if (fly) {
    flyToSlot(slotId, 3.6);
    setHint(t.hintFlySlot(slotId));
  } else {
    setBeacon(slotId);
  }

  // Update URL query cleanly without polluting browser history
  const nextUrl = new URL(location.href);
  nextUrl.searchParams.set('slot', String(slotId));
  history.replaceState(null, '', nextUrl);

  if (snapshot[slotId - 1] === 0) {
    showInspectEmpty(slotId);
    return;
  }

  try {
    const rec = await fetchSlotDetail(slotId);
    if (rec) {
      showInspectRecord(rec);
    } else {
      showInspectEmpty(slotId);
    }
  } catch {
    showToast(t.errNetwork);
  }
}

// Hang Flow
function openHangDialog(slotId) {
  const t = i18n.t();
  const target = slotId || pickRecommendedEmptySlot(slotTable, snapshot, camCurrent.azimuth);
  if (!target) {
    showToast(t.hintTreeFull);
    return;
  }
  pendingHangSlotId = target;
  flyToSlot(target, 3.5);
  hideInspectCard();

  $('#hang-slot-badge').textContent = t.slotBadge(target);
  $('#hang-error').hidden = true;

  // Restore saved nickname if empty
  const nickInput = $('#nickname-input');
  if (!nickInput.value) {
    try { nickInput.value = localStorage.getItem(STORAGE_NICK) || ''; } catch {}
  }
  $('#nick-count').textContent = `${[...nickInput.value].length} / 16`;

  $('#hang-dialog').showModal();
}

function rerollHangSlot() {
  const t = i18n.t();
  const next = pickRecommendedEmptySlot(slotTable, snapshot, null);
  if (!next) {
    showToast(t.hintTreeFull);
    return;
  }
  pendingHangSlotId = next;
  flyToSlot(next, 3.5);
  $('#hang-slot-badge').textContent = t.slotBadge(next);
  $('#hang-error').hidden = true;
  audio.playSoftClick();
}

async function submitHang(e) {
  e.preventDefault();
  const t = i18n.t();
  const errEl = $('#hang-error');
  const submitBtn = $('#btn-submit-hang');
  const nickname = $('#nickname-input').value.trim();

  if (!nickname) {
    errEl.textContent = t.errNicknameRequired;
    errEl.hidden = false;
    return;
  }
  if ([...nickname].length > 16) {
    errEl.textContent = t.errNicknameLong;
    errEl.hidden = false;
    return;
  }

  errEl.hidden = true;
  submitBtn.disabled = true;
  submitBtn.textContent = t.submitting;

  try {
    const res = await fetch(apiUrl('/api/world-tree/hang'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        slotId: pendingHangSlotId,
        ornamentId: chosenOrnamentId,
        nickname,
        wishId: chosenWishId,
        clientId,
      }),
    });
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      if (data.error === 'slot_taken') {
        // Sync snapshot & switch seamlessly to suggested nearby open spot!
        if (data.suggestedSlot) {
          pendingHangSlotId = data.suggestedSlot;
          $('#hang-slot-badge').textContent = t.slotBadge(data.suggestedSlot);
          flyToSlot(data.suggestedSlot, 3.5);
        }
        errEl.textContent = t.errSlotTaken(data.suggestedSlot);
        fetchSnapshot(true);
      } else if (data.error === 'daily_limit') {
        errEl.textContent = t.errDailyLimit;
      } else if (data.error === 'cooldown') {
        errEl.textContent = t.errCooldown;
      } else if (data.error === 'nickname_blocked') {
        errEl.textContent = t.errNicknameBlocked;
      } else if (data.error === 'nickname_too_long') {
        errEl.textContent = t.errNicknameLong;
      } else {
        errEl.textContent = t.errNetwork;
      }
      errEl.hidden = false;
      return;
    }

    // Success! Save nickname & my slot
    try { localStorage.setItem(STORAGE_NICK, data.ornament.nickname); } catch {}
    mySlots.add(data.ornament.slotId);
    saveJsonStorage(STORAGE_MY, [...mySlots]);
    updateMyBadge();

    // Optimistically update local binary snapshot & rebuild instances with celebratory spring pop-in!
    const slotId = data.ornament.slotId;
    snapshot[slotId - 1] = data.ornament.ornamentId;
    rebuildOrnamentInstances();
    const pool = ornamentPools.get(data.ornament.ornamentId);
    const instIdx = pool?.slotToInstance.get(slotId);
    if (instIdx !== undefined) {
      popAnimations.set(slotId, { startMs: performance.now(), ornId: data.ornament.ornamentId, instIdx });
    }

    // Trigger 3D sparkle burst + chime
    const s = slotTable.getSlot(slotId);
    if (s) envWorld.triggerBurst(s.x, s.y, s.z, 0xffe28a);
    audio.playPlace('topper');

    // Update ticker immediately
    recentEvents.unshift(data.ornament);
    tickerIdx = 0;
    renderTicker();

    // Update URL query to the new slot
    const nextUrl = new URL(location.href);
    nextUrl.searchParams.set('slot', String(slotId));
    history.replaceState(null, '', nextUrl);

    $('#hang-dialog').close();
    pendingHangSlotId = null;
    inspectedRecord = data.ornament;
    showCelebrateModal(data.ornament, data.remainingToday);
  } catch {
    errEl.textContent = t.errNetwork;
    errEl.hidden = false;
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = `✦ ${t.submitHang}`;
  }
}

function showCelebrateModal(rec, remainingToday) {
  const t = i18n.t();
  const orn = ORNAMENT_BY_ID.get(rec.ornamentId) || ORNAMENTS[0];
  $('#celebrate-icon').innerHTML = ornamentSvg(orn);
  $('#celebrate-sub').textContent = t.celebrateSub(rec.slotId);
  $('#celebrate-quote').textContent = `“${i18n.wishText(rec.wishId)}” — ${rec.nickname}`;
  $('#celebrate-quota').textContent = t.celebrateQuota(remainingToday);
  $('#celebrate-dialog').showModal();
}

// Like ornament
async function likeCurrentOrnament() {
  if (!inspectedRecord) return;
  const slotId = inspectedRecord.slotId;
  const t = i18n.t();
  const btn = $('#inspect-like');
  btn.disabled = true;

  try {
    const res = await fetch(apiUrl(`/api/world-tree/slot/${slotId}/like`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId }),
    });
    if (!res.ok) throw new Error();
    const data = await res.json();
    likedSlots.add(slotId);
    saveJsonStorage(STORAGE_LIKED, [...likedSlots]);
    inspectedRecord.likes = data.likes;
    $('#inspect-like-count').textContent = String(data.likes);
    btn.classList.add('is-liked');
    $('#inspect-like-label').textContent = t.likedBtn;

    const s = slotTable.getSlot(slotId);
    if (s) envWorld.triggerBurst(s.x, s.y, s.z, 0xff9db4);
    audio.playPlace('ball');
  } catch {
    showToast(t.errNetwork);
  } finally {
    btn.disabled = false;
  }
}

// Copy direct 3D link to a slot (bulletproof inside cross-origin iframes!)
async function copySlotLink(slotId) {
  const t = i18n.t();
  const link = buildCanonicalSlotUrl(slotId);

  // 1. Modern Clipboard API
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(link);
      showToast(t.copied);
      return;
    } catch {}
  }

  // 2. Legacy execCommand fallback (works in many iframes where Clipboard API is gated)
  try {
    const ta = document.createElement('textarea');
    ta.value = link;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:-999px;left:-999px;opacity:0;';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    if (ok) {
      showToast(t.copied);
      return;
    }
  } catch {}

  // 3. Guaranteed manual-copy dialog with pre-selected URL
  const inp = $('#copy-url-input');
  inp.value = link;
  $('#copy-dialog').showModal();
  setTimeout(() => {
    inp.focus();
    inp.select();
  }, 40);
}

// Commemorative Holiday Card PNG Generator (always renders a full-tree hero portrait!)
const cardCamera = new T.PerspectiveCamera(46, 1, 0.2, 240);

function renderHolidayCard() {
  const t = i18n.t();
  const srcAspect = canvas.width / Math.max(1, canvas.height);
  const dstAspect = cardRatio === 'story' ? (920 / 1110) : cardRatio === 'portrait' ? (1024 / 1104) : (1428 / 784);
  const vCropFactor = srcAspect < dstAspect ? (srcAspect / dstAspect) : 1.0;

  // Choose FOV & pullback distance so the full 20.5m tree + plinth + summit star fits cleanly on desktop & mobile!
  cardCamera.fov = vCropFactor < 0.72 ? 56 : 45;
  cardCamera.aspect = srcAspect;
  cardCamera.updateProjectionMatrix();

  const effHalfTan = Math.tan(T.MathUtils.degToRad(cardCamera.fov * 0.5)) * vCropFactor;
  const targetH = 22.8;
  const dist = clamp((targetH * 0.5) / Math.max(0.18, effHalfTan), 24, 52);

  let az = camCurrent.azimuth;
  if (cardContextRecord) {
    const s = slotTable.getSlot(cardContextRecord.slotId);
    if (s) az = Math.atan2(s.x, s.z);
  }
  const elev = 0.08;
  const lookY = 10.3;
  cardCamera.position.set(
    Math.sin(az) * Math.cos(elev) * dist,
    Math.max(6.4, lookY + Math.sin(elev) * dist),
    Math.cos(az) * Math.cos(elev) * dist
  );
  cardCamera.lookAt(0, lookY, 0);

  // Temporarily hide empty-slot picker markers so the commemorative postcard is pure holiday magic
  const prevMarkersVis = emptyMarkers.visible;
  const prevBeaconVis = beaconGroup.visible;
  emptyMarkers.visible = false;
  if (!cardContextRecord) beaconGroup.visible = false;

  renderer.render(scene, cardCamera);

  const greeting = $('#card-greeting-input').value.trim() || t.cardDefaultGreeting;
  const subtitle = cardContextRecord
    ? `Ornament #${cardContextRecord.slotId.toLocaleString()} · ${cardContextRecord.nickname} · ${t.cardFooter}`
    : `${hungCount.toLocaleString()} / 10,000 · ${t.cardFooter}`;

  composePhotoCard($('#card-canvas'), canvas, {
    style: 'card',
    ratio: cardRatio,
    greeting,
    title: subtitle,
    dateText: String(new Date().getFullYear()),
    lang: i18n.lang,
    shareUrl: cardContextRecord ? buildCanonicalSlotUrl(cardContextRecord.slotId) : location.href,
    siteHost: location.host || 'decomytree.christmas',
  });

  // Restore live interactive camera frame immediately
  emptyMarkers.visible = prevMarkersVis;
  beaconGroup.visible = prevBeaconVis;
  renderer.render(scene, camera);
}

function openCardDialog(record = null) {
  const t = i18n.t();
  cardContextRecord = record;
  $('#card-greeting-input').value = record
    ? `#${record.slotId.toLocaleString()} · ${i18n.wishText(record.wishId).slice(0, 32)}`
    : t.cardDefaultGreeting;
  renderHolidayCard();
  $('#card-dialog').showModal();
}

// My Ornaments Modal
async function openMyDialog() {
  const t = i18n.t();
  const list = $('#my-list');
  const ids = [...mySlots];
  if (ids.length === 0) {
    list.innerHTML = `<p class="my-empty">${t.myEmpty}</p>`;
    $('#my-dialog').showModal();
    return;
  }

  list.innerHTML = `<p class="my-empty">${t.loadingSync}</p>`;
  $('#my-dialog').showModal();

  try {
    const res = await fetch(apiUrl(`/api/world-tree/slots?ids=${ids.join(',')}`));
    const data = await res.json();
    const items = (data.items || []).sort((a, b) => b.createdAt - a.createdAt);
    if (items.length === 0) {
      list.innerHTML = `<p class="my-empty">${t.myEmpty}</p>`;
      return;
    }
    list.innerHTML = items.map(rec => {
      const orn = ORNAMENT_BY_ID.get(rec.ornamentId) || ORNAMENTS[0];
      return `
        <button type="button" class="my-row" data-jump-slot="${rec.slotId}">
          ${ornamentSvg(orn)}
          <div class="my-row-info">
            <div class="my-row-title">
              <span class="slot-chip">#${rec.slotId.toLocaleString()}</span>
              <span>${rec.nickname}</span>
            </div>
            <div class="my-row-wish">${i18n.wishText(rec.wishId)}</div>
          </div>
          <span class="my-row-likes">♥ ${rec.likes || 0}</span>
        </button>
      `;
    }).join('');
  } catch {
    list.innerHTML = `<p class="my-empty">${t.errNetwork}</p>`;
  }
}

// Pointer, Touch & Wheel Gestures on 3D Canvas
const raycaster = new T.Raycaster();
const pointers = new Map();
let tapCandidate = null;
let lastPinchDist = 0;
let lastPinchMidY = 0;

function onPointerDown(e) {
  if (e.button !== undefined && e.button !== 0 && e.button !== 2) return;
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button });

  if (pointers.size === 1) {
    tapCandidate = { x: e.clientX, y: e.clientY, time: performance.now(), moved: false };
  } else if (pointers.size === 2) {
    tapCandidate = null;
    const pts = [...pointers.values()];
    lastPinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    lastPinchMidY = (pts[0].y + pts[1].y) * 0.5;
  }
}

function onPointerMove(e) {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  const dx = e.clientX - prev.x;
  const dy = e.clientY - prev.y;
  prev.x = e.clientX;
  prev.y = e.clientY;

  if (pointers.size === 1) {
    if (tapCandidate && Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y) > 7) {
      tapCandidate.moved = true;
    }
    if (!tapCandidate || tapCandidate.moved) {
      autoOrbit = false;
      updateOrbitButton();
      if (e.shiftKey || prev.button === 2) {
        // Vertical pan along giant tree
        camTarget.targetY = clamp(camTarget.targetY + dy * 0.04, MIN_Y, MAX_Y);
        camTarget.distance = clamp(camTarget.distance, minDistAtY(camTarget.targetY), MAX_DIST);
        $('#height-slider').value = String(camTarget.targetY.toFixed(1));
      } else {
        camTarget.azimuth -= dx * 0.0058;
        camTarget.elevation = clamp(camTarget.elevation + dy * 0.0046, -0.18, 0.65);
      }
    }
  } else if (pointers.size === 2) {
    autoOrbit = false;
    updateOrbitButton();
    const pts = [...pointers.values()];
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    const midY = (pts[0].y + pts[1].y) * 0.5;
    if (lastPinchDist > 0) {
      const ratio = lastPinchDist / Math.max(10, dist);
      camTarget.distance = clamp(camTarget.distance * ratio, minDistAtY(camTarget.targetY), MAX_DIST);
    }
    camTarget.targetY = clamp(camTarget.targetY + (midY - lastPinchMidY) * 0.035, MIN_Y, MAX_Y);
    camTarget.distance = clamp(camTarget.distance, minDistAtY(camTarget.targetY), MAX_DIST);
    $('#height-slider').value = String(camTarget.targetY.toFixed(1));
    lastPinchDist = dist;
    lastPinchMidY = midY;
  }
}

function onPointerUp(e) {
  const wasTap = tapCandidate && !tapCandidate.moved && pointers.size === 1;
  pointers.delete(e.pointerId);
  if (pointers.size < 2) lastPinchDist = 0;

  if (wasTap) {
    const rect = canvas.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(new T.Vector2(ndcX, ndcY), camera);

    const hit = pickSlotByRay(raycaster.ray, slotTable, snapshot, {
      visibleEmptyIndices: lastVisibleEmpty,
      hitScale: 1.4,
    });
    if (hit) {
      audio.playSoftClick();
      inspectSlot(hit.slotId, { fly: hit.distance > 9.5 });
    }
  }
  tapCandidate = null;
}

function onWheel(e) {
  e.preventDefault();
  const factor = e.deltaY > 0 ? 1.09 : 0.915;
  camTarget.distance = clamp(camTarget.distance * factor, minDistAtY(camTarget.targetY), MAX_DIST);
}

canvas.addEventListener('pointerdown', onPointerDown);
canvas.addEventListener('pointermove', onPointerMove);
canvas.addEventListener('pointerup', onPointerUp);
canvas.addEventListener('pointercancel', onPointerUp);
canvas.addEventListener('wheel', onWheel, { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());

// Wire UI Controls
$('#height-slider').addEventListener('input', e => {
  camTarget.targetY = clamp(Number(e.target.value), MIN_Y, MAX_Y);
  camTarget.distance = clamp(camTarget.distance, minDistAtY(camTarget.targetY), MAX_DIST);
});

$('#btn-hang').addEventListener('click', () => {
  audio.playSoftClick();
  openHangDialog(pendingHangSlotId);
});

$('#btn-find-spot').addEventListener('click', () => {
  const t = i18n.t();
  const spot = pickRecommendedEmptySlot(slotTable, snapshot, null);
  if (!spot) {
    showToast(t.hintTreeFull);
    return;
  }
  audio.playSoftClick();
  inspectSlot(spot, { fly: true });
});

$('#btn-lights').addEventListener('click', () => {
  lightModeIdx = (lightModeIdx + 1) % LIGHT_MODES.length;
  envWorld.setLightMode(LIGHT_MODES[lightModeIdx]);
  updateLightButton();
  audio.playLights();
});

$('#btn-orbit').addEventListener('click', () => {
  autoOrbit = !autoOrbit;
  updateOrbitButton();
  audio.playSoftClick();
});

$('#btn-reset').addEventListener('click', () => {
  resetFullView();
  audio.playSoftClick();
});

$('#btn-audio').addEventListener('click', async () => {
  const on = await audio.toggle();
  $('#btn-audio').setAttribute('aria-pressed', String(on));
});

// Fullscreen toggle (works both standalone and inside decomytree.christmas iframe with allow="fullscreen")
async function toggleFullscreen() {
  const el = document.documentElement;
  const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
  try {
    if (fsEl) {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } else if (el.requestFullscreen) {
      await el.requestFullscreen();
    } else if (el.webkitRequestFullscreen) {
      el.webkitRequestFullscreen();
    }
  } catch {}
}
$('#btn-fullscreen')?.addEventListener('click', toggleFullscreen);
const syncFsState = () => {
  const t = i18n.t();
  const inFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  const btn = $('#btn-fullscreen');
  if (btn) {
    btn.setAttribute('aria-pressed', String(inFs));
    btn.title = inFs ? t.exitFullscreen : t.fullscreen;
    btn.setAttribute('aria-label', btn.title);
  }
  handleResize();
};
document.addEventListener('fullscreenchange', syncFsState);
document.addEventListener('webkitfullscreenchange', syncFsState);

// Allow parent host page (decomytree.christmas/world-tree) to send a slot jump via postMessage
window.addEventListener('message', e => {
  const d = e.data;
  if (d && d.type === 'world-tree:slot') {
    const id = Number(d.slotId);
    if (Number.isInteger(id) && id >= 1 && id <= TOTAL_SLOTS) {
      inspectSlot(id, { fly: true });
    }
  }
});

$('#jump-form').addEventListener('submit', e => {
  e.preventDefault();
  const raw = Number($('#jump-input').value);
  if (!Number.isInteger(raw) || raw < 1 || raw > TOTAL_SLOTS) return;
  $('#jump-input').blur();
  inspectSlot(raw, { fly: true });
});

$('#live-ticker').addEventListener('click', e => {
  const slotId = Number(e.currentTarget.dataset.slotId);
  if (slotId >= 1 && slotId <= TOTAL_SLOTS) {
    inspectSlot(slotId, { fly: true });
  }
});

$('#inspect-close').addEventListener('click', () => {
  hideInspectCard();
  setBeacon(null);
});
$('#inspect-like').addEventListener('click', likeCurrentOrnament);
$('#inspect-copy').addEventListener('click', () => {
  if (inspectedRecord) copySlotLink(inspectedRecord.slotId);
});
$('#inspect-card-btn').addEventListener('click', () => openCardDialog(inspectedRecord));
$('#inspect-golden')?.addEventListener('click', openGoldenDialog);
$('#inspect-hang-here').addEventListener('click', () => openHangDialog(pendingHangSlotId));

async function openGoldenDialog() {
  if (!inspectedRecord) return;
  const slotId = inspectedRecord.slotId;
  const isAlready = Boolean(inspectedRecord.isGolden || goldenSlotsSet.has(slotId));
  $('#golden-title').textContent = isAlready
    ? `✨ #${slotId} Has a Golden Halo`
    : `✨ Upgrade #${slotId} to Golden Halo`;
  $('#golden-desc').textContent =
    'Wrap this ornament in a permanent shimmering 3D Golden Halo visible to players worldwide! Redeem 20 Star Points free, or $2.99 one-time.';
  $('#golden-redeem-pts').textContent = '⭐ Upgrade Free (20 Star Points)';
  $('#golden-pay-btn').textContent = '💳 One-Time Unlock ($2.99)';
  $('#golden-earn-link').textContent = 'Share your 3D tree to earn points →';
  $('#golden-msg').hidden = true;
  $('#golden-redeem-pts').disabled = isAlready;
  $('#golden-pay-btn').disabled = isAlready;
  $('#golden-pts-status').textContent = 'Checking Star Points…';
  $('#golden-dialog').showModal();

  try {
    const res = await fetch(apiUrl('/api/points'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerTokens: getAllOwnerTokens() }),
    });
    if (res.ok) {
      const pts = await res.json();
      const avail = Number(pts.available || 0);
      $('#golden-pts-status').textContent = `Your Star Points: ${avail} / 20`;
      if (!isAlready) $('#golden-redeem-pts').disabled = avail < 20;
    }
  } catch {
    $('#golden-pts-status').textContent = 'Your Star Points: 0 / 20';
  }
}

$('#golden-redeem-pts')?.addEventListener('click', async () => {
  if (!inspectedRecord) return;
  const slotId = inspectedRecord.slotId;
  const btn = $('#golden-redeem-pts');
  const msg = $('#golden-msg');
  btn.disabled = true;
  msg.hidden = true;
  try {
    const res = await fetch(apiUrl(`/api/world-tree/slot/${slotId}/golden`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerTokens: getAllOwnerTokens(), clientId }),
    });
    const data = await res.json();
    if (res.ok && (data.isGolden || data.alreadyGolden)) {
      inspectedRecord.isGolden = true;
      goldenSlotsSet.add(slotId);
      syncGoldenHalos([...goldenSlotsSet]);
      const s = slotTable.getSlot(slotId);
      if (s) envWorld.triggerBurst(s.x, s.y, s.z, 0xffe28a);
      audio.playLights();
      $('#golden-dialog').close();
      showToast(`✨ Slot #${slotId} upgraded with Golden Halo!`);
    } else {
      msg.textContent = 'Need 20 Star Points — share your personal 3D tree to earn more!';
      msg.hidden = false;
    }
  } catch {
    msg.textContent = 'Network error. Please try again.';
    msg.hidden = false;
  }
});

let worldOrderPollTimer = null;

function pollWorldGoldenOrder(orderId, slotId) {
  if (worldOrderPollTimer) clearInterval(worldOrderPollTimer);
  let tries = 0;
  worldOrderPollTimer = setInterval(async () => {
    if (++tries > 100) { clearInterval(worldOrderPollTimer); worldOrderPollTimer = null; return; }
    try {
      const r = await fetch(apiUrl(`/api/checkout/${encodeURIComponent(orderId)}`));
      if (!r.ok) return;
      const s = await r.json();
      if (s.status === 'paid') {
        clearInterval(worldOrderPollTimer);
        worldOrderPollTimer = null;
        goldenSlotsSet.add(slotId);
        syncGoldenHalos([...goldenSlotsSet]);
        if (inspectedRecord && inspectedRecord.slotId === slotId) inspectedRecord.isGolden = true;
        const pos = slotTable.getSlot(slotId);
        if (pos) envWorld.triggerBurst(pos.x, pos.y, pos.z, 0xffe28a);
        audio.playLights();
        if ($('#golden-dialog')?.open) $('#golden-dialog').close();
        showToast(`✨ Payment confirmed! Slot #${slotId} now glows with a Golden Halo!`);
      }
    } catch {}
  }, 3000);
}

$('#golden-pay-btn')?.addEventListener('click', async () => {
  if (!inspectedRecord) return;
  const slotId = inspectedRecord.slotId;
  const msg = $('#golden-msg');
  msg.hidden = true;
  try {
    const res = await fetch(apiUrl('/api/checkout'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productKey: 'world-golden-299',
        targetId: String(slotId),
        ownerToken: getAllOwnerTokens()[0] || '',
        returnUrl: buildCanonicalSlotUrl(slotId),
      }),
    });
    const data = await res.json();
    if (res.ok && data.checkoutUrl) {
      if (!isEmbedded) {
        location.href = data.checkoutUrl;
        return;
      }
      // Stripe Checkout blocks iframe embedding — open in new tab and poll automatically!
      const pop = window.open(data.checkoutUrl, '_blank', 'noopener');
      if (!pop) {
        try { window.top.location.href = data.checkoutUrl; return; } catch {}
        location.href = data.checkoutUrl;
        return;
      }
      msg.textContent =
        '💳 Stripe Checkout opened in a new tab — your Golden Halo will appear automatically once paid!';
      msg.hidden = false;
      pollWorldGoldenOrder(data.orderId, slotId);
      return;
    }
    msg.textContent = data.error === 'checkout_not_configured'
      ? 'Stripe keys are not configured yet — use 20 Star Points above to upgrade free!'
      : 'Could not start checkout.';
    msg.hidden = false;
  } catch {
    msg.textContent = 'Network error.';
    msg.hidden = false;
  }
});

$('#btn-card').addEventListener('click', () => openCardDialog(inspectedRecord));
$('#btn-my').addEventListener('click', openMyDialog);

// Hang modal interactions
$('#ornament-grid').addEventListener('click', e => {
  const btn = e.target.closest('[data-orn-id]');
  if (!btn) return;
  chosenOrnamentId = Number(btn.dataset.ornId);
  renderOrnamentPicker();
  audio.playSoftClick();
});

$('#wish-list').addEventListener('click', e => {
  const btn = e.target.closest('[data-wish-id]');
  if (!btn) return;
  chosenWishId = Number(btn.dataset.wishId);
  renderWishPicker();
  audio.playSoftClick();
});

$('#nickname-input').addEventListener('input', e => {
  $('#nick-count').textContent = `${[...e.target.value].length} / 16`;
});

$('#hang-reroll').addEventListener('click', rerollHangSlot);
$('#hang-form').addEventListener('submit', submitHang);

// Celebrate modal buttons
$('#celebrate-copy').addEventListener('click', () => {
  if (inspectedRecord) copySlotLink(inspectedRecord.slotId);
});
$('#celebrate-card').addEventListener('click', () => {
  $('#celebrate-dialog').close();
  openCardDialog(inspectedRecord);
});

// Card modal interactions
document.querySelectorAll('[data-card-ratio]').forEach(btn => {
  btn.addEventListener('click', () => {
    cardRatio = btn.dataset.cardRatio;
    document.querySelectorAll('[data-card-ratio]').forEach(b =>
      b.setAttribute('aria-pressed', String(b === btn))
    );
    renderHolidayCard();
  });
});
$('#card-greeting-input').addEventListener('input', renderHolidayCard);
$('#card-save-btn').addEventListener('click', () => {
  renderHolidayCard();
  const a = document.createElement('a');
  a.href = $('#card-canvas').toDataURL('image/png');
  a.download = cardContextRecord
    ? `world-christmas-tree-${cardContextRecord.slotId}.png`
    : 'world-christmas-tree-card.png';
  a.click();
});

// My ornaments click-to-fly
$('#my-list').addEventListener('click', e => {
  const btn = e.target.closest('[data-jump-slot]');
  if (!btn) return;
  const slotId = Number(btn.dataset.jumpSlot);
  $('#my-dialog').close();
  inspectSlot(slotId, { fly: true });
});

// Generic close buttons & backdrop click
document.querySelectorAll('[data-close-dialog]').forEach(btn => {
  btn.addEventListener('click', () => {
    const dlg = document.getElementById(btn.dataset.closeDialog);
    if (dlg?.open) dlg.close();
  });
});
document.querySelectorAll('dialog').forEach(dlg => {
  dlg.addEventListener('click', e => {
    if (e.target === dlg) dlg.close();
  });
});

// Resize handler
function handleResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener('resize', handleResize);
handleResize();

// Main 60fps animation loop
let lastFrame = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  const time = now * 0.001;

  updateCamera(dt);
  envWorld.update(time, dt);

  // Refresh visible empty markers ~5x per second
  emptyRefreshAccum += dt;
  if (emptyRefreshAccum > 0.18) {
    emptyRefreshAccum = 0;
    updateEmptyMarkers(time);
  }

  // Pulse focus beacon ring & golden halo rings
  if (beaconGroup.visible) {
    const sc = 1 + 0.16 * Math.sin(time * 4.2);
    beaconRing.scale.setScalar(sc);
    beaconGlow.material.opacity = 0.58 + 0.28 * Math.sin(time * 4.2);
  }
  if (goldenHaloMesh.count > 0) {
    goldenHaloMat.opacity = 0.72 + 0.24 * Math.sin(time * 3.2);
  }

  // Spring pop-in animation for freshly hung ornaments
  if (popAnimations.size > 0) {
    for (const [slotId, anim] of popAnimations.entries()) {
      const elapsed = (now - anim.startMs) / 650;
      const pool = ornamentPools.get(anim.ornId);
      if (!pool) {
        popAnimations.delete(slotId);
        continue;
      }
      if (elapsed >= 1) {
        pool.mesh.setMatrixAt(anim.instIdx, composeSlotMatrix(slotId - 1, 1.0));
        pool.mesh.instanceMatrix.needsUpdate = true;
        popAnimations.delete(slotId);
      } else {
        // Elastic overshoot bounce
        const s = 1 + Math.sin(elapsed * Math.PI * 2.5) * Math.exp(-elapsed * 3.8) * 0.45;
        const scale = Math.max(0.05, elapsed < 0.18 ? (elapsed / 0.18) * 1.25 : s);
        pool.mesh.setMatrixAt(anim.instIdx, composeSlotMatrix(slotId - 1, scale));
        pool.mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  renderer.render(scene, camera);
}

// Initial boot
async function init() {
  applyAllLanguageStrings();
  updateMyBadge();
  $('#loading-text').textContent = i18n.t().loadingSync;

  await Promise.all([fetchSnapshot(true), fetchMeta()]);

  // Hide loading overlay smoothly
  $('#loading').classList.add('is-hidden');

  // Handle return from Stripe Checkout (?order=ord_...&paid=1)
  const params = new URLSearchParams(location.search);
  const paidOrder = params.get('order');
  if (paidOrder) {
    try {
      const r = await fetch(apiUrl(`/api/checkout/${encodeURIComponent(paidOrder)}`));
      const s = await r.json();
      if (s?.status === 'paid' && s.productType === 'world_golden') {
        const sid = Number(s.targetId);
        if (Number.isInteger(sid) && sid >= 1 && sid <= TOTAL_SLOTS) {
          goldenSlotsSet.add(sid);
          syncGoldenHalos([...goldenSlotsSet]);
          showToast(`✨ Payment confirmed! Slot #${sid} now glows with a Golden Halo!`);
        }
        const clean = new URL(location.href);
        clean.searchParams.delete('paid');
        clean.searchParams.delete('order');
        clean.searchParams.delete('canceled');
        history.replaceState(null, '', clean.pathname + clean.search);
      }
    } catch {}
  }

  // Handle deep-link ?slot=1042 (either from direct URL or parent host page handshake)
  const deepSlot = Number(params.get('slot'));
  if (Number.isInteger(deepSlot) && deepSlot >= 1 && deepSlot <= TOTAL_SLOTS) {
    setTimeout(() => inspectSlot(deepSlot, { fly: true }), 260);
  } else if (isEmbedded) {
    try { window.parent.postMessage({ type: 'world-tree:ready' }, '*'); } catch {}
  }

  // Quasi-realtime 8s polling (pauses automatically when tab is hidden)
  setInterval(() => {
    if (document.hidden) return;
    fetchSnapshot(false);
    fetchMeta();
  }, 8000);

  // Rotate live ticker every 5 seconds
  setInterval(() => {
    if (recentEvents.length > 1) {
      tickerIdx = (tickerIdx + 1) % recentEvents.length;
      renderTicker();
    }
  }, 5000);

  requestAnimationFrame(animate);
}

init();
