/**
 * 抖音小游戏 3D 圣诞树工坊主控制器。
 * 整合：Three.js 3D 渲染 + 28 款全程序化饰品 + 三大 3D 场景 + 原生 2D Canvas HUD + 抖音全平台能力。
 */
const T = require('./vendor/three.cjs.js');
const { isDouyin, mainCanvas, createOffscreenCanvas } = require('./tt-adapter.js');
const {
  getSafeLayout,
  getStorage,
  setStorage,
  createDouyinSDK,
  vibrate,
} = require('./douyin-sdk.js');
const {
  trees,
  backdrops,
  items,
  GREETINGS,
  SIDEBAR_BONUS_GREETINGS,
  LIGHT_MODES,
  BRANCH_ANCHORS,
  encodeShareCode,
  decodeShareCode,
} = require('./scene-data.js');
const { createEnvironmentMap } = require('./textures.js');
const { createWorldManager } = require('./worlds.js');
const { buildVolumetricTree } = require('./trees.js');
const { buildProceduralOrnament } = require('./ornaments.js');
const { createTreeCollar, createLightGarland, createInteractionGuides } = require('./decor.js');
const { createStudioAudio } = require('./audio.js');
const { composePhotoCard } = require('./postcard.js');

const STORE_KEY = 'douyin-xmas-tree-3d-v1';
const WORKS_KEY = 'douyin-xmas-tree-works-v1';
const PREFS_KEY = 'douyin-xmas-tree-prefs-v1';

function startGame() {
  const layout = getSafeLayout();
  const W = layout.width;
  const H = layout.height;
  const clamp = T.MathUtils.clamp;

  const prefs = Object.assign({ audioOn: true, sidebarRewardClaimed: false }, getStorage(PREFS_KEY) || {});
  const audio = createStudioAudio(prefs.audioOn);

  // 1. 初始化 WebGLRenderer（针对手机端性能档位自适应 + preserveDrawingBuffer 保证贺卡截图稳定）
  const renderer = new T.WebGLRenderer({
    canvas: mainCanvas,
    antialias: layout.qualityTier !== 'low',
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  const maxDpr = layout.qualityTier === 'high' ? 1.65 : layout.qualityTier === 'medium' ? 1.35 : 1.1;
  renderer.setPixelRatio(Math.min(maxDpr, layout.pixelRatio || 1.5));
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = layout.qualityTier !== 'low';
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.AgXToneMapping ?? T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.autoClear = false;

  // 2. 场景与灯光
  const scene = new T.Scene();
  scene.background = new T.Color(0x131d1b);
  const worldsRoot = new T.Group();
  const treeGroup = new T.Group();
  const ornamentsGroup = new T.Group();
  treeGroup.add(ornamentsGroup);
  const floorGroup = new T.Group();
  scene.add(worldsRoot, treeGroup, floorGroup);

  const camera = new T.PerspectiveCamera(40, W / H, 0.08, 60);
  const ray = new T.Raycaster();
  const worlds = createWorldManager(worldsRoot);

  const hemiLight = new T.HemisphereLight(0xffeed6, 0x3b261b, 0.72);
  scene.add(hemiLight);

  const shadowSize = layout.qualityTier === 'high' ? 1024 : 512;
  const keyLight = new T.DirectionalLight(0xffe3bd, 1.75);
  keyLight.position.set(-2.6, 5.2, 3.8);
  keyLight.castShadow = layout.qualityTier !== 'low';
  Object.assign(keyLight.shadow.camera, { left: -3.2, right: 3.2, top: 4.2, bottom: -3.2, near: 0.2, far: 16 });
  keyLight.shadow.mapSize.set(shadowSize, shadowSize);
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.022;
  keyLight.shadow.radius = 2.4;
  scene.add(keyLight);

  const rimLight = new T.DirectionalLight(0x89bfff, 1.05);
  rimLight.position.set(-3.2, 3.1, -3.8);
  scene.add(rimLight);

  const fillLight = new T.DirectionalLight(0xffa65c, 0.55);
  fillLight.position.set(3.2, 2.4, -2.5);
  scene.add(fillLight);

  treeGroup.add(createTreeCollar());
  const garland = createLightGarland(treeGroup);

  // 3. 构建全部挂点（169 树枝 + 1 树顶 + 18 树下）
  const sites = [];
  BRANCH_ANCHORS.forEach((p) => sites.push({ pos: new T.Vector3(...p), kind: 'branch' }));
  sites.push({ pos: new T.Vector3(0, 3.41, 0), kind: 'top' });
  for (let i = 0; i < 18; i++) {
    sites.push({
      pos: new T.Vector3(1.22 * Math.sin((i * Math.PI) / 9), 0.218, 1.22 * Math.cos((i * Math.PI) / 9)),
      kind: 'floor',
    });
  }
  const guides = createInteractionGuides(scene, sites.length);

  // 4. 游戏状态
  const crowns = {};
  const modelCache = {};
  const drafts = {};
  const histories = {};
  const ornamentAnims = new Map();
  let activeTree = 'pine';
  let draft = null;
  let past = [];
  let future = [];
  let mode = 'turn';
  let material = null;
  let selected = null;
  let autoOrbit = false;
  let lastPlacedSite = null;
  let lightingTarget = null;
  let audioUnlocked = false;
  let isPaused = false;
  let works = (getStorage(WORKS_KEY) || []).slice(0, 3);

  // 竖屏优化的相机参数（树稍微上移留出底部抽屉空间）
  let targetZoom = 1, zoom = 1;
  let targetAzimuth = 0, azimuth = 0;
  let targetElevation = 0.11, elevation = 0.11;

  const treeWidth = () => trees[activeTree].width / trees.pine.width;
  const treeHeight = () => (728 - trees[activeTree].top) / (728 - trees.pine.top);
  const typeOf = (key) => (items[key].category === 'topper' ? 'top' : items[key].category === 'floor' ? 'floor' : 'branch');
  const objectAt = (site) => draft.items.find((it) => it.site === site);

  function getModel(key) {
    if (!modelCache[key]) {
      modelCache[key] = buildProceduralOrnament(key);
    }
    return modelCache[key];
  }

  function ensureTree(key) {
    if (crowns[key]) return;
    const branchSites = sites.filter((s) => s.kind === 'branch');
    const model = buildVolumetricTree(key, branchSites);
    model.visible = false;
    treeGroup.add(model);
    crowns[key] = model;
  }

  function initialDraft() {
    const layoutItems = [];
    let serial = 0;
    const options = ['red', 'gold', 'bow', 'blue', 'bell', 'cane'];
    for (let i = 2; i < sites.length; i += 5) {
      if (sites[i].kind !== 'branch') continue;
      layoutItems.push({ key: options[serial++ % options.length], site: i });
    }
    layoutItems.push({ key: 'star', site: sites.findIndex((s) => s.kind === 'top') });
    layoutItems.push({ key: 'gift-red', site: sites.findIndex((s) => s.kind === 'floor' && s.pos.z > 1) });
    return { items: layoutItems, light: 'warm', backdrop: 'room' };
  }

  function restoreTree(key, saved) {
    if (!Array.isArray(saved?.items) || !LIGHT_MODES.includes(saved.light)) {
      return key === 'pine' ? initialDraft() : { items: [], light: 'warm', backdrop: 'room' };
    }
    const used = new Set();
    return {
      light: saved.light,
      backdrop: backdrops[saved.backdrop] ? saved.backdrop : 'room',
      items: saved.items.filter((i) => {
        if (!i || !items[i.key] || !Number.isInteger(i.site) || sites[i.site]?.kind !== typeOf(i.key) || used.has(i.site)) {
          return false;
        }
        used.add(i.site);
        return true;
      }),
    };
  }

  function loadDrafts() {
    const saved = getStorage(STORE_KEY);
    for (const key of Object.keys(trees)) {
      drafts[key] = restoreTree(key, saved?.drafts?.[key] ?? (key === 'pine' ? saved : null));
      histories[key] = { past: [], future: [] };
    }
    return trees[saved?.activeTree] ? saved.activeTree : 'pine';
  }

  function persist() {
    drafts[activeTree] = draft;
    setStorage(STORE_KEY, { activeTree, drafts });
  }

  function persistPrefs() {
    setStorage(PREFS_KEY, prefs);
  }

  function activeGreetings() {
    return prefs.sidebarRewardClaimed ? [...SIDEBAR_BONUS_GREETINGS, ...GREETINGS] : GREETINGS;
  }

  // 5. 贺卡离线合成状态
  let capturedSceneCanvas = null;
  let cardPreviewCanvas = null;
  let photoStyle = 'card';
  let photoGreetingIndex = 0;

  function renderPhotoPreview() {
    if (!capturedSceneCanvas) return;
    if (!cardPreviewCanvas) cardPreviewCanvas = createOffscreenCanvas(1080, 1440);
    const now = new Date();
    const dateText = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
    const list = activeGreetings();
    const greeting = list[photoGreetingIndex % list.length];
    composePhotoCard(cardPreviewCanvas, capturedSceneCanvas, {
      style: photoStyle,
      greeting,
      title: '雪夜圣诞树 3D',
      dateText,
    });
    hud.setState({
      photoStyle,
      photoGreetingIndex,
      greetings: list,
      photoPreviewCanvas: cardPreviewCanvas,
    });
  }

  function openPhotoModal() {
    stopOrbit();
    guides.setVisible(false);
    renderer.clear();
    renderer.render(scene, camera);

    if (!capturedSceneCanvas) capturedSceneCanvas = createOffscreenCanvas(mainCanvas.width, mainCanvas.height);
    capturedSceneCanvas.width = mainCanvas.width;
    capturedSceneCanvas.height = mainCanvas.height;
    capturedSceneCanvas.getContext('2d').drawImage(mainCanvas, 0, 0);

    refreshSpots();
    renderPhotoPreview();
    hud.setState({ modal: 'photo' });
  }

  // 6. HUD 与抖音 SDK
  let hud = null;
  const sdk = createDouyinSDK({
    getSharePayload() {
      const code = encodeShareCode(activeTree, draft);
      return {
        title: `我亲手装扮了一棵${trees[activeTree].name}，快来 360° 看看 ✨`,
        desc: `在${backdrops[draft.backdrop].name}点亮了 ${draft.items.length} 件圣诞饰品`,
        query: `share=${code}`,
      };
    },
    onShow({ options, fromSidebar }) {
      isPaused = false;
      audio.onForeground();
      if (hud) hud.setState({ sidebarFromEntry: fromSidebar });
      if (fromSidebar && !prefs.sidebarRewardClaimed && hud) {
        hud.setState({ modal: 'sidebar' });
      }
      // 好友分享卡片打开：解码并还原 360° 圣诞树
      if (options && options.query && options.query.share) {
        applySharedCode(options.query.share);
      }
    },
    onHide() {
      isPaused = true;
      stopOrbit();
      audio.onBackground();
    },
    onRecorderState(rec) {
      if (!hud) return;
      hud.setState({ recording: rec.recording, recordSec: 0 });
      if (!rec.recording) {
        if (rec.tooShort) {
          hud.showToast('录屏需满 3 秒，请再试一次');
        } else if (rec.videoPath) {
          sdk.shareRecordedVideo(rec.videoPath);
        }
      }
    },
  });

  function syncHudState(hintText) {
    if (!hud || !draft) return;
    const patch = {
      activeTree,
      backdrop: draft.backdrop,
      light: draft.light,
      mode,
      material,
      selected,
      canUndo: past.length > 0,
      canRedo: future.length > 0,
      autoOrbit,
      audioOn: audio.isEnabled(),
      sidebarRewardClaimed: prefs.sidebarRewardClaimed,
      works,
      greetings: activeGreetings(),
    };
    if (hintText != null) patch.hint = hintText;
    hud.setState(patch);
  }

  function applyWorldMood(backdropKey, immediate = false) {
    const world = worlds.activate(backdropKey);
    scene.background = world.background;
    scene.fog = world.fog;
    scene.environment = createEnvironmentMap(renderer, backdropKey);
    const L = world.lighting;
    lightingTarget = {
      hemiSky: new T.Color(L.hemiSky),
      hemiGround: new T.Color(L.hemiGround),
      hemiIntensity: L.hemiIntensity,
      keyColor: new T.Color(L.keyColor),
      keyIntensity: L.keyIntensity,
      keyPos: new T.Vector3(...L.keyPos),
      rimColor: new T.Color(L.rimColor),
      rimIntensity: L.rimIntensity,
      rimPos: new T.Vector3(...L.rimPos),
      fillColor: new T.Color(L.fillColor),
      fillIntensity: L.fillIntensity,
      fillPos: new T.Vector3(...L.fillPos),
      exposure: L.exposure,
    };
    if (immediate) {
      hemiLight.color.copy(lightingTarget.hemiSky);
      hemiLight.groundColor.copy(lightingTarget.hemiGround);
      hemiLight.intensity = lightingTarget.hemiIntensity;
      keyLight.color.copy(lightingTarget.keyColor);
      keyLight.intensity = lightingTarget.keyIntensity;
      keyLight.position.copy(lightingTarget.keyPos);
      rimLight.color.copy(lightingTarget.rimColor);
      rimLight.intensity = lightingTarget.rimIntensity;
      rimLight.position.copy(lightingTarget.rimPos);
      fillLight.color.copy(lightingTarget.fillColor);
      fillLight.intensity = lightingTarget.fillIntensity;
      fillLight.position.copy(lightingTarget.fillPos);
      renderer.toneMappingExposure = lightingTarget.exposure;
    }
  }

  function localPoint(site) {
    const p = site.pos.clone();
    if (site.kind !== 'floor') p.multiply(new T.Vector3(treeWidth(), treeHeight(), treeWidth()));
    return p;
  }

  function worldPoint(site) {
    const p = localPoint(site);
    return site.kind === 'floor' ? p : treeGroup.localToWorld(p);
  }

  function facesPlayer(site) {
    if (site.kind === 'top') return true;
    const world = worldPoint(site);
    const towardsEye = world.x * Math.sin(azimuth) + world.z * Math.cos(azimuth);
    if (site.kind === 'floor') return towardsEye > -0.24;
    return towardsEye > Math.hypot(world.x, world.z) * 0.08;
  }

  function candidates() {
    const key = material || (selected != null && objectAt(selected)?.key);
    if (mode !== 'edit' || !key) return [];
    return sites
      .map((s, i) => i)
      .filter((i) => sites[i].kind === typeOf(key) && facesPlayer(sites[i]) && (!objectAt(i) || i === selected || typeOf(key) === 'top'));
  }

  function refreshSpots() {
    if (!draft) return;
    const ids = candidates();
    guides.setSpots(ids.map((id) => worldPoint(sites[id])));
    guides.selection.visible = mode === 'edit' && selected != null;
    if (guides.selection.visible) {
      guides.selection.position.copy(worldPoint(sites[selected]));
      guides.selection.quaternion.copy(camera.quaternion);
      guides.selection.position.y += typeOf(objectAt(selected).key) === 'branch' ? -0.12 : 0.13;
    }
  }

  function syncCamera() {
    camera.aspect = W / H;
    // 竖屏特调视角：让圣诞树完整居中在抽屉上方黄金构图区
    const framingDistance = Math.max(7.45, 5.15 / camera.aspect) / zoom;
    const distance = Math.min(4.55, framingDistance);
    camera.fov = T.MathUtils.radToDeg(
      2 * Math.atan((Math.tan(T.MathUtils.degToRad(39 / 2)) * framingDistance) / distance)
    );
    const radius = distance * Math.cos(elevation);
    camera.position.set(
      radius * Math.sin(azimuth),
      1.66 + distance * Math.sin(elevation),
      radius * Math.cos(azimuth)
    );
    // Look slightly lower so the tree visually sits comfortably above the bottom HUD drawer
    camera.lookAt(0, 1.54, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    refreshSpots();
  }

  function renderLights() {
    garland.applyMode(draft.light);
    const crown = crowns[activeTree];
    if (crown?.userData?.needleMats) {
      const emissiveStrength = draft.light === 'off' ? 0.08 : 0.19;
      const emissiveHex = draft.light === 'off' ? 0x122217 : 0x262917;
      for (const mat of crown.userData.needleMats) {
        mat.emissive.setHex(emissiveHex);
        mat.emissiveIntensity = emissiveStrength;
      }
    }
  }

  function rebuild(immediateMood = false) {
    ornamentsGroup.clear();
    floorGroup.clear();
    ornamentAnims.clear();
    applyWorldMood(draft.backdrop, immediateMood);
    const nowSec = performance.now() / 1000;
    for (const { key, site } of draft.items) {
      const base = getModel(key);
      if (!base) continue;
      const model = base.clone();
      model.userData.site = site;
      model.position.copy(localPoint(sites[site]));
      const baseYaw = Math.atan2(model.position.x, model.position.z);
      model.rotation.y = baseYaw;
      (typeOf(key) === 'floor' ? floorGroup : ornamentsGroup).add(model);
      if (site === lastPlacedSite) {
        ornamentAnims.set(model, { start: nowSec, kind: typeOf(key) });
        model.scale.setScalar(0.08);
      }
    }
    lastPlacedSite = null;
    renderLights();
    refreshSpots();
    syncHudState();
  }

  function commit(next, animatedSite = null) {
    past.push(draft);
    if (past.length > 50) past.shift();
    future.length = 0;
    lastPlacedSite = animatedSite;
    draft = next;
    rebuild();
    persist();
  }

  function switchTree(key, render = true) {
    ensureTree(key);
    activeTree = key;
    draft = drafts[key];
    ({ past, future } = histories[key]);
    material = null;
    selected = null;
    mode = 'turn';
    for (const [id, crown] of Object.entries(crowns)) crown.visible = id === key;
    garland.setScale(treeWidth(), treeHeight());
    if (render) rebuild();
  }

  function stopOrbit() {
    if (!autoOrbit) return;
    autoOrbit = false;
    syncHudState();
  }

  function applySharedCode(code) {
    const decoded = decodeShareCode(code);
    if (!decoded) return;
    drafts[decoded.tree] = restoreTree(decoded.tree, decoded.draft);
    switchTree(decoded.tree, true);
    persist();
    if (hud) hud.showToast('已载入好友的 3D 圣诞树，可 360° 观赏或二创！');
    syncHudState('已载入好友圣诞树 · 拖动 360° 欣赏');
  }

  function screenPos(site) {
    const p = worldPoint(site).project(camera);
    return { x: ((p.x + 1) * W) / 2, y: ((1 - p.y) * H) / 2 };
  }

  function nearestSpot(x, y) {
    let best = null;
    let limit = clamp(H * 0.06, 26, 46);
    for (const i of candidates()) {
      const p = screenPos(sites[i]);
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < limit) {
        best = i;
        limit = d;
      }
    }
    return best;
  }

  function hitOrnament(x, y) {
    ray.setFromCamera(new T.Vector2((2 * x) / W - 1, 1 - (2 * y) / H), camera);
    for (const hit of ray.intersectObjects([...ornamentsGroup.children, ...floorGroup.children], true)) {
      let obj = hit.object;
      while (obj && obj.parent !== ornamentsGroup && obj.parent !== floorGroup) obj = obj.parent;
      if (obj && facesPlayer(sites[obj.userData.site])) return obj.userData.site;
    }
    return null;
  }

  function placeAt(site) {
    if (site == null) {
      syncHudState('请轻点树上的金色发光点，或拖动旋转查看背面');
      return;
    }
    if (material) {
      const key = material;
      audio.playPlace(items[key].category);
      vibrate('light');
      commit({ ...draft, items: [...draft.items.filter((it) => it.site !== site), { key, site }] }, site);
      syncHudState(`已挂上「${items[key].name}」，可继续点选光点`);
    } else if (selected != null && site !== selected) {
      const old = selected;
      const movingKey = objectAt(old)?.key;
      selected = site;
      if (movingKey) audio.playPlace(items[movingKey].category);
      vibrate('light');
      commit({ ...draft, items: draft.items.map((it) => (it.site === old ? { ...it, site } : it)) }, site);
      syncHudState('已移动饰品位置');
    }
  }

  // 7. HUD 交互回调
  hud = createHUD(layout, {
    onAction(action, payload) {
      if (!audioUnlocked) {
        audioUnlocked = true;
        audio.startIfEnabled();
      }
      switch (action) {
        case 'toggleAudio':
          prefs.audioOn = audio.toggle();
          persistPrefs();
          syncHudState();
          break;
        case 'undo':
          if (!past.length) return;
          future.push(draft);
          draft = past.pop();
          selected = null;
          audio.playSoftClick();
          rebuild();
          persist();
          break;
        case 'redo':
          if (!future.length) return;
          past.push(draft);
          draft = future.pop();
          selected = null;
          audio.playSoftClick();
          rebuild();
          persist();
          break;
        case 'openHelp':
          stopOrbit();
          audio.playSoftClick();
          hud.setState({ modal: 'help' });
          break;
        case 'openSidebar':
          stopOrbit();
          audio.playSoftClick();
          hud.setState({ modal: 'sidebar' });
          break;
        case 'goSidebar':
          sdk.navigateToSidebar().then((ok) => {
            if (ok && !isDouyin) {
              hud.setState({ sidebarFromEntry: true });
              hud.showToast('已模拟从侧边栏返回，可立即领取福利！');
            }
          });
          break;
        case 'claimSidebarReward':
          prefs.sidebarRewardClaimed = true;
          persistPrefs();
          audio.playLights();
          vibrate('medium');
          hud.setState({ modal: null, sidebarRewardClaimed: true, greetings: activeGreetings() });
          hud.showToast('已解锁侧边栏限定星愿祝福语 ✨');
          break;
        case 'closeModal':
          audio.playSoftClick();
          hud.setState({ modal: null });
          break;
        case 'toggleOrbit':
          autoOrbit = !autoOrbit;
          if (autoOrbit) {
            mode = 'turn';
            material = null;
            selected = null;
            refreshSpots();
          }
          audio.playSoftClick();
          syncHudState(autoOrbit ? '自动 360° 环绕观赏中…' : '拖动旋转 360°，选好饰品轻点发光点');
          break;
        case 'cycleLight': {
          const nextLight = LIGHT_MODES[(LIGHT_MODES.indexOf(draft.light) + 1) % LIGHT_MODES.length];
          if (nextLight !== 'off') audio.playLights();
          else audio.playSoftClick();
          vibrate('light');
          commit({ ...draft, light: nextLight });
          break;
        }
        case 'toggleRecord':
          if (sdk.isRecording()) {
            sdk.stopRecording();
          } else {
            autoOrbit = true;
            mode = 'turn';
            material = null;
            selected = null;
            refreshSpots();
            sdk.startRecording(15);
            hud.showToast('开始录屏 360° 环绕，满 3 秒可停并发抖音');
            syncHudState('正在录制 360° 圣诞树视频…');
          }
          break;
        case 'shareTree':
          audio.playSoftClick();
          sdk.shareTreeCard();
          break;
        case 'openPhoto':
          audio.playSoftClick();
          openPhotoModal();
          break;
        case 'setPhotoStyle':
          photoStyle = payload;
          audio.playSoftClick();
          renderPhotoPreview();
          break;
        case 'nextGreeting':
          photoGreetingIndex = (photoGreetingIndex + 1) % activeGreetings().length;
          audio.playSoftClick();
          renderPhotoPreview();
          break;
        case 'savePhoto':
          if (cardPreviewCanvas) {
            sdk.saveCanvasToAlbum(cardPreviewCanvas).then((res) => {
              hud.showToast(res.message);
            });
          }
          break;
        case 'shareFromPhoto':
          sdk.shareTreeCard();
          break;
        case 'pickOrnament':
          stopOrbit();
          if (material === payload) {
            material = null;
            mode = 'turn';
            refreshSpots();
            syncHudState('已退出放置模式，可自由旋转观赏');
          } else {
            mode = 'edit';
            material = payload;
            selected = null;
            audio.playSoftClick();
            vibrate('light');
            refreshSpots();
            const kind = typeOf(payload);
            const tip = kind === 'top'
              ? '轻点树顶发光点放上树顶饰品'
              : kind === 'floor'
                ? '轻点树下地毯发光点放置礼盒摆件'
                : `轻点枝梢光点挂上「${items[payload].name}」`;
            syncHudState(tip);
          }
          break;
        case 'exitPlace':
          material = null;
          selected = null;
          mode = 'turn';
          audio.playSoftClick();
          refreshSpots();
          syncHudState('已回到观赏模式，点击已有饰品可调整');
          break;
        case 'removeSelected':
          if (selected != null) {
            const old = selected;
            selected = null;
            audio.playSoftClick();
            commit({ ...draft, items: draft.items.filter((it) => it.site !== old) });
            syncHudState('已移除该饰品');
          }
          break;
        case 'switchTree':
          if (payload !== activeTree) {
            audio.playSoftClick();
            switchTree(payload, true);
            persist();
            syncHudState(`已切换至「${trees[payload].name}」`);
          }
          break;
        case 'switchScene':
          if (payload !== draft.backdrop) {
            audio.playSoftClick();
            commit({ ...draft, backdrop: payload });
            syncHudState(`已进入「${backdrops[payload].name}」`);
          }
          break;
        case 'applyStarter':
          mode = 'turn';
          material = null;
          selected = null;
          audio.playLights();
          commit({ ...initialDraft(), backdrop: draft.backdrop });
          syncHudState('已应用推荐搭配');
          break;
        case 'clearTree':
          mode = 'turn';
          material = null;
          selected = null;
          audio.playSoftClick();
          commit({ ...draft, items: [], light: 'off' });
          syncHudState('已清空树冠，挑选饰品重新装扮吧');
          break;
        case 'resetView':
          stopOrbit();
          targetZoom = 1;
          targetAzimuth = 0;
          targetElevation = 0.11;
          audio.playSoftClick();
          break;
        case 'saveWorkSlot':
        case 'saveWorkAuto': {
          const idx = typeof payload === 'number' ? payload : works.length < 3 ? works.length : 0;
          works[idx] = {
            tree: activeTree,
            draft: JSON.parse(JSON.stringify(draft)),
            savedAt: Date.now(),
          };
          setStorage(WORKS_KEY, works);
          audio.playSoftClick();
          hud.showToast(`已保存到作品槽 #${idx + 1}`);
          syncHudState();
          break;
        }
        case 'loadWorkSlot': {
          const saved = works[payload];
          if (!saved) return;
          drafts[saved.tree] = restoreTree(saved.tree, saved.draft);
          switchTree(saved.tree, true);
          persist();
          audio.playLights();
          hud.showToast(`已载入作品槽 #${payload + 1}`);
          break;
        }
        case 'clearWorkSlots':
          works = [];
          setStorage(WORKS_KEY, works);
          audio.playSoftClick();
          hud.showToast('已清空全部作品槽');
          syncHudState();
          break;
        case 'tabChanged':
        case 'categoryChanged':
          audio.playSoftClick();
          break;
      }
    },
  });

  // 8. 触摸事件绑定（tt.onTouch* 优先，桌面浏览器 fallback）
  let gesture = null;
  let hudCaptured = false;

  function onTouchesStart(touches) {
    if (!touches || !touches.length) return;
    if (!audioUnlocked) {
      audioUnlocked = true;
      audio.startIfEnabled();
    }
    const t0 = touches[0];
    if (touches.length === 1 && hud.handleTouchStart(t0.x, t0.y)) {
      hudCaptured = true;
      return;
    }
    hudCaptured = false;
    stopOrbit();
    if (touches.length >= 2) {
      const t1 = touches[1];
      gesture = {
        pinch: true,
        gap: Math.max(1, Math.hypot(t0.x - t1.x, t0.y - t1.y)),
        zoom: targetZoom,
      };
      return;
    }
    const hitSite = !material ? hitOrnament(t0.x, t0.y) : null;
    gesture = {
      pinch: false,
      x: t0.x,
      y: t0.y,
      yaw: targetAzimuth,
      elevation: targetElevation,
      drag: false,
      site: hitSite,
      orbiting: material != null || hitSite == null,
    };
  }

  function onTouchesMove(touches) {
    if (!touches || !touches.length) return;
    const t0 = touches[0];
    if (hudCaptured) {
      hud.handleTouchMove(t0.x, t0.y);
      return;
    }
    if (!gesture) return;
    if (gesture.pinch && touches.length >= 2) {
      const t1 = touches[1];
      const curGap = Math.hypot(t0.x - t1.x, t0.y - t1.y);
      targetZoom = clamp((gesture.zoom * curGap) / gesture.gap, 0.82, 1.85);
      return;
    }
    const dx = t0.x - gesture.x;
    const dy = t0.y - gesture.y;
    if (Math.hypot(dx, dy) < 6 && !gesture.drag) return;
    gesture.drag = true;
    if (gesture.orbiting) {
      targetAzimuth = gesture.yaw - dx * 0.009;
      targetElevation = clamp(gesture.elevation + dy * 0.0032, -0.04, 0.48);
    } else if (!material && gesture.site != null) {
      mode = 'edit';
      selected = gesture.site;
      refreshSpots();
      syncHudState('松手放到发光点即可移动');
    }
  }

  function onTouchesEnd(changed, remainingCount) {
    const pt = changed && changed[0];
    if (hudCaptured) {
      if (pt) hud.handleTouchEnd(pt.x, pt.y);
      if (remainingCount === 0) hudCaptured = false;
      return;
    }
    if (!gesture || !pt) {
      if (remainingCount === 0) gesture = null;
      return;
    }
    if (!gesture.pinch) {
      if (material) {
        if (!gesture.drag) placeAt(nearestSpot(pt.x, pt.y));
      } else if (gesture.drag && !gesture.orbiting && gesture.site != null) {
        placeAt(nearestSpot(pt.x, pt.y));
      } else if (!gesture.drag && gesture.site != null) {
        mode = 'edit';
        selected = gesture.site;
        audio.playSoftClick();
        refreshSpots();
        syncHudState('轻点其他发光点移动，或点击下方移除');
      } else if (!gesture.drag && selected != null) {
        const spot = nearestSpot(pt.x, pt.y);
        if (spot != null) placeAt(spot);
        else {
          selected = null;
          mode = 'turn';
          refreshSpots();
          syncHudState();
        }
      }
    }
    if (remainingCount === 0) gesture = null;
  }

  function normalizeTouchList(list) {
    return Array.from(list || []).map((t) => ({
      x: t.clientX != null ? t.clientX : t.x,
      y: t.clientY != null ? t.clientY : t.y,
    }));
  }

  if (isDouyin && typeof tt.onTouchStart === 'function') {
    tt.onTouchStart((e) => onTouchesStart(normalizeTouchList(e.touches)));
    tt.onTouchMove((e) => onTouchesMove(normalizeTouchList(e.touches)));
    tt.onTouchEnd((e) => onTouchesEnd(normalizeTouchList(e.changedTouches), (e.touches || []).length));
    tt.onTouchCancel((e) => onTouchesEnd(normalizeTouchList(e.changedTouches), 0));
  } else if (mainCanvas && typeof mainCanvas.addEventListener === 'function') {
    let mouseDown = false;
    const ptFromEvent = (e) => {
      const r = mainCanvas.getBoundingClientRect();
      return [{ x: e.clientX - r.left, y: e.clientY - r.top }];
    };
    mainCanvas.addEventListener('pointerdown', (e) => {
      mouseDown = true;
      onTouchesStart(ptFromEvent(e));
    });
    mainCanvas.addEventListener('pointermove', (e) => {
      if (mouseDown) onTouchesMove(ptFromEvent(e));
    });
    mainCanvas.addEventListener('pointerup', (e) => {
      if (!mouseDown) return;
      mouseDown = false;
      onTouchesEnd(ptFromEvent(e), 0);
    });
    mainCanvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      targetZoom = clamp(targetZoom * Math.exp(-clamp(e.deltaY, -120, 120) * 0.002), 0.82, 1.85);
    }, { passive: false });
  }

  // 9. 初始化启动：加载存档、检测侧边栏、处理好友分享启动参数
  const initTreeKey = loadDrafts();
  switchTree(initTreeKey, false);
  rebuild(true);
  syncCamera();

  if (sdk.launchOptions && sdk.launchOptions.query && sdk.launchOptions.query.share) {
    applySharedCode(sdk.launchOptions.query.share);
  }

  sdk.checkSidebar().then((supported) => {
    hud.setState({
      sidebarSupported: supported,
      sidebarFromEntry: sdk.isFromSidebar(),
    });
  });

  // 展示 1.3 秒健康游戏忠告后淡出进入 3D 工坊
  const startTime = performance.now();
  let splashDone = false;
  let lastNow = 0;
  let animClock = 0;
  let lastRecSec = -1;

  hud.setState({ ready: true });

  function animate(now) {
    requestAnimationFrame(animate);
    if (isPaused) {
      lastNow = now;
      return;
    }
    const dt = lastNow ? Math.min(0.05, (now - lastNow) / 1000) : 0.016;
    lastNow = now;

    // 启动合规页淡出
    if (!splashDone) {
      const elapsed = (now - startTime) / 1000;
      if (elapsed > 1.35) {
        const alpha = Math.max(0, 1 - (elapsed - 1.35) / 0.45);
        hud.setState({ splashAlpha: alpha });
        if (alpha <= 0.02) {
          splashDone = true;
          hud.setState({ splashAlpha: 0 });
          if (sdk.isFromSidebar() && !prefs.sidebarRewardClaimed) {
            hud.setState({ modal: 'sidebar' });
          }
        }
      }
    }

    if (sdk.isRecording()) {
      const sec = sdk.getRecordElapsedSec();
      if (sec !== lastRecSec) {
        lastRecSec = sec;
        hud.setState({ recordSec: sec });
      }
    }

    if (autoOrbit) targetAzimuth += dt * 0.30;

    const damp = 1 - Math.exp(-dt * 11.5);
    const prevAz = azimuth, prevEl = elevation, prevZ = zoom;
    azimuth += (targetAzimuth - azimuth) * damp;
    elevation += (targetElevation - elevation) * damp;
    zoom += (targetZoom - zoom) * damp;

    if (
      Math.abs(azimuth - prevAz) > 1e-5 ||
      Math.abs(elevation - prevEl) > 1e-5 ||
      Math.abs(zoom - prevZ) > 1e-5
    ) {
      syncCamera();
    }

    if (lightingTarget) {
      const ld = 1 - Math.exp(-dt * 7.5);
      hemiLight.color.lerp(lightingTarget.hemiSky, ld);
      hemiLight.groundColor.lerp(lightingTarget.hemiGround, ld);
      hemiLight.intensity += (lightingTarget.hemiIntensity - hemiLight.intensity) * ld;
      keyLight.color.lerp(lightingTarget.keyColor, ld);
      keyLight.intensity += (lightingTarget.keyIntensity - keyLight.intensity) * ld;
      keyLight.position.lerp(lightingTarget.keyPos, ld);
      rimLight.color.lerp(lightingTarget.rimColor, ld);
      rimLight.intensity += (lightingTarget.rimIntensity - rimLight.intensity) * ld;
      rimLight.position.lerp(lightingTarget.rimPos, ld);
      fillLight.color.lerp(lightingTarget.fillColor, ld);
      fillLight.intensity += (lightingTarget.fillIntensity - fillLight.intensity) * ld;
      fillLight.position.lerp(lightingTarget.fillPos, ld);
      renderer.toneMappingExposure += (lightingTarget.exposure - renderer.toneMappingExposure) * ld;
    }

    if (ornamentAnims.size > 0) {
      const nowSec = now / 1000;
      for (const [model, anim] of ornamentAnims.entries()) {
        const elapsed = nowSec - anim.start;
        const p = Math.min(1, elapsed / 0.65);
        const overshoot = 1 - Math.exp(-elapsed * 8.5) * Math.cos(elapsed * 16.0);
        model.scale.setScalar(clamp(overshoot, 0.05, 1.12));
        if (anim.kind === 'branch') {
          model.rotation.z = Math.exp(-elapsed * 5.2) * Math.sin(elapsed * 15.0) * 0.22;
        }
        if (p >= 1) {
          model.scale.setScalar(1);
          model.rotation.z = 0;
          ornamentAnims.delete(model);
        }
      }
    }

    animClock += dt;
    worlds.update(animClock);
    garland.update(animClock);
    guides.update(animClock);

    hud.redrawIfNeeded();

    renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    renderer.render(hud.hudScene, hud.hudCamera);
  }

  requestAnimationFrame(animate);
}

module.exports = { startGame };
