/**
 * 原生 2D Canvas 移动端竖屏 HUD（零 HTML/CSS，直接叠在 Three.js 场景上层）。
 * - 脏标记重绘机制：仅在交互/状态变更时重绘并上传纹理，日常 3D 观赏 0 CPU 开销
 * - 自动避让抖音顶部状态栏、右上角胶囊与底部安全区
 * - 内置合规启动页（健康游戏忠告 + 8+ 适龄提示）、侧边栏复访弹窗、拍照贺卡弹窗、玩法说明弹窗
 */
const T = require('./vendor/three.cjs.js');
const { createOffscreenCanvas, createImage } = require('./tt-adapter.js');
const {
  trees,
  backdrops,
  categories,
  items,
  itemKeys,
  LIGHT_LABELS,
} = require('./scene-data.js');

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function createHUD(layout, callbacks) {
  const W = layout.width;
  const H = layout.height;
  const dpr = Math.min(2, layout.pixelRatio || 2);

  const canvas = createOffscreenCanvas(Math.round(W * dpr), Math.round(H * dpr));
  const ctx = canvas.getContext('2d');

  // 正交相机叠加层
  const hudScene = new T.Scene();
  const hudCamera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const hudTexture = new T.CanvasTexture(canvas);
  hudTexture.colorSpace = T.SRGBColorSpace;
  hudTexture.minFilter = T.LinearFilter;
  hudTexture.magFilter = T.LinearFilter;
  const hudMesh = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.MeshBasicMaterial({ map: hudTexture, transparent: true, depthTest: false, depthWrite: false })
  );
  hudScene.add(hudMesh);

  // 预加载 PNG 缩略图（加载完自动触发重绘）
  const iconCache = {};
  let dirty = true;
  function loadIcon(name) {
    if (iconCache[name]) return iconCache[name];
    const entry = { img: null, loaded: false };
    iconCache[name] = entry;
    const img = createImage();
    img.onload = () => {
      entry.img = img;
      entry.loaded = true;
      dirty = true;
    };
    img.src = 'assets/icons/' + name + '.png';
    return entry;
  }

  for (const key of itemKeys) loadIcon(key);
  for (const key of Object.keys(trees)) loadIcon(key);
  for (const b of Object.values(backdrops)) loadIcon(b.icon);

  // 底部抽屉与滚动状态
  let activeTab = 'ornaments'; // 'ornaments' | 'trees' | 'scenes' | 'works'
  let activeCategory = 'all';
  let scrollX = 0;
  let maxScrollX = 0;
  let draggingShelf = false;
  let shelfDragStartX = 0;
  let shelfScrollStart = 0;
  let shelfMoved = false;

  // 当前可点击热区列表（每帧重绘时重建，保证命中 100% 精准）
  let hitZones = [];
  let shelfRect = { x: 0, y: 0, w: 0, h: 0 };
  let drawerRect = { x: 0, y: 0, w: 0, h: 0 };

  let state = {
    ready: false,
    splashAlpha: 1,
    activeTree: 'pine',
    backdrop: 'room',
    light: 'warm',
    mode: 'turn',
    material: null,
    selected: null,
    canUndo: false,
    canRedo: false,
    autoOrbit: false,
    audioOn: true,
    recording: false,
    recordSec: 0,
    hint: '拖动旋转 360°，选好饰品后轻点发光点挂上',
    toast: '',
    toastUntil: 0,
    sidebarSupported: false,
    sidebarFromEntry: false,
    sidebarRewardClaimed: false,
    works: [],
    modal: null, // null | 'help' | 'sidebar' | 'photo'
    photoStyle: 'card',
    photoGreetingIndex: 0,
    photoPreviewCanvas: null,
    greetings: [],
  };

  function setState(patch) {
    Object.assign(state, patch);
    dirty = true;
  }

  function showToast(msg, ms = 2200) {
    state.toast = msg;
    state.toastUntil = Date.now() + ms;
    dirty = true;
  }

  function addZone(x, y, w, h, action, payload) {
    hitZones.push({ x, y, w, h, action, payload });
  }

  function drawPill(x, y, w, h, {
    bg = 'rgba(18, 32, 28, 0.78)',
    border = 'rgba(235, 202, 138, 0.45)',
    text = '',
    textColor = '#faefd6',
    fontSize = 12,
    bold = false,
    radius = 16,
    badge = false,
    disabled = false,
  } = {}) {
    ctx.save();
    if (disabled) ctx.globalAlpha = 0.42;
    roundRect(ctx, x, y, w, h, radius);
    ctx.fillStyle = bg;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (text) {
      ctx.fillStyle = textColor;
      ctx.font = `${bold ? 'bold ' : ''}${fontSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x + w / 2, y + h / 2 + 0.5);
    }
    if (badge) {
      ctx.fillStyle = '#e8483c';
      ctx.beginPath();
      ctx.arc(x + w - 4, y + 4, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderSplash() {
    ctx.save();
    ctx.globalAlpha = state.splashAlpha;
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#4d1924');
    grad.addColorStop(0.55, '#2b1319');
    grad.addColorStop(1, '#121c19');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // 边框装饰
    ctx.strokeStyle = 'rgba(235, 202, 138, 0.42)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, 20, layout.topInset + 16, W - 40, H - layout.topInset - layout.bottomInset - 32, 18);
    ctx.stroke();

    // 8+ 适龄提示徽章（左上角）
    const ageX = 34, ageY = layout.topInset + 30;
    roundRect(ctx, ageX, ageY, 44, 52, 8);
    ctx.fillStyle = '#1f7a4c';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('8+', ageX + 22, ageY + 21);
    ctx.font = '9px sans-serif';
    ctx.fillText('适龄提示', ageX + 22, ageY + 41);

    // 标题
    ctx.fillStyle = '#f5d79b';
    ctx.font = 'bold 28px serif';
    ctx.fillText('✦ 雪夜圣诞树 3D ✦', W / 2, H * 0.37);
    ctx.fillStyle = 'rgba(250, 239, 214, 0.8)';
    ctx.font = '14px sans-serif';
    ctx.fillText('亲手装扮你的 360° 立体圣诞树', W / 2, H * 0.37 + 36);

    // 进度条
    const barW = Math.min(220, W - 100);
    const barX = (W - barW) / 2;
    const barY = H * 0.50;
    roundRect(ctx, barX, barY, barW, 8, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    roundRect(ctx, barX, barY, state.ready ? barW : barW * 0.65, 8, 4);
    ctx.fillStyle = '#e8c17e';
    ctx.fill();
    ctx.fillStyle = 'rgba(250, 239, 214, 0.76)';
    ctx.font = '12px sans-serif';
    ctx.fillText(state.ready ? '布置完成，即将进入…' : '正在点亮 3D 雪夜木屋…', W / 2, barY + 26);

    // 健康游戏忠告（抖音小游戏审核必含）
    const noticeY = H - layout.bottomInset - 92;
    ctx.fillStyle = 'rgba(250, 239, 214, 0.72)';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('《健康游戏忠告》', W / 2, noticeY);
    ctx.font = '10.5px sans-serif';
    ctx.fillStyle = 'rgba(250, 239, 214, 0.58)';
    ctx.fillText('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。', W / 2, noticeY + 18);
    ctx.fillText('适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。', W / 2, noticeY + 34);
    ctx.restore();
  }

  function renderMainHUD() {
    const topY = layout.topInset + 4;
    const maxTopRight = Math.min(W - 12, layout.capsuleLeft - 8);

    // 1. 左上工具行（自动避让右上角抖音胶囊）
    let curX = 12;
    const btnH = 34;

    // 音效
    drawPill(curX, topY, 36, btnH, {
      text: state.audioOn ? '🔊' : '🔇',
      bg: state.audioOn ? 'rgba(92, 34, 45, 0.85)' : 'rgba(18, 32, 28, 0.76)',
      radius: 17,
    });
    addZone(curX, topY, 36, btnH, 'toggleAudio');
    curX += 42;

    // 撤销 / 重做
    drawPill(curX, topY, 34, btnH, { text: '↩', disabled: !state.canUndo, radius: 17 });
    if (state.canUndo) addZone(curX, topY, 34, btnH, 'undo');
    curX += 38;

    drawPill(curX, topY, 34, btnH, { text: '↪', disabled: !state.canRedo, radius: 17 });
    if (state.canRedo) addZone(curX, topY, 34, btnH, 'redo');
    curX += 40;

    // 玩法说明
    drawPill(curX, topY, 34, btnH, { text: '?', bold: true, radius: 17 });
    addZone(curX, topY, 34, btnH, 'openHelp');
    curX += 40;

    // 侧边栏复访福利按钮（只要还有空间或宿主支持即显示，满足抖音机审必接）
    if (state.sidebarSupported && curX + 74 <= maxTopRight) {
      drawPill(curX, topY, 74, btnH, {
        text: state.sidebarRewardClaimed ? '✦ 福利' : '🎁 侧边栏',
        bg: 'rgba(138, 42, 54, 0.92)',
        border: '#f3cf88',
        textColor: '#fff3d6',
        fontSize: 11.5,
        bold: true,
        radius: 17,
        badge: !state.sidebarRewardClaimed,
      });
      addZone(curX, topY, 74, btnH, 'openSidebar');
    } else if (state.sidebarSupported) {
      // 极窄屏放在左侧第二行
      const row2Y = topY + 42;
      drawPill(12, row2Y, 78, 30, {
        text: state.sidebarRewardClaimed ? '✦ 侧边栏' : '🎁 复访礼',
        bg: 'rgba(138, 42, 54, 0.92)',
        border: '#f3cf88',
        fontSize: 11,
        bold: true,
        radius: 15,
        badge: !state.sidebarRewardClaimed,
      });
      addZone(12, row2Y, 78, 30, 'openSidebar');
    }

    // 2. 顶部柔和提示条（在胶囊下方，不遮挡树顶星）
    const hintY = Math.max(layout.capsuleBottom + 10, topY + 44);
    if (state.hint) {
      ctx.font = '11.5px sans-serif';
      const tw = Math.min(W - 84, ctx.measureText(state.hint).width + 26);
      drawPill((W - tw) / 2, hintY, tw, 26, {
        bg: 'rgba(15, 26, 23, 0.64)',
        border: 'rgba(235, 202, 138, 0.28)',
        text: state.hint,
        fontSize: 11.5,
        radius: 13,
      });
    }

    // 3. 右侧竖排快捷功能球（位于胶囊下方）
    const railX = W - 56;
    let railY = Math.max(layout.capsuleBottom + 44, hintY + 34);
    const railButtons = [
      {
        label: state.autoOrbit ? '暂停' : '环绕',
        icon: state.autoOrbit ? '⏸' : '↻',
        active: state.autoOrbit,
        action: 'toggleOrbit',
      },
      {
        label: LIGHT_LABELS[state.light],
        icon: state.light === 'off' ? '○' : '✦',
        active: state.light !== 'off',
        action: 'cycleLight',
      },
      {
        label: state.recording ? `${state.recordSec}s` : '录屏',
        icon: state.recording ? '⏹' : '●',
        active: state.recording,
        danger: state.recording,
        action: 'toggleRecord',
      },
      {
        label: '分享',
        icon: '↗',
        active: false,
        action: 'shareTree',
      },
      {
        label: '贺卡',
        icon: '📷',
        primary: true,
        action: 'openPhoto',
      },
    ];

    for (const btn of railButtons) {
      const bg = btn.danger
        ? 'rgba(196, 44, 44, 0.92)'
        : btn.primary
          ? 'rgba(148, 42, 56, 0.92)'
          : btn.active
            ? 'rgba(232, 193, 126, 0.90)'
            : 'rgba(18, 32, 28, 0.78)';
      const fg = btn.active && !btn.danger ? '#1b2b25' : '#fff3d6';
      drawPill(railX, railY, 44, 44, {
        bg,
        border: btn.primary ? '#f5d79b' : 'rgba(235, 202, 138, 0.45)',
        radius: 14,
      });
      ctx.fillStyle = fg;
      ctx.font = '15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(btn.icon, railX + 22, railY + 16);
      ctx.font = '9.5px sans-serif';
      ctx.fillText(btn.label, railX + 22, railY + 34);
      addZone(railX, railY, 44, 44, btn.action);
      railY += 52;
    }

    // 4. 底部抽屉面板
    const drawerH = 178 + layout.bottomInset;
    const drawerY = H - drawerH;
    drawerRect = { x: 0, y: drawerY, w: W, h: drawerH };

    // 选中已有饰品 / 正在放置饰品时的悬浮操作胶囊（紧贴抽屉上方）
    if (state.selected != null) {
      drawPill(W / 2 - 58, drawerY - 42, 116, 34, {
        bg: 'rgba(138, 38, 52, 0.92)',
        border: '#f0c882',
        text: '🗑 移除该饰品',
        fontSize: 12,
        bold: true,
        radius: 17,
      });
      addZone(W / 2 - 58, drawerY - 42, 116, 34, 'removeSelected');
    } else if (state.material) {
      drawPill(W / 2 - 64, drawerY - 40, 128, 32, {
        bg: 'rgba(22, 38, 33, 0.88)',
        border: '#e8c17e',
        text: '✓ 结束放置 / 旋转',
        fontSize: 11.5,
        radius: 16,
      });
      addZone(W / 2 - 64, drawerY - 40, 128, 32, 'exitPlace');
    }

    // 抽屉背景
    ctx.save();
    roundRect(ctx, 8, drawerY, W - 16, drawerH - Math.max(4, layout.bottomInset - 10), 18);
    ctx.fillStyle = 'rgba(20, 31, 28, 0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(235, 202, 138, 0.36)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // 顶层 4 个主 Tab
    const tabs = [
      { key: 'ornaments', label: '装饰品' },
      { key: 'trees', label: '选树种' },
      { key: 'scenes', label: '换场景' },
      { key: 'works', label: '我的作品' },
    ];
    const tabY = drawerY + 8;
    const tabW = (W - 36) / tabs.length;
    tabs.forEach((tb, i) => {
      const tx = 18 + i * tabW;
      const isAct = activeTab === tb.key;
      drawPill(tx + 2, tabY, tabW - 4, 28, {
        bg: isAct ? 'rgba(235, 202, 138, 0.92)' : 'rgba(255, 255, 255, 0.06)',
        border: isAct ? '#fff1cf' : 'transparent',
        text: tb.label,
        textColor: isAct ? '#1b2b25' : '#eadbc0',
        fontSize: 12,
        bold: isAct,
        radius: 12,
      });
      addZone(tx + 2, tabY, tabW - 4, 28, 'switchTab', tb.key);
    });

    // 抽屉内容区
    if (activeTab === 'ornaments') {
      renderOrnamentsTab(drawerY + 42);
    } else if (activeTab === 'trees') {
      renderTreesTab(drawerY + 46);
    } else if (activeTab === 'scenes') {
      renderScenesTab(drawerY + 46);
    } else if (activeTab === 'works') {
      renderWorksTab(drawerY + 46);
    }
  }

  function renderOrnamentsTab(startY) {
    // 分类胶囊
    const catW = (W - 36) / categories.length;
    categories.forEach((cat, i) => {
      const cx = 18 + i * catW;
      const isAct = activeCategory === cat.key;
      drawPill(cx + 2, startY, catW - 4, 24, {
        bg: isAct ? 'rgba(138, 42, 54, 0.90)' : 'rgba(255,255,255,0.05)',
        border: isAct ? '#e8c17e' : 'rgba(255,255,255,0.08)',
        text: cat.name,
        textColor: isAct ? '#fff4d8' : '#d2c7b2',
        fontSize: 11,
        bold: isAct,
        radius: 10,
      });
      addZone(cx + 2, startY, catW - 4, 24, 'switchCategory', cat.key);
    });

    // 横向滑动饰品卡槽
    const filtered = activeCategory === 'all'
      ? itemKeys
      : itemKeys.filter((k) => items[k].category === activeCategory);

    const cardW = 70;
    const cardH = 88;
    const gap = 8;
    const listY = startY + 32;
    shelfRect = { x: 16, y: listY, w: W - 32, h: cardH };

    const totalW = filtered.length * (cardW + gap) - gap;
    maxScrollX = Math.max(0, totalW - shelfRect.w);
    scrollX = Math.max(0, Math.min(maxScrollX, scrollX));

    ctx.save();
    ctx.beginPath();
    ctx.rect(shelfRect.x, shelfRect.y - 2, shelfRect.w, shelfRect.h + 4);
    ctx.clip();

    filtered.forEach((key, idx) => {
      const x = shelfRect.x + idx * (cardW + gap) - scrollX;
      if (x + cardW < shelfRect.x - 10 || x > shelfRect.x + shelfRect.w + 10) return;
      const picked = state.material === key;
      drawPill(x, listY, cardW, cardH, {
        bg: picked ? 'rgba(138, 42, 54, 0.88)' : 'rgba(255, 248, 232, 0.08)',
        border: picked ? '#ffe3a3' : 'rgba(235, 202, 138, 0.24)',
        radius: 12,
      });

      const icon = iconCache[key];
      if (icon && icon.loaded && icon.img) {
        ctx.drawImage(icon.img, x + 11, listY + 6, 48, 48);
      } else {
        ctx.fillStyle = '#e8c17e';
        ctx.beginPath();
        ctx.arc(x + cardW / 2, listY + 30, 14, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = picked ? '#fff5dc' : '#eadbc0';
      ctx.font = '10.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(items[key].name.slice(0, 5), x + cardW / 2, listY + 72);

      // 仅对可见区域注册点击区
      const visLeft = Math.max(x, shelfRect.x);
      const visRight = Math.min(x + cardW, shelfRect.x + shelfRect.w);
      if (visRight - visLeft > 12) {
        addZone(visLeft, listY, visRight - visLeft, cardH, 'pickOrnament', key);
      }
    });
    ctx.restore();
  }

  function renderTreesTab(startY) {
    shelfRect = { x: 0, y: 0, w: 0, h: 0 };
    const keys = Object.keys(trees);
    const cardW = (W - 52) / 3;
    const cardH = 82;
    keys.forEach((key, idx) => {
      const x = 18 + idx * (cardW + 8);
      const active = state.activeTree === key;
      drawPill(x, startY, cardW, cardH, {
        bg: active ? 'rgba(138, 42, 54, 0.88)' : 'rgba(255,255,255,0.07)',
        border: active ? '#ffe3a3' : 'rgba(235, 202, 138, 0.25)',
        radius: 12,
      });
      const icon = iconCache[key];
      if (icon && icon.loaded && icon.img) {
        ctx.drawImage(icon.img, x + (cardW - 42) / 2, startY + 5, 42, 42);
      }
      ctx.fillStyle = '#fff3d6';
      ctx.font = 'bold 11.5px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(trees[key].name, x + cardW / 2, startY + 58);
      ctx.fillStyle = 'rgba(234, 219, 192, 0.72)';
      ctx.font = '10px sans-serif';
      ctx.fillText(trees[key].description, x + cardW / 2, startY + 72);
      addZone(x, startY, cardW, cardH, 'switchTree', key);
    });

    // 快捷布局按钮：推荐搭配 / 清空树冠 / 重置视角
    const btnY = startY + 90;
    const bw = (W - 52) / 3;
    drawPill(18, btnY, bw, 30, { text: '✦ 推荐搭配', fontSize: 11.5, radius: 11 });
    addZone(18, btnY, bw, 30, 'applyStarter');
    drawPill(18 + bw + 8, btnY, bw, 30, { text: '清空树冠', fontSize: 11.5, radius: 11 });
    addZone(18 + bw + 8, btnY, bw, 30, 'clearTree');
    drawPill(18 + (bw + 8) * 2, btnY, bw, 30, { text: '重置视角', fontSize: 11.5, radius: 11 });
    addZone(18 + (bw + 8) * 2, btnY, bw, 30, 'resetView');
  }

  function renderScenesTab(startY) {
    shelfRect = { x: 0, y: 0, w: 0, h: 0 };
    const keys = Object.keys(backdrops);
    const cardW = (W - 52) / 3;
    const cardH = 112;
    keys.forEach((key, idx) => {
      const x = 18 + idx * (cardW + 8);
      const b = backdrops[key];
      const active = state.backdrop === key;
      drawPill(x, startY, cardW, cardH, {
        bg: active ? 'rgba(138, 42, 54, 0.88)' : 'rgba(255,255,255,0.07)',
        border: active ? '#ffe3a3' : 'rgba(235, 202, 138, 0.25)',
        radius: 12,
      });
      const icon = iconCache[b.icon];
      if (icon && icon.loaded && icon.img) {
        ctx.save();
        roundRect(ctx, x + 6, startY + 6, cardW - 12, 62, 8);
        ctx.clip();
        ctx.drawImage(icon.img, x + 6, startY + 6, cardW - 12, 62);
        ctx.restore();
      }
      ctx.fillStyle = '#fff3d6';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.name, x + cardW / 2, startY + 84);
      ctx.fillStyle = 'rgba(234, 219, 192, 0.72)';
      ctx.font = '10px sans-serif';
      ctx.fillText(b.subtitle, x + cardW / 2, startY + 100);
      addZone(x, startY, cardW, cardH, 'switchScene', key);
    });
  }

  function renderWorksTab(startY) {
    shelfRect = { x: 0, y: 0, w: 0, h: 0 };
    // 3 个快捷本地作品槽位（无需输入文字，零合规风险）
    const slotW = (W - 52) / 3;
    const slotH = 82;
    for (let i = 0; i < 3; i++) {
      const x = 18 + i * (slotW + 8);
      const saved = state.works[i];
      drawPill(x, startY, slotW, slotH, {
        bg: saved ? 'rgba(90, 38, 46, 0.75)' : 'rgba(255,255,255,0.06)',
        border: saved ? '#e8c17e' : 'rgba(255,255,255,0.16)',
        radius: 12,
      });
      ctx.fillStyle = '#fff3d6';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`作品槽 #${i + 1}`, x + slotW / 2, startY + 24);
      ctx.fillStyle = 'rgba(234, 219, 192, 0.76)';
      ctx.font = '10.5px sans-serif';
      ctx.fillText(saved ? `${trees[saved.tree]?.name || ''} · ${saved.draft.items.length}件` : '空闲', x + slotW / 2, startY + 45);
      ctx.fillStyle = '#f5d79b';
      ctx.font = '10.5px sans-serif';
      ctx.fillText(saved ? '点此载入' : '点此存入', x + slotW / 2, startY + 66);
      addZone(x, startY, slotW, slotH, saved ? 'loadWorkSlot' : 'saveWorkSlot', i);
    }

    // 底部覆盖保存提示行
    const btnY = startY + 90;
    const bw = (W - 44) / 2;
    drawPill(18, btnY, bw, 30, { text: '💾 存入新槽位', fontSize: 11.5, radius: 11 });
    addZone(18, btnY, bw, 30, 'saveWorkAuto');
    drawPill(26 + bw, btnY, bw, 30, { text: '🗑 清空作品槽', fontSize: 11.5, radius: 11 });
    addZone(26 + bw, btnY, bw, 30, 'clearWorkSlots');
  }

  function renderModal() {
    // 半透明遮罩
    ctx.fillStyle = 'rgba(8, 12, 12, 0.72)';
    ctx.fillRect(0, 0, W, H);
    // 点遮罩关闭
    addZone(0, 0, W, H, 'closeModal');

    if (state.modal === 'help') {
      const mw = Math.min(330, W - 36);
      const mh = 340;
      const mx = (W - mw) / 2;
      const my = (H - mh) / 2;
      drawPill(mx, my, mw, mh, { bg: '#28131a', border: '#e8c17e', radius: 18 });
      addZone(mx, my, mw, mh, 'noop');

      ctx.fillStyle = '#f5d79b';
      ctx.font = 'bold 18px serif';
      ctx.textAlign = 'center';
      ctx.fillText('✦ 玩法说明 ✦', W / 2, my + 34);

      const lines = [
        ['1. 360° 边转边装扮', '选好饰品后，拖动画面旋转视角，轻点发光点即可挂上。'],
        ['2. 移动与替换', '轻点已挂饰品可移动或移除，支持双指捏合缩放查看细节。'],
        ['3. 贺卡、录屏与互访', '支持生成节日贺卡存相册、录屏发抖音，或分享给好友 360° 参观！'],
      ];
      let ly = my + 74;
      ctx.textAlign = 'left';
      for (const [h, p] of lines) {
        ctx.fillStyle = '#ffe5ad';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(h, mx + 22, ly);
        ctx.fillStyle = 'rgba(250, 239, 214, 0.84)';
        ctx.font = '11.5px sans-serif';
        // 简单换行
        const maxChars = Math.floor((mw - 44) / 12);
        const line1 = p.slice(0, maxChars);
        const line2 = p.slice(maxChars);
        ctx.fillText(line1, mx + 22, ly + 20);
        if (line2) ctx.fillText(line2, mx + 22, ly + 37);
        ly += line2 ? 64 : 48;
      }

      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(250, 239, 214, 0.55)';
      ctx.font = '10px sans-serif';
      ctx.fillText('适龄提示：8+  ·  健康游戏，合理安排时间', W / 2, my + mh - 66);

      drawPill(W / 2 - 70, my + mh - 50, 140, 36, {
        bg: '#8f2836',
        border: '#f5d79b',
        text: '回到工坊',
        bold: true,
        fontSize: 13,
        radius: 18,
      });
      addZone(W / 2 - 70, my + mh - 50, 140, 36, 'closeModal');
    } else if (state.modal === 'sidebar') {
      const mw = Math.min(330, W - 36);
      const mh = 320;
      const mx = (W - mw) / 2;
      const my = (H - mh) / 2;
      drawPill(mx, my, mw, mh, { bg: '#28131a', border: '#f5d79b', radius: 18 });
      addZone(mx, my, mw, mh, 'noop');

      ctx.fillStyle = '#f5d79b';
      ctx.font = 'bold 18px serif';
      ctx.textAlign = 'center';
      ctx.fillText('🎁 抖音侧边栏复访礼', W / 2, my + 38);

      ctx.fillStyle = '#fff3d6';
      ctx.font = '13px sans-serif';
      ctx.fillText('从抖音首页侧边栏回到本游戏', W / 2, my + 82);
      ctx.fillText('即可永久解锁「星愿限定祝福语」与彩灯礼遇！', W / 2, my + 104);

      // 引导示意图框
      drawPill(mx + 26, my + 126, mw - 52, 92, {
        bg: 'rgba(255,255,255,0.06)',
        border: 'rgba(245, 215, 155, 0.35)',
        radius: 12,
      });
      ctx.fillStyle = '#ffe5ad';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('操作步骤', W / 2, my + 148);
      ctx.fillStyle = 'rgba(250, 239, 214, 0.86)';
      ctx.font = '11.5px sans-serif';
      ctx.fillText('① 点击下方按钮前往抖音首页侧边栏', W / 2, my + 174);
      ctx.fillText('② 在侧边栏卡片中重新点击进入本游戏', W / 2, my + 196);

      const canClaim = state.sidebarFromEntry && !state.sidebarRewardClaimed;
      const btnText = state.sidebarRewardClaimed
        ? '✓ 已领取侧边栏复访礼'
        : canClaim
          ? '✦ 立即领取限定福利'
          : '立即前往抖音侧边栏';
      drawPill(W / 2 - 96, my + mh - 76, 192, 40, {
        bg: state.sidebarRewardClaimed ? 'rgba(55, 92, 72, 0.9)' : '#a02939',
        border: '#f5d79b',
        text: btnText,
        bold: true,
        fontSize: 13.5,
        radius: 20,
      });
      addZone(
        W / 2 - 96,
        my + mh - 76,
        192,
        40,
        state.sidebarRewardClaimed ? 'closeModal' : canClaim ? 'claimSidebarReward' : 'goSidebar'
      );

      ctx.fillStyle = 'rgba(250, 239, 214, 0.65)';
      ctx.font = '12px sans-serif';
      ctx.fillText('稍后再说', W / 2, my + mh - 18);
      addZone(W / 2 - 50, my + mh - 32, 100, 26, 'closeModal');
    } else if (state.modal === 'photo') {
      const mw = Math.min(344, W - 28);
      const mh = Math.min(540, H - layout.topInset - layout.bottomInset - 30);
      const mx = (W - mw) / 2;
      const my = (H - mh) / 2;
      drawPill(mx, my, mw, mh, { bg: '#261218', border: '#e8c17e', radius: 18 });
      addZone(mx, my, mw, mh, 'noop');

      ctx.fillStyle = '#f5d79b';
      ctx.font = 'bold 16px serif';
      ctx.textAlign = 'center';
      ctx.fillText('📷 节日照片与贺卡', W / 2, my + 28);

      // 关闭 X
      drawPill(mx + mw - 38, my + 10, 28, 28, { text: '×', fontSize: 16, radius: 14 });
      addZone(mx + mw - 38, my + 10, 28, 28, 'closeModal');

      // 预览图区域
      const previewBoxY = my + 48;
      const previewBoxH = mh - 188;
      const previewBoxW = mw - 32;
      if (state.photoPreviewCanvas) {
        const pc = state.photoPreviewCanvas;
        const aspect = pc.width / Math.max(1, pc.height);
        let dw = previewBoxW;
        let dh = dw / aspect;
        if (dh > previewBoxH) {
          dh = previewBoxH;
          dw = dh * aspect;
        }
        ctx.drawImage(pc, mx + (mw - dw) / 2, previewBoxY + (previewBoxH - dh) / 2, dw, dh);
      }

      // 样式切换 + 换祝福语
      const row1Y = my + mh - 128;
      const halfW = (mw - 42) / 2;
      drawPill(mx + 16, row1Y, halfW, 32, {
        bg: state.photoStyle === 'card' ? '#e8c17e' : 'rgba(255,255,255,0.08)',
        text: '节日贺卡',
        textColor: state.photoStyle === 'card' ? '#1d2b24' : '#faefd6',
        bold: state.photoStyle === 'card',
        radius: 12,
      });
      addZone(mx + 16, row1Y, halfW, 32, 'setPhotoStyle', 'card');

      drawPill(mx + 26 + halfW, row1Y, halfW, 32, {
        bg: state.photoStyle === 'clean' ? '#e8c17e' : 'rgba(255,255,255,0.08)',
        text: '纯净原图',
        textColor: state.photoStyle === 'clean' ? '#1d2b24' : '#faefd6',
        bold: state.photoStyle === 'clean',
        radius: 12,
      });
      addZone(mx + 26 + halfW, row1Y, halfW, 32, 'setPhotoStyle', 'clean');

      // 切换祝福语（仅贺卡模式）
      const row2Y = my + mh - 88;
      if (state.photoStyle === 'card') {
        const gText = state.greetings[state.photoGreetingIndex] || '圣诞快乐 · 岁岁平安';
        drawPill(mx + 16, row2Y, mw - 32, 32, {
          bg: 'rgba(255,255,255,0.08)',
          border: 'rgba(235, 202, 138, 0.35)',
          text: `祝福语：${gText}  ↻`,
          fontSize: 11.5,
          radius: 12,
        });
        addZone(mx + 16, row2Y, mw - 32, 32, 'nextGreeting');
      }

      // 底部保存相册 / 分享好友
      const row3Y = my + mh - 48;
      drawPill(mx + 16, row3Y, halfW, 36, {
        bg: '#9a2636',
        border: '#f5d79b',
        text: '保存到相册',
        bold: true,
        fontSize: 13,
        radius: 18,
      });
      addZone(mx + 16, row3Y, halfW, 36, 'savePhoto');

      drawPill(mx + 26 + halfW, row3Y, halfW, 36, {
        bg: 'rgba(28, 56, 46, 0.92)',
        border: '#e8c17e',
        text: '分享给好友',
        bold: true,
        fontSize: 13,
        radius: 18,
      });
      addZone(mx + 26 + halfW, row3Y, halfW, 36, 'shareFromPhoto');
    }
  }

  function renderToast() {
    if (!state.toast) return;
    if (Date.now() > state.toastUntil) {
      state.toast = '';
      return;
    }
    ctx.font = '12.5px sans-serif';
    const tw = Math.min(W - 48, ctx.measureText(state.toast).width + 32);
    drawPill((W - tw) / 2, H * 0.44, tw, 36, {
      bg: 'rgba(18, 28, 25, 0.92)',
      border: '#f5d79b',
      text: state.toast,
      fontSize: 12.5,
      radius: 18,
    });
  }

  function redrawIfNeeded() {
    if (state.toast && Date.now() > state.toastUntil) {
      state.toast = '';
      dirty = true;
    }
    if (!dirty) return;
    dirty = false;
    hitZones = [];

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    if (state.splashAlpha > 0.02) {
      renderSplash();
    } else {
      renderMainHUD();
      if (state.modal) renderModal();
      renderToast();
    }
    ctx.restore();
    hudTexture.needsUpdate = true;
  }

  function inRect(x, y, r) {
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  function handleTouchStart(x, y) {
    if (state.splashAlpha > 0.02) return true;
    if (state.modal) return true;
    if (activeTab === 'ornaments' && inRect(x, y, shelfRect)) {
      draggingShelf = true;
      shelfDragStartX = x;
      shelfScrollStart = scrollX;
      shelfMoved = false;
      return true;
    }
    if (inRect(x, y, drawerRect)) return true;
    // 检查是否点中顶栏/侧边功能球
    for (let i = hitZones.length - 1; i >= 0; i--) {
      if (inRect(x, y, hitZones[i])) return true;
    }
    return false;
  }

  function handleTouchMove(x) {
    if (!draggingShelf) return false;
    const dx = x - shelfDragStartX;
    if (Math.abs(dx) > 5) shelfMoved = true;
    scrollX = Math.max(0, Math.min(maxScrollX, shelfScrollStart - dx));
    dirty = true;
    return true;
  }

  function handleTouchEnd(x, y) {
    if (state.splashAlpha > 0.02) return true;
    if (draggingShelf) {
      const wasDrag = shelfMoved;
      draggingShelf = false;
      shelfMoved = false;
      if (wasDrag) return true;
    }

    for (let i = hitZones.length - 1; i >= 0; i--) {
      const z = hitZones[i];
      if (inRect(x, y, z)) {
        if (z.action === 'switchTab') {
          activeTab = z.payload;
          scrollX = 0;
          dirty = true;
          callbacks.onAction('tabChanged', z.payload);
        } else if (z.action === 'switchCategory') {
          activeCategory = z.payload;
          scrollX = 0;
          dirty = true;
          callbacks.onAction('categoryChanged', z.payload);
        } else if (z.action !== 'noop') {
          callbacks.onAction(z.action, z.payload);
        }
        return true;
      }
    }
    return inRect(x, y, drawerRect) || Boolean(state.modal);
  }

  return {
    hudScene,
    hudCamera,
    setState,
    showToast,
    redrawIfNeeded,
    markDirty() { dirty = true; },
    handleTouchStart,
    handleTouchMove,
    handleTouchEnd,
  };
}

module.exports = { createHUD };
