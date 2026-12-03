/**
 * 微信小游戏原生音频管理器（基于 wx.createInnerAudioContext，遵循 iOS 静音开关与前后台自动暂停）。
 */
const { isWechat } = require('./wx-adapter.js');

const SFX_SRC = {
  ball: 'assets/audio/place-ball.mp3',
  topper: 'assets/audio/place-topper.mp3',
  floor: 'assets/audio/place-floor.mp3',
  hanging: 'assets/audio/place-hanging.mp3',
  lights: 'assets/audio/lights.mp3',
  click: 'assets/audio/click.mp3',
};

function createPlayer(src, { loop = false, volume = 0.8 } = {}) {
  if (isWechat && typeof wx.createInnerAudioContext === 'function') {
    const ctx = wx.createInnerAudioContext();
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
