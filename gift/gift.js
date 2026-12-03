import * as T from '../studio/vendor/three.js';
import { trees, items } from '../scene.js';
import { buildVolumetricTree } from '../studio/trees.js';
import { hasProceduralOrnament, buildProceduralOrnament } from '../studio/ornaments.js';
import { enhanceOrnament, createLightGarland, createCelebrationAura } from '../studio/decor.js';
import { createStudioAudio } from '../studio/audio.js';
import { getClientId, getAllOwnerTokens, getMyTrees } from '../studio/social.js';
import { createCrystalSnowglobe, createSnowglobeEnvMap } from './snowglobe.js';

const $ = s => document.querySelector(s);
document.documentElement.lang = 'en';
const audio = createStudioAudio();
const clientId = getClientId();
const qs = new URLSearchParams(location.search);
const apiBase = qs.get('api') || '';
const api = p => `${apiBase}${p}`;

// 4-tier A/B price bucket (persisted per browser; all tiers transparently listed on /pricing/)
const PRICE_KEY = 'ct-gift-price-arm-v1';
const PRICE_TIERS = [299, 499, 699, 990];
function getSessionPriceCents() {
  try {
    const saved = Number(localStorage.getItem(PRICE_KEY));
    if (PRICE_TIERS.includes(saved)) return saved;
    const chosen = PRICE_TIERS[Math.floor(Math.random() * PRICE_TIERS.length)];
    localStorage.setItem(PRICE_KEY, String(chosen));
    return chosen;
  } catch {
    return 499;
  }
}
const sessionPriceCents = getSessionPriceCents();
const formatUsd = cents => `$${(cents / 100).toFixed(2)}`;

const RELS = [
  { k: 'bestie', en: 'Best friend' },
  { k: 'partner', en: 'Partner' },
  { k: 'crush', en: 'Crush' },
  { k: 'family', en: 'Family' },
  { k: 'friend', en: 'Friend' },
  { k: 'me', en: 'Me!' },
];

const HINTS = [
  'Wishing you a cozy, magical winter inside this little snowglobe.',
  'Grateful for every memory we shared this year. Merry Christmas!',
  'May 2027 bring you joy, warmth, and everything you dreamed of.',
  'No matter the miles between us, this 3D tree glows for you.',
];

const THEMES = [
  { k: 'snowglobe', en: '🔮 Crystal Snowglobe', enSub: 'Glass dome, brass base & swirling snow' },
  { k: 'aurora', en: '🌌 Aurora Gala', enSub: 'Northern lights sky & rising gold dust' },
  { k: 'fireside', en: '🕯️ Fireside Warmth', enSub: 'Cozy candlelight glow & warm bokeh' },
  { k: 'champagne', en: '🥂 Champagne Sparkle', enSub: 'Festive golden confetti & starlight' },
];

const state = {
  mode: qs.get('g') ? 'recipient' : 'maker',
  giftId: qs.get('g') || '',
  recipient: qs.get('to') || '',
  sender: qs.get('from') || getMyTrees()[0]?.ownerName || '',
  rel: 'bestie',
  greeting: '',
  theme: 'snowglobe',
  treeKey: 'pine',
  backdrop: 'room',
  light: 'warm',
  items: [],
  sourceTreeId: qs.get('tree') || getMyTrees()[0]?.id || '',
  unlocked: false,
  ownerToken: '',
  points: { available: 0, giftUnlockCost: 30 },
  autoOrbit: true,
  recording: false,
};

/* ============================================================================
 * Load Base 3D Tree Layout (from Studio localStorage or ?tree= API)
 * ============================================================================ */
function loadStudioDraftFallback() {
  try {
    const raw = JSON.parse(localStorage.getItem('snow-window-studio-3d-v1'));
    const key = raw?.activeTree && Object.hasOwn(trees, raw.activeTree) ? raw.activeTree : 'pine';
    const d = raw?.drafts?.[key];
    if (d && Array.isArray(d.items) && d.items.length) {
      return { treeKey: key, backdrop: d.backdrop || 'room', light: d.light || 'warm', items: d.items };
    }
  } catch {}
  return {
    treeKey: 'pine',
    backdrop: 'room',
    light: 'warm',
    items: [
      { key: 'star', site: 90 },
      { key: 'red', site: 6 }, { key: 'gold', site: 12 }, { key: 'bow', site: 18 },
      { key: 'blue', site: 25 }, { key: 'bell', site: 33 }, { key: 'cane', site: 42 },
      { key: 'gold', site: 51 }, { key: 'red', site: 62 }, { key: 'heart', site: 71 },
    ],
  };
}

/* ============================================================================
 * Real-time Three.js 3D Crystal Snowglobe Theater
 * ============================================================================ */
const canvas = $('#gift-canvas');
const scene = new T.Scene();
scene.background = new T.Color(0x0b151e);
scene.fog = new T.FogExp2(0x0b151e, 0.048);

const camera = new T.PerspectiveCamera(35, 4 / 5, 0.1, 60);
const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
scene.environment = createSnowglobeEnvMap(renderer);

// 5-point jewelry-studio lighting rig
const hemiLight = new T.HemisphereLight(0xdcecff, 0x3b2218, 0.92);
const keyLight = new T.DirectionalLight(0xffe7c2, 2.15);
keyLight.position.set(-2.9, 5.8, 4.2);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 1.5;
keyLight.shadow.camera.far = 14;
keyLight.shadow.camera.left = -2.6;
keyLight.shadow.camera.right = 2.6;
keyLight.shadow.camera.top = 3.6;
keyLight.shadow.camera.bottom = -1.6;
keyLight.shadow.bias = -0.0008;

const rimLight = new T.DirectionalLight(0x94d0ff, 1.55);
rimLight.position.set(3.8, 4.0, -3.6);
const warmFill = new T.PointLight(0xffb55e, 2.35, 9, 1.45);
warmFill.position.set(1.9, 1.5, 2.5);
const plaqueAccent = new T.PointLight(0xffd796, 1.15, 5.5, 1.6);
plaqueAccent.position.set(-0.6, -0.15, 3.1);
scene.add(hemiLight, keyLight, rimLight, warmFill, plaqueAccent);

const stageRoot = new T.Group();
scene.add(stageRoot);

const treeGroup = new T.Group();
treeGroup.scale.setScalar(0.64);
treeGroup.position.y = -0.10;
stageRoot.add(treeGroup);

const ornamentsGroup = new T.Group();
treeGroup.add(ornamentsGroup);

const garland = createLightGarland(treeGroup);
const celebrationAura = createCelebrationAura(treeGroup);

// Heirloom optical crystal dome, turned mahogany & brass pedestal, sculpted snow diorama & particles
const snowglobe = createCrystalSnowglobe(stageRoot);

// Loader & Tree assets
const loader = new T.GLTFLoader().setMeshoptDecoder(T.MeshoptDecoder);
const models = {};
let sites = [];
let activeCrown = null;

async function loadOrnamentModel(key) {
  if (models[key]) return models[key];
  if (hasProceduralOrnament(key)) {
    models[key] = buildProceduralOrnament(key);
    return models[key];
  }
  const gltf = await loader.loadAsync(new URL(`../studio/models/Item_${key}.glb`, import.meta.url).href);
  enhanceOrnament(gltf.scene, key, items[key]?.category || 'hanging');
  models[key] = gltf.scene;
  return models[key];
}

async function rebuildGiftTree() {
  if (!sites.length) {
    const res = await fetch(new URL('../studio/models/anchors.json', import.meta.url).href);
    const raw = await res.json();
    sites = raw.map(p => ({ pos: new T.Vector3(...p), kind: 'branch' }));
    sites.push({ pos: new T.Vector3(0, 3.41, 0), kind: 'top' });
    for (let i = 0; i < 18; i++) {
      sites.push({ pos: new T.Vector3(1.22 * Math.sin(i * Math.PI / 9), 0.218, 1.22 * Math.cos(i * Math.PI / 9)), kind: 'floor' });
    }
  }

  const tKey = Object.hasOwn(trees, state.treeKey) ? state.treeKey : 'pine';
  if (activeCrown) treeGroup.remove(activeCrown);
  activeCrown = buildVolumetricTree(tKey, sites.filter(s => s.kind === 'branch'));
  treeGroup.add(activeCrown);

  const tw = trees[tKey].width / trees.pine.width;
  const th = (728 - trees[tKey].top) / (728 - trees.pine.top);
  garland.setScale(tw, th);
  garland.applyMode(state.light || 'warm');

  ornamentsGroup.clear();
  const validItems = (state.items || []).filter(it => Object.hasOwn(items, it.key) && sites[it.site]);
  await Promise.all([...new Set(validItems.map(i => i.key))].map(loadOrnamentModel));

  for (const { key, site } of validItems) {
    const m = models[key].clone();
    const s = sites[site];
    const p = s.pos.clone();
    if (s.kind !== 'floor') p.multiply(new T.Vector3(tw, th, tw));
    else p.multiplyScalar(0.82);
    m.position.copy(p);
    m.rotation.y = Math.atan2(p.x, p.z);
    ornamentsGroup.add(m);
  }
}

function applyThemeMood(themeKey) {
  state.theme = themeKey;
  snowglobe.applyTheme(themeKey);

  if (themeKey === 'snowglobe') {
    scene.background.setHex(0x0b151e);
    scene.fog.color.setHex(0x0b151e);
    keyLight.color.setHex(0xffe7c4);
    rimLight.color.setHex(0x94d0ff);
    warmFill.color.setHex(0xffb55e);
    celebrationAura.setActive(state.unlocked);
  } else if (themeKey === 'aurora') {
    scene.background.setHex(0x071324);
    scene.fog.color.setHex(0x071324);
    keyLight.color.setHex(0xcdf7ee);
    rimLight.color.setHex(0x6af5c8);
    warmFill.color.setHex(0x7be8d0);
    celebrationAura.setActive(true);
  } else if (themeKey === 'fireside') {
    scene.background.setHex(0x1e0e14);
    scene.fog.color.setHex(0x1e0e14);
    keyLight.color.setHex(0xffcb85);
    rimLight.color.setHex(0xff8e52);
    warmFill.color.setHex(0xffa44c);
    celebrationAura.setActive(state.unlocked);
  } else {
    // champagne
    scene.background.setHex(0x1a111d);
    scene.fog.color.setHex(0x1a111d);
    keyLight.color.setHex(0xfff1ce);
    rimLight.color.setHex(0xffd078);
    warmFill.color.setHex(0xffd27a);
    celebrationAura.setActive(true);
  }
}

// Camera orbit controls (calibrated so full crystal dome + engraved pedestal sit cleanly above plaque)
let az = 0.14, targetAz = 0.14;
let el = 0.14, targetEl = 0.14;
let dist = 7.65, targetDist = 7.65;
let dragging = false, dragX = 0, dragY = 0;

canvas.addEventListener('pointerdown', e => {
  dragging = true;
  dragX = e.clientX;
  dragY = e.clientY;
  state.autoOrbit = false;
  $('#btn-stage-orbit').setAttribute('aria-pressed', 'false');
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (!dragging) return;
  targetAz -= (e.clientX - dragX) * 0.008;
  targetEl = T.MathUtils.clamp(targetEl + (e.clientY - dragY) * 0.004, -0.04, 0.52);
  dragX = e.clientX;
  dragY = e.clientY;
});
canvas.addEventListener('pointerup', () => { dragging = false; });
canvas.addEventListener('pointercancel', () => { dragging = false; });
canvas.addEventListener('dblclick', () => { snowglobe.shake(1.25); });
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  targetDist = T.MathUtils.clamp(targetDist * (e.deltaY > 0 ? 1.07 : 0.93), 4.6, 9.8);
}, { passive: false });

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 2 || rect.height < 2) return;
  renderer.setSize(rect.width, rect.height, false);
  camera.aspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resizeCanvas).observe(canvas);

/* ============================================================================
 * 1080p 3D Cinematic Orbit Video Recorder (4s Preview vs 8s Watermark-Free HD!)
 * ============================================================================ */
async function record3DVideo() {
  if (state.recording) return;
  const status = $('#export-status');
  const btn = $('#btn-record-video');

  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
    status.textContent = 'Video recording is not supported in this browser. Try saving the 3D Keepsake PNG instead.';
    status.hidden = false;
    return;
  }

  state.recording = true;
  btn.disabled = true;
  const durationMs = state.unlocked ? 8000 : 4000;
  const W = state.unlocked ? 1080 : 720;
  const H = state.unlocked ? 1350 : 900;

  const comp = document.createElement('canvas');
  comp.width = W;
  comp.height = H;
  const cctx = comp.getContext('2d');

  const stream = comp.captureStream(30);
  const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']
    .find(m => MediaRecorder.isTypeSupported(m)) || '';

  const chunks = [];
  const recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: state.unlocked ? 6500000 : 2200000 } : undefined);
  recorder.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };

  const startAz = az;
  const prevOrbit = state.autoOrbit;
  state.autoOrbit = false;
  const startTime = performance.now();

  status.hidden = false;
  status.textContent = `🎬 Rendering ${state.unlocked ? '8s 1080p HD' : '4s preview'} 3D orbit video…`;
  snowglobe.shake(0.95);

  recorder.start();

  const drawFrame = now => {
    const elapsed = now - startTime;
    const p = Math.min(1, elapsed / durationMs);
    // Smooth full 360° orbit during recording!
    targetAz = startAz + p * Math.PI * 2;
    az = targetAz;
    renderer.render(scene, camera);

    // Composite crisp 3D frame + festive vignette + engraved dedication card
    cctx.fillStyle = '#12191d';
    cctx.fillRect(0, 0, W, H);
    const srcAspect = canvas.width / Math.max(1, canvas.height);
    const dstAspect = W / H;
    let sx = 0, sy = 0, cw = canvas.width, ch = canvas.height;
    if (srcAspect > dstAspect) { cw = canvas.height * dstAspect; sx = (canvas.width - cw) * 0.5; }
    else { ch = canvas.width / dstAspect; sy = (canvas.height - ch) * 0.5; }
    cctx.drawImage(canvas, sx, sy, cw, ch, 0, 0, W, H);

    // Gold inner hairline border
    cctx.strokeStyle = 'rgba(235, 198, 128, 0.72)';
    cctx.lineWidth = Math.max(2, W * 0.003);
    cctx.strokeRect(W * 0.035, H * 0.028, W * 0.93, H * 0.944);

    // Engraved dedication plaque at bottom
    const barY = H * 0.79;
    const barH = H * 0.16;
    const grad = cctx.createLinearGradient(0, barY - 30, 0, H);
    grad.addColorStop(0, 'rgba(16, 9, 13, 0)');
    grad.addColorStop(0.35, 'rgba(18, 9, 14, 0.78)');
    grad.addColorStop(1, 'rgba(14, 7, 11, 0.92)');
    cctx.fillStyle = grad;
    cctx.fillRect(0, barY - 30, W, H - barY + 30);

    cctx.textAlign = 'center';
    cctx.fillStyle = '#f2cc80';
    cctx.font = `700 ${Math.round(W * 0.03)}px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;
    const toLabel = state.recipient ? `✦ FOR ${state.recipient.toUpperCase()} ✦` : '✦ MERRY CHRISTMAS ✦';
    cctx.fillText(toLabel, W / 2, barY + barH * 0.25, W * 0.85);

    cctx.fillStyle = '#fff8ea';
    cctx.font = `600 ${Math.round(W * 0.04)}px Georgia, "Times New Roman", serif`;
    cctx.fillText(state.greeting || 'Merry Christmas!', W / 2, barY + barH * 0.58, W * 0.84);

    if (state.sender) {
      cctx.fillStyle = 'rgba(255, 240, 212, 0.78)';
      cctx.font = `500 ${Math.round(W * 0.024)}px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;
      cctx.fillText(`— ${state.sender}`, W / 2, barY + barH * 0.85, W * 0.8);
    }

    if (!state.unlocked) {
      cctx.fillStyle = 'rgba(255, 236, 196, 0.48)';
      cctx.font = `700 ${Math.round(W * 0.026)}px system-ui, sans-serif`;
      cctx.fillText('PREVIEW · DECOMYTREE.CHRISTMAS', W / 2, H * 0.08);
    }

    if (p < 1) {
      requestAnimationFrame(drawFrame);
    } else {
      recorder.stop();
    }
  };

  recorder.onstop = () => {
    const blob = new Blob(chunks, { type: mime || 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `3d-snowglobe-gift-${state.unlocked ? 'hd' : 'preview'}.${mime.includes('mp4') ? 'mp4' : 'webm'}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);

    state.recording = false;
    state.autoOrbit = prevOrbit;
    btn.disabled = false;
    status.textContent = state.unlocked
      ? '✅ 1080p watermark-free 3D video downloaded!'
      : '✅ 4s preview saved! Unlock the full keepsake for 8s 1080p HD with no watermark.';
  };

  requestAnimationFrame(drawFrame);
}

function saveKeepsakePng() {
  renderer.render(scene, camera);
  const W = state.unlocked ? 1440 : 900;
  const H = state.unlocked ? 1800 : 1125;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0b151e';
  ctx.fillRect(0, 0, W, H);
  const srcAspect = canvas.width / Math.max(1, canvas.height);
  const dstAspect = W / H;
  let sx = 0, sy = 0, cw = canvas.width, ch = canvas.height;
  if (srcAspect > dstAspect) { cw = canvas.height * dstAspect; sx = (canvas.width - cw) * 0.5; }
  else { ch = canvas.width / dstAspect; sy = (canvas.height - ch) * 0.5; }
  ctx.drawImage(canvas, sx, sy, cw, ch, 0, 0, W, H);

  ctx.strokeStyle = 'rgba(235, 198, 128, 0.8)';
  ctx.lineWidth = 4;
  ctx.strokeRect(W * 0.035, H * 0.028, W * 0.93, H * 0.944);

  const barY = H * 0.79;
  const grad = ctx.createLinearGradient(0, barY - 40, 0, H);
  grad.addColorStop(0, 'rgba(16, 9, 13, 0)');
  grad.addColorStop(0.35, 'rgba(18, 9, 14, 0.78)');
  grad.addColorStop(1, 'rgba(14, 7, 11, 0.92)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, barY - 40, W, H - barY + 40);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2cc80';
  ctx.font = `700 ${Math.round(W * 0.03)}px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;
  ctx.fillText(state.recipient ? `✦ FOR ${state.recipient.toUpperCase()} ✦` : '✦ MERRY CHRISTMAS ✦', W / 2, H * 0.84, W * 0.85);
  ctx.fillStyle = '#fff8ea';
  ctx.font = `600 ${Math.round(W * 0.038)}px Georgia, "Times New Roman", serif`;
  ctx.fillText(state.greeting || 'Merry Christmas!', W / 2, H * 0.895, W * 0.85);
  if (state.sender) {
    ctx.fillStyle = 'rgba(255, 240, 212, 0.82)';
    ctx.font = `500 ${Math.round(W * 0.024)}px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;
    ctx.fillText(`— ${state.sender}`, W / 2, H * 0.938, W * 0.8);
  }
  if (!state.unlocked) {
    ctx.fillStyle = 'rgba(255, 236, 196, 0.5)';
    ctx.font = `700 ${Math.round(W * 0.025)}px system-ui, sans-serif`;
    ctx.fillText('PREVIEW · DECOMYTREE.CHRISTMAS', W / 2, H * 0.075);
  }

  const a = document.createElement('a');
  a.href = c.toDataURL('image/png');
  a.download = `3d-snowglobe-${state.unlocked ? '4k' : 'preview'}.png`;
  a.click();
}

/* ============================================================================
 * UI Binding & Copy
 * ============================================================================ */
function updatePlaque() {
  $('#plaque-to').textContent = state.recipient
    ? `✦ FOR ${state.recipient} ✦`
    : '✦ FOR SOMEONE SPECIAL ✦';
  $('#plaque-msg').textContent = state.greeting || 'Merry Christmas & Happy Holidays';
  $('#plaque-from').textContent = state.sender ? `— ${state.sender}` : '';
  $('#stage-watermark').hidden = state.unlocked;
  $('#btn-copy-gift-link').hidden = !state.giftId;
  snowglobe.setEngraving(state.recipient, state.sender);
}

function renderChips() {
  $('#rel-chips').innerHTML = RELS.map(r =>
    `<button type="button" class="chip" data-rel="${r.k}" aria-pressed="${r.k === state.rel}">${r.en}</button>`
  ).join('');
  $('#hint-chips').innerHTML = HINTS.map(h =>
    `<button type="button" class="chip" data-hint="${h}">${h.slice(0, 18)}…</button>`
  ).join('');
  $('#theme-grid').innerHTML = THEMES.map(th =>
    `<button type="button" class="theme-btn" data-theme="${th.k}" aria-pressed="${th.k === state.theme}">
      <strong>${th.en}</strong>
      <small>${th.enSub}</small>
    </button>`
  ).join('');
}

function applyLanguage() {
  $('#brand-name').textContent = 'Deco My Tree · 3D Gift';
  $('#nav-studio').textContent = '3D Studio';
  $('#nav-world').textContent = 'World Tree';
  $('#nav-pricing').textContent = 'Pricing';
  $('#maker-eyebrow').textContent = '✨ Exclusive 3D Keepsake · Free Live Preview';
  $('#maker-title').textContent = 'Seal Your 3D Christmas Tree Inside a Crystal Snowglobe';
  $('#maker-desc').textContent =
    'Uses your real 3D decorated tree, engraves their name on the brass plaque, and generates an interactive 3D gift page + 1080p orbit video.';
  $('#lbl-recipient').textContent = 'Recipient name (engraved)';
  $('#lbl-sender').textContent = 'From';
  $('#lbl-rel').textContent = 'They are my…';
  $('#lbl-greeting').textContent = 'Personal greeting';
  $('#lbl-theme').textContent = 'Choose 3D cinematic atmosphere';
  $('#btn-create-gift').textContent = '🔮 Create Free 3D Gift Preview';
  $('#btn-record-video').textContent = state.unlocked
    ? '🎬 Export 1080p HD 3D Video'
    : '🎬 Record 4s Preview Video';
  $('#btn-save-keepsake').textContent = state.unlocked
    ? '🖼 Save 4K Keepsake PNG'
    : '🖼 Save Preview PNG';
  $('#btn-copy-gift-link').textContent = '🔗 Copy Gift Link';

  $('#unlock-title').textContent = 'Unlock Full 3D Keepsake Edition';
  $('#unlock-perks').innerHTML =
    '<li><b>8-second 1080p 3D Orbit Video</b> with zero watermark (ready for Reels &amp; TikTok)</li><li><b>4K Watermark-Free Keepsake PNG</b></li><li><b>Dedicated Interactive 3D Gift Page</b> with wax-seal unveil for your recipient</li>';

  $('#pts-track-title').textContent = '⭐ Option 1: Unlock Free with 30 Star Points';
  $('#pts-track-desc').textContent =
    'Earn +1 Star Point for every friend who visits your 3D tree, every tree grown across 5 waves, and every gift preview open.';
  $('#btn-redeem-points').textContent = '⭐ Redeem 30 Points (Free)';
  $('#btn-earn-points').textContent = 'Share my tree to earn points →';

  $('#pay-track-title').textContent = '💳 Option 2: One-Time Guest Pass (No Subscription)';
  $('#pay-track-desc').textContent =
    'One-time checkout unlocks all HD exports & gift theater forever. No account required.';
  $('#price-live').textContent = formatUsd(sessionPriceCents);
  $('#btn-checkout').textContent = `Unlock ${formatUsd(sessionPriceCents)}`;
  $('#link-pricing-detail').textContent = 'View pricing & refund policy';

  $('#unlocked-title').textContent = state.mode === 'recipient'
    ? `🎁 A 3D Holiday Gift for ${state.recipient}`
    : 'Full 3D Keepsake Unlocked!';
  $('#viral-cta-title').textContent = '🎄 Want Your Own 3D Christmas Tree?';
  $('#viral-cta-desc').textContent = 'Free in browser — friends hang 3D ornaments with Dec 25 notes, and every visit earns Star Points!';
  $('#viral-make-tree').textContent = 'Make My 3D Tree';
  $('#viral-make-gift').textContent = 'Create a 3D Gift';

  renderChips();
  updatePlaque();
  paintPointsUI();
}

function paintPointsUI() {
  const avail = state.points?.available || 0;
  const cost = state.points?.giftUnlockCost || 30;
  $('#pts-counter').textContent = `${avail} / ${cost} pts`;
  $('#pts-bar-fill').style.width = `${Math.min(100, Math.round((avail / cost) * 100))}%`;
  $('#btn-redeem-points').disabled = avail < cost || !state.giftId;
}

async function fetchPoints() {
  const tokens = getAllOwnerTokens();
  if (state.ownerToken && !tokens.includes(state.ownerToken)) tokens.push(state.ownerToken);
  if (!tokens.length) return;
  try {
    const res = await fetch(api('/api/points'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerTokens: tokens }),
    });
    if (res.ok) {
      state.points = await res.json();
      paintPointsUI();
    }
  } catch {}
}

function showUnlockedView() {
  state.unlocked = true;
  applyThemeMood(state.theme);
  $('#maker-panel').hidden = true;
  $('#unlock-panel').hidden = true;
  $('#unlocked-panel').hidden = false;
  const shareUrl = `${location.origin}${location.pathname}?g=${state.giftId}`;
  $('#gift-share-url').value = shareUrl;
  applyLanguage();
}

function showUnlockView() {
  $('#maker-panel').hidden = true;
  $('#unlock-panel').hidden = false;
  $('#unlocked-panel').hidden = true;
  applyLanguage();
  fetchPoints();
}

/* ============================================================================
 * Event Wiring
 * ============================================================================ */
$('#btn-stage-shake')?.addEventListener('click', () => {
  snowglobe.shake(1.3);
  audio.playLights();
});
$('#btn-stage-orbit').onclick = e => {
  state.autoOrbit = !state.autoOrbit;
  e.currentTarget.setAttribute('aria-pressed', String(state.autoOrbit));
};
$('#btn-stage-audio').onclick = async e => {
  const on = await audio.toggle();
  e.currentTarget.setAttribute('aria-pressed', String(on));
};
$('#btn-record-video').onclick = record3DVideo;
$('#btn-save-keepsake').onclick = saveKeepsakePng;

const copyGiftShareUrl = async () => {
  const url = `${location.origin}${location.pathname}?g=${state.giftId}`;
  try {
    await navigator.clipboard.writeText(url);
    $('#export-status').textContent = '✅ 3D Gift link copied! Send it to your recipient.';
    $('#export-status').hidden = false;
  } catch {}
};
$('#btn-copy-gift-link').onclick = copyGiftShareUrl;
$('#btn-copy-share-inline').onclick = copyGiftShareUrl;

$('#inp-recipient').addEventListener('input', e => { state.recipient = e.target.value.trim(); updatePlaque(); });
$('#inp-sender').addEventListener('input', e => { state.sender = e.target.value.trim(); updatePlaque(); });
$('#inp-greeting').addEventListener('input', e => { state.greeting = e.target.value.trim(); updatePlaque(); });

$('#rel-chips').addEventListener('click', e => {
  const b = e.target.closest('[data-rel]');
  if (!b) return;
  state.rel = b.dataset.rel;
  $('#rel-chips').querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
});
$('#hint-chips').addEventListener('click', e => {
  const b = e.target.closest('[data-hint]');
  if (!b) return;
  state.greeting = b.dataset.hint;
  $('#inp-greeting').value = state.greeting;
  updatePlaque();
});
$('#theme-grid').addEventListener('click', e => {
  const b = e.target.closest('[data-theme]');
  if (!b) return;
  applyThemeMood(b.dataset.theme);
  $('#theme-grid').querySelectorAll('.theme-btn').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
});

$('#btn-edit-again').onclick = () => {
  $('#unlock-panel').hidden = true;
  $('#maker-panel').hidden = false;
};

$('#gift-form').onsubmit = async e => {
  e.preventDefault();
  const btn = $('#btn-create-gift');
  btn.disabled = true;
  try {
    const res = await fetch(api('/api/gifts'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        recipientName: state.recipient || 'Friend',
        senderName: state.sender || 'Me',
        relationship: state.rel,
        greeting: state.greeting || 'Merry Christmas!',
        theme: state.theme,
        treeKey: state.treeKey,
        backdrop: state.backdrop,
        light: state.light,
        items: state.items,
        sourceTreeId: state.sourceTreeId,
        priceCents: sessionPriceCents,
        ownerToken: getAllOwnerTokens()[0] || '',
        clientId,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.gift) throw new Error(data.error || 'create_failed');
    state.giftId = data.gift.id;
    state.ownerToken = data.ownerToken || '';
    try {
      const u = new URL(location.href);
      u.searchParams.set('g', state.giftId);
      window.history.replaceState(null, '', u.pathname + u.search);
    } catch {}
    showUnlockView();
  } catch {
    // Graceful offline preview fallback (still allows testing preview & 4s recording!)
    $('#export-status').textContent = 'Running in offline preview mode — you can still preview & record locally.';
    $('#export-status').hidden = false;
  } finally {
    btn.disabled = false;
  }
};

$('#btn-redeem-points').onclick = async () => {
  const btn = $('#btn-redeem-points');
  btn.disabled = true;
  try {
    const tokens = getAllOwnerTokens();
    if (state.ownerToken && !tokens.includes(state.ownerToken)) tokens.push(state.ownerToken);
    const res = await fetch(api(`/api/gifts/${encodeURIComponent(state.giftId)}/unlock-points`), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerTokens: tokens }),
    });
    const data = await res.json();
    if (res.ok && data.unlocked) {
      audio.playLights();
      showUnlockedView();
    } else {
      btn.disabled = false;
      $('#checkout-msg').textContent = 'Not enough Star Points yet — share your 3D tree to earn 30 points!';
      $('#checkout-msg').hidden = false;
    }
  } catch {
    btn.disabled = false;
  }
};

let orderPollTimer = null;

function startOrderPolling(orderId, onPaid) {
  if (orderPollTimer) clearInterval(orderPollTimer);
  let tries = 0;
  orderPollTimer = setInterval(async () => {
    if (++tries > 100) {
      clearInterval(orderPollTimer);
      orderPollTimer = null;
      return;
    }
    try {
      const r = await fetch(api(`/api/checkout/${encodeURIComponent(orderId)}`));
      if (!r.ok) return;
      const s = await r.json();
      if (s.status === 'paid') {
        clearInterval(orderPollTimer);
        orderPollTimer = null;
        onPaid();
      }
    } catch {}
  }, 3000);
}

function launchStripeCheckout(checkoutUrl, orderId, onPaid, msgEl) {
  const isIframe = (() => { try { return window.self !== window.top; } catch { return true; } })();
  if (!isIframe) {
    location.href = checkoutUrl;
    return;
  }
  // Stripe Checkout forbids rendering inside an iframe (X-Frame-Options: DENY) — open in new tab & live-poll!
  const popup = window.open(checkoutUrl, '_blank', 'noopener');
  if (!popup) {
    try { window.top.location.href = checkoutUrl; return; } catch {}
    location.href = checkoutUrl;
    return;
  }
  msgEl.hidden = false;
  msgEl.textContent = '💳 Stripe Checkout opened in a new tab — this page will unlock automatically once paid!';
  startOrderPolling(orderId, onPaid);
}

$('#btn-checkout').onclick = async () => {
  const btn = $('#btn-checkout');
  const msg = $('#checkout-msg');
  btn.disabled = true;
  msg.hidden = true;
  try {
    const email = $('#inp-checkout-email').value.trim();
    const res = await fetch(api('/api/checkout'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        productKey: `gift-${sessionPriceCents}`,
        targetId: state.giftId,
        email,
        ownerToken: state.ownerToken || getAllOwnerTokens()[0] || '',
        returnUrl: `${location.origin}${location.pathname}?g=${state.giftId}`,
      }),
    });
    const data = await res.json();
    if (res.ok && data.checkoutUrl) {
      launchStripeCheckout(data.checkoutUrl, data.orderId, () => {
        audio.playLights();
        showUnlockedView();
      }, msg);
      return;
    }
    msg.hidden = false;
    msg.textContent = data.error === 'checkout_not_configured'
      ? 'Stripe keys are not configured yet on Cloudflare Worker. You can unlock free right now with 30 Star Points above!'
      : 'Could not start checkout. Please try again.';
  } catch {
    msg.hidden = false;
    msg.textContent = 'Network error. Please try again.';
  } finally {
    btn.disabled = false;
  }
};

/* ============================================================================
 * Boot & Main 60fps Animation Loop
 * ============================================================================ */
let clock = 0;
let lastFrame = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  clock += dt;

  if (state.autoOrbit && !state.recording) {
    targetAz += dt * 0.34;
  }
  const damp = 1 - Math.exp(-dt * 8);
  az += (targetAz - az) * damp;
  el += (targetEl - el) * damp;
  dist += (targetDist - dist) * damp;

  const r = dist * Math.cos(el);
  camera.position.set(r * Math.sin(az), 0.78 + dist * Math.sin(el), r * Math.cos(az));
  camera.lookAt(0, 0.76, 0);

  snowglobe.update(dt, clock, state.theme);
  garland.update(clock);
  celebrationAura.update(clock);
  renderer.render(scene, camera);
}

async function boot() {
  const base = loadStudioDraftFallback();
  Object.assign(state, base);
  $('#inp-recipient').value = state.recipient;
  $('#inp-sender').value = state.sender;
  state.greeting = HINTS[0];
  $('#inp-greeting').value = state.greeting;

  // Check returning from Stripe Checkout (?paid=1&order=ord_...)
  const orderId = qs.get('order');
  if (orderId) {
    for (let i = 0; i < 4; i++) {
      try {
        const r = await fetch(api(`/api/checkout/${encodeURIComponent(orderId)}`));
        const s = await r.json();
        if (s?.status === 'paid') {
          state.unlocked = true;
          try {
            const clean = new URL(location.href);
            clean.searchParams.delete('paid');
            clean.searchParams.delete('order');
            clean.searchParams.delete('canceled');
            window.history.replaceState(null, '', clean.pathname + clean.search);
          } catch {}
          break;
        }
      } catch {}
      await new Promise(r => setTimeout(r, 900));
    }
  }

  // If viewing an existing Gift Reel (?g=<id>)
  if (state.giftId) {
    try {
      const res = await fetch(api(`/api/gifts/${encodeURIComponent(state.giftId)}?cid=${encodeURIComponent(clientId)}`));
      if (res.ok) {
        const data = await res.json();
        const g = data.gift;
        state.recipient = g.recipientName;
        state.sender = g.senderName;
        state.greeting = g.greeting;
        state.theme = g.theme || 'snowglobe';
        state.treeKey = g.treeKey || 'pine';
        state.backdrop = g.backdrop || 'room';
        state.light = g.light || 'warm';
        state.items = g.items || [];
        state.unlocked = Boolean(g.unlocked);

        if (!data.isOwner && !qs.get('paid')) {
          // Recipient sees the dramatic wax-seal envelope cover first!
          $('#gift-layout').hidden = true;
          $('#envelope-cover').hidden = false;
          $('#env-eyebrow').textContent = `A 3D Holiday Gift For ${g.recipientName}`;
          $('#env-title').textContent = `${g.senderName} sealed a 3D Snowglobe for you`;
          $('#env-sub').textContent = 'Tap to unseal and orbit your personalized 3D Christmas tree.';
          $('#btn-unseal').textContent = '✨ Unseal My 3D Gift';
          $('#btn-unseal').onclick = async () => {
            $('#envelope-cover').hidden = true;
            $('#gift-layout').hidden = false;
            resizeCanvas();
            await audio.toggle();
            $('#btn-stage-audio').setAttribute('aria-pressed', String(audio.isEnabled()));
          };
        }

        if (state.unlocked || !data.isOwner) showUnlockedView();
        else showUnlockView();
      }
    } catch {}
  } else if (state.sourceTreeId) {
    // Load base tree decoration from the user's live social tree!
    try {
      const res = await fetch(api(`/api/trees/${encodeURIComponent(state.sourceTreeId)}?cid=${encodeURIComponent(clientId)}`));
      if (res.ok) {
        const data = await res.json();
        if (data.tree) {
          state.treeKey = data.tree.treeKey;
          state.backdrop = data.tree.backdrop;
          state.light = data.tree.light;
          state.items = [
            ...(data.tree.items || []),
            ...(data.notes || []).map(n => ({ key: n.ornamentKey, site: n.site })),
          ];
        }
      }
    } catch {}
  }

  applyLanguage();
  applyThemeMood(state.theme);
  await rebuildGiftTree();
  resizeCanvas();
  requestAnimationFrame(animate);
}

boot();
