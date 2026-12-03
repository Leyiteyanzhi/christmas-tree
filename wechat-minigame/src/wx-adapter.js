/**
 * 微信小游戏（WeChat Minigame）Three.js 轻量无 DOM 运行时适配层。
 * - 严格保证主屏 wx.createCanvas() 只创建一次（后续调用 wx.createCanvas() 均为离屏画布）
 * - 优先使用微信新标准接口 wx.getWindowInfo / wx.getDeviceInfo（兼容低版本降级 wx.getSystemInfoSync）
 * - 自动补齐 Three.js 所需 DOM 最小垫片与老版本 Canvas2D roundRect / setLineDash 兼容
 */
const isWechat = typeof wx !== 'undefined' && typeof wx.createCanvas === 'function';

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

function readWindowAndDevice() {
  if (!isWechat) return {};
  try {
    const win = typeof wx.getWindowInfo === 'function' ? wx.getWindowInfo() : null;
    const dev = typeof wx.getDeviceInfo === 'function' ? wx.getDeviceInfo() : null;
    const app = typeof wx.getAppBaseInfo === 'function' ? wx.getAppBaseInfo() : null;
    if (win || dev) {
      return {
        windowWidth: win?.windowWidth || win?.screenWidth || 375,
        windowHeight: win?.windowHeight || win?.screenHeight || 667,
        pixelRatio: win?.pixelRatio || 2,
        statusBarHeight: win?.statusBarHeight || 28,
        safeArea: win?.safeArea || {},
        platform: dev?.platform || 'mobile',
        system: dev?.system || '',
        benchmarkLevel: typeof dev?.benchmarkLevel === 'number' ? dev.benchmarkLevel : 30,
        version: app?.version || '1.0',
        language: app?.language || 'zh_CN',
      };
    }
    return typeof wx.getSystemInfoSync === 'function' ? wx.getSystemInfoSync() : {};
  } catch {
    return {};
  }
}

let mainCanvas = null;
let screenWidth = 375;
let screenHeight = 667;
let pixelRatio = 2;

if (isWechat) {
  const sys = readWindowAndDevice();
  screenWidth = sys.windowWidth || 375;
  screenHeight = sys.windowHeight || 667;
  pixelRatio = sys.pixelRatio || 2;

  // 微信小游戏规范：首次调用 wx.createCanvas() 创建主屏上屏画布
  mainCanvas = g.canvas || wx.createCanvas();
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
    const c = wx.createCanvas();
    if (w != null) c.width = w;
    if (h != null) c.height = h;
    if (!c.style) c.style = {};
    if (typeof c.addEventListener !== 'function') {
      c.addEventListener = noop;
      c.removeEventListener = noop;
    }
    const origGetContext = c.getContext.bind(c);
    c.getContext = (type, opts) => {
      const ctx = origGetContext(type, opts);
      return type === '2d' ? patch2dContext(ctx) : ctx;
    };
    return c;
  };

  const docShim = {
    createElement(tag) {
      const t = String(tag || '').toLowerCase();
      if (t === 'canvas') return createOffscreen();
      if (t === 'img' || t === 'image') return wx.createImage();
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
    userAgent: `WeChatMinigame/${sys.version || '1.0'} (${sys.platform || 'mobile'}; ${sys.system || ''})`,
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
      g.Image = function WechatImage() {
        return wx.createImage();
      };
    } catch {}
  }
  if (!g.HTMLCanvasElement && mainCanvas && mainCanvas.constructor) {
    try { g.HTMLCanvasElement = mainCanvas.constructor; } catch {}
  }
  if (!g.HTMLImageElement) {
    try {
      const sampleImg = wx.createImage();
      if (sampleImg && sampleImg.constructor) g.HTMLImageElement = sampleImg.constructor;
    } catch {}
  }
} else if (typeof document !== 'undefined') {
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
  const c = isWechat ? wx.createCanvas() : document.createElement('canvas');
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
  if (isWechat) return wx.createImage();
  return new Image();
}

function getScreenMetrics() {
  if (!isWechat && mainCanvas) {
    screenWidth = mainCanvas.clientWidth || window.innerWidth || 390;
    screenHeight = mainCanvas.clientHeight || window.innerHeight || 844;
    pixelRatio = window.devicePixelRatio || 2;
  }
  return {
    width: screenWidth,
    height: screenHeight,
    pixelRatio,
    isWechat,
  };
}

module.exports = {
  isWechat,
  mainCanvas,
  createOffscreenCanvas,
  createImage,
  getScreenMetrics,
  readWindowAndDevice,
};
