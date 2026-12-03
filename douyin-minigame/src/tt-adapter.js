/**
 * 抖音小游戏（TikTok / Douyin Minigame）Three.js 轻量无 DOM 运行时适配层。
 * - 接管主屏 tt.createCanvas() 并补齐 Three.js 所需的最小 Canvas / Document / Window 属性
 * - 提供统一的 createOffscreenCanvas(w, h) 与 createImage()，同时兼容本地桌面浏览器预览
 */
const isDouyin = typeof tt !== 'undefined' && typeof tt.createCanvas === 'function';

function getGlobal() {
  if (typeof globalThis !== 'undefined') return globalThis;
  if (typeof GameGlobal !== 'undefined') return GameGlobal;
  if (typeof window !== 'undefined') return window;
  return {};
}

const g = getGlobal();
const noop = () => {};

if (typeof Object.hasOwn !== 'function') {
  Object.hasOwn = (obj, prop) => Object.prototype.hasOwnProperty.call(obj, prop);
}

function patch2dContext(ctx) {
  if (ctx && typeof ctx.roundRect !== 'function') {
    ctx.roundRect = function roundRectPolyfill(x, y, w, h, radii = 0) {
      const r = Math.min(typeof radii === 'number' ? radii : (radii[0] || 0), w / 2, h / 2);
      this.moveTo(x + r, y);
      this.arcTo(x + w, y, x + w, y + h, r);
      this.arcTo(x + w, y + h, x, y + h, r);
      this.arcTo(x, y + h, x, y, r);
      this.arcTo(x, y, x + w, y, r);
      this.closePath();
    };
  }
  if (ctx && typeof ctx.setLineDash !== 'function') {
    ctx.setLineDash = noop;
  }
  return ctx;
}

let mainCanvas = null;
let screenWidth = 375;
let screenHeight = 667;
let pixelRatio = 2;

if (isDouyin) {
  const sys = tt.getSystemInfoSync ? tt.getSystemInfoSync() : {};
  screenWidth = sys.windowWidth || sys.screenWidth || 375;
  screenHeight = sys.windowHeight || sys.screenHeight || 667;
  pixelRatio = sys.pixelRatio || 2;

  mainCanvas = tt.createCanvas();
  // 补齐 Three.js WebGLRenderer 访问的最小 DOM 属性
  if (!mainCanvas.style) {
    mainCanvas.style = { width: screenWidth + 'px', height: screenHeight + 'px' };
  }
  if (typeof mainCanvas.addEventListener !== 'function') {
    mainCanvas.addEventListener = noop;
    mainCanvas.removeEventListener = noop;
    mainCanvas.dispatchEvent = noop;
  }
  if (typeof mainCanvas.getBoundingClientRect !== 'function') {
    mainCanvas.getBoundingClientRect = () => ({
      left: 0,
      top: 0,
      right: screenWidth,
      bottom: screenHeight,
      width: screenWidth,
      height: screenHeight,
    });
  }
  if (mainCanvas.clientWidth == null) mainCanvas.clientWidth = screenWidth;
  if (mainCanvas.clientHeight == null) mainCanvas.clientHeight = screenHeight;

  const createOffscreen = (w, h) => {
    const c = tt.createCanvas();
    if (w != null) c.width = w;
    if (h != null) c.height = h;
    if (!c.style) c.style = {};
    if (typeof c.addEventListener !== 'function') {
      c.addEventListener = noop;
      c.removeEventListener = noop;
    }
    return c;
  };

  const docShim = {
    createElement(tag) {
      const t = String(tag || '').toLowerCase();
      if (t === 'canvas') return createOffscreen();
      if (t === 'img' || t === 'image') return tt.createImage();
      return { style: {}, addEventListener: noop, removeEventListener: noop };
    },
    createElementNS(_ns, tag) {
      return this.createElement(tag);
    },
    getElementById() { return mainCanvas; },
    addEventListener: noop,
    removeEventListener: noop,
    body: { appendChild: noop, removeChild: noop },
    documentElement: { style: {} },
    hidden: false,
  };

  const navShim = {
    userAgent: `DouyinMinigame/${sys.version || '1.0'} (${sys.platform || 'mobile'}; ${sys.system || ''})`,
    language: sys.language || 'zh-CN',
    platform: sys.platform || 'mobile',
  };

  const perfShim = typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance
    : { now: () => Date.now() };

  const raf = typeof requestAnimationFrame === 'function'
    ? requestAnimationFrame
    : (cb) => setTimeout(() => cb(perfShim.now()), 16);
  const caf = typeof cancelAnimationFrame === 'function'
    ? cancelAnimationFrame
    : clearTimeout;

  // 注入全局对象（兼容 Three.js 内部引用）
  try { g.window = g; } catch {}
  try { g.self = g; } catch {}
  if (!g.document) try { g.document = docShim; } catch {}
  if (!g.navigator) try { g.navigator = navShim; } catch {}
  if (!g.performance) try { g.performance = perfShim; } catch {}
  if (!g.requestAnimationFrame) try { g.requestAnimationFrame = raf; } catch {}
  if (!g.cancelAnimationFrame) try { g.cancelAnimationFrame = caf; } catch {}
  try { g.devicePixelRatio = pixelRatio; } catch {}
  try { g.innerWidth = screenWidth; } catch {}
  try { g.innerHeight = screenHeight; } catch {}
  if (!g.addEventListener) try { g.addEventListener = noop; } catch {}
  if (!g.removeEventListener) try { g.removeEventListener = noop; } catch {}

  if (!g.Image) {
    try {
      g.Image = function DouyinImage() {
        return tt.createImage();
      };
    } catch {}
  }
  if (!g.HTMLCanvasElement && mainCanvas && mainCanvas.constructor) {
    try { g.HTMLCanvasElement = mainCanvas.constructor; } catch {}
  }
  if (!g.HTMLImageElement) {
    try {
      const sampleImg = tt.createImage();
      if (sampleImg && sampleImg.constructor) g.HTMLImageElement = sampleImg.constructor;
    } catch {}
  }
} else if (typeof document !== 'undefined') {
  // 本地浏览器预览模式
  mainCanvas = document.getElementById('game-canvas') || document.querySelector('canvas');
  if (!mainCanvas) {
    mainCanvas = document.createElement('canvas');
    document.body.appendChild(mainCanvas);
  }
  screenWidth = mainCanvas.clientWidth || window.innerWidth || 390;
  screenHeight = mainCanvas.clientHeight || window.innerHeight || 844;
  pixelRatio = window.devicePixelRatio || 2;
}

function createOffscreenCanvas(w = 256, h = 256) {
  const c = isDouyin ? tt.createCanvas() : document.createElement('canvas');
  c.width = w;
  c.height = h;
  const origGetContext = c.getContext.bind(c);
  c.getContext = (type, opts) => {
    const ctx = origGetContext(type, opts);
    return type === '2d' ? patch2dContext(ctx) : ctx;
  };
  return c;
}

function createImage() {
  if (isDouyin) return tt.createImage();
  return new Image();
}

function getScreenMetrics() {
  if (!isDouyin && mainCanvas) {
    screenWidth = mainCanvas.clientWidth || window.innerWidth || 390;
    screenHeight = mainCanvas.clientHeight || window.innerHeight || 844;
    pixelRatio = window.devicePixelRatio || 2;
  }
  return {
    width: screenWidth,
    height: screenHeight,
    pixelRatio,
    isDouyin,
  };
}

module.exports = {
  isDouyin,
  mainCanvas,
  createOffscreenCanvas,
  createImage,
  getScreenMetrics,
};
