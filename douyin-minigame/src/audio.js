/**
 * 抖音小游戏原生音频管理器（基于 tt.createInnerAudioContext，同时兼容桌面浏览器 Audio）。
 * - 100% 脱离 Web Audio API，解决 iOS/Android 抖音小游戏 Web Audio 无声与兼容性问题
 * - 支持前后台切换自动暂停与恢复
 */
const { isDouyin } = require('./tt-adapter.js');

const SFX_SRC = {
  ball: 'assets/audio/place-ball.mp3',
  topper: 'assets/audio/place-topper.mp3',
  floor: 'assets/audio/place-floor.mp3',
  hanging: 'assets/audio/place-hanging.mp3',
  lights: 'assets/audio/lights.mp3',
  click: 'assets/audio/click.mp3',
};

function createPlayer(src, { loop = false, volume = 0.8 } = {}) {
  if (isDouyin && typeof tt.createInnerAudioContext === 'function') {
    const ctx = tt.createInnerAudioContext();
    ctx.src = src;
    ctx.loop = loop;
    ctx.volume = volume;
    return {
      play() {
        try {
          if (!loop) ctx.stop();
          ctx.play();
        } catch {}
      },
      pause() {
        try { ctx.pause(); } catch {}
      },
      stop() {
        try { ctx.stop(); } catch {}
      },
      destroy() {
        try { ctx.destroy(); } catch {}
      },
    };
  }
  if (typeof Audio !== 'undefined') {
    const el = new Audio(src);
    el.loop = loop;
    el.volume = volume;
    return {
      play() {
        try {
          if (!loop) el.currentTime = 0;
          el.play().catch(() => {});
        } catch {}
      },
      pause() { try { el.pause(); } catch {} },
      stop() { try { el.pause(); el.currentTime = 0; } catch {} },
      destroy() { try { el.pause(); } catch {} },
    };
  }
  return { play() {}, pause() {}, stop() {}, destroy() {} };
}

function createStudioAudio(initialEnabled = true) {
  let enabled = Boolean(initialEnabled);
  let pausedByBg = false;
  let bgm = null;
  const sfxPool = {};

  function ensureBgm() {
    if (!bgm) {
      bgm = createPlayer('assets/audio/ambience.mp3', { loop: true, volume: 0.42 });
    }
    return bgm;
  }

  function playSfx(name) {
    if (!enabled || pausedByBg) return;
    const src = SFX_SRC[name] || SFX_SRC.click;
    if (!sfxPool[name]) {
      sfxPool[name] = createPlayer(src, { loop: false, volume: 0.72 });
    }
    sfxPool[name].play();
  }

  return {
    isEnabled() {
      return enabled;
    },
    startIfEnabled() {
      if (enabled && !pausedByBg) {
        ensureBgm().play();
      }
    },
    toggle() {
      enabled = !enabled;
      if (enabled) {
        pausedByBg = false;
        ensureBgm().play();
        playSfx('lights');
      } else if (bgm) {
        bgm.pause();
      }
      return enabled;
    },
    onBackground() {
      pausedByBg = true;
      if (bgm) bgm.pause();
    },
    onForeground() {
      pausedByBg = false;
      if (enabled && bgm) bgm.play();
    },
    playPlace(category) {
      if (category === 'topper') playSfx('topper');
      else if (category === 'ball') playSfx('ball');
      else if (category === 'floor') playSfx('floor');
      else playSfx('hanging');
    },
    playLights() {
      playSfx('lights');
    },
    playSoftClick() {
      playSfx('click');
    },
  };
}

module.exports = { createStudioAudio };
