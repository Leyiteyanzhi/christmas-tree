/**
 * 抖音小游戏平台能力统一封装：
 * 1. 安全区 & 胶囊避让（getSafeLayout）
 * 2. 侧边栏复访必接能力（checkScene / navigateToScene / onShow 场景值判定）
 * 3. 好友分享与 360° 树方案互访（showShareMenu / onShareAppMessage / shareAppMessage）
 * 4. 游戏录屏发抖音（getGameRecorderManager）
 * 5. 拍照贺卡保存至系统相册（canvas.toTempFilePath / authorize / saveImageToPhotosAlbum）
 * 6. 本地存档（getStorageSync / setStorageSync）
 * 7. 激励视频广告预留接口（填写 adUnitId 即可开通 IAA 变现）
 * 8. 触觉轻震动 & 前后台生命周期
 */
const { isDouyin, getScreenMetrics } = require('./tt-adapter.js');

// 如需开通激励视频广告（IAA），在抖音开放平台流量主后台创建广告位后填入下方 ID 即可
const REWARDED_AD_UNIT_ID = '';

function getSafeLayout() {
  const { width, height, pixelRatio } = getScreenMetrics();
  let topInset = 44;
  let bottomInset = 24;
  let capsuleLeft = width - 98;
  let capsuleBottom = 78;
  let platform = 'devtools';
  let benchmarkLevel = 30;

  if (isDouyin) {
    try {
      const sys = tt.getSystemInfoSync();
      platform = sys.platform || 'mobile';
      if (typeof sys.benchmarkLevel === 'number') benchmarkLevel = sys.benchmarkLevel;
      const safe = sys.safeArea || {};
      topInset = Math.max(sys.statusBarHeight || 28, safe.top || 28);
      if (safe.bottom && safe.bottom < height) {
        bottomInset = Math.max(16, height - safe.bottom);
      } else {
        bottomInset = platform === 'ios' && height >= 800 ? 28 : 14;
      }
      if (typeof tt.getMenuButtonBoundingClientRect === 'function') {
        const rect = tt.getMenuButtonBoundingClientRect();
        if (rect && rect.left > 0) {
          capsuleLeft = rect.left;
          capsuleBottom = rect.bottom;
          topInset = Math.max(topInset, rect.top);
        }
      }
    } catch {}
  }

  // 根据性能等级决定 3D 渲染档位：'high' | 'medium' | 'low'
  let qualityTier = 'high';
  if (isDouyin && platform === 'android' && benchmarkLevel > 0 && benchmarkLevel < 15) {
    qualityTier = 'low';
  } else if (isDouyin && platform === 'android' && benchmarkLevel > 0 && benchmarkLevel < 28) {
    qualityTier = 'medium';
  }

  return {
    width,
    height,
    pixelRatio,
    topInset,
    bottomInset,
    capsuleLeft,
    capsuleBottom,
    platform,
    qualityTier,
  };
}

function getStorage(key) {
  try {
    if (isDouyin) {
      const val = tt.getStorageSync(key);
      if (!val) return null;
      return typeof val === 'string' ? JSON.parse(val) : val;
    }
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function setStorage(key, value) {
  try {
    const serialized = JSON.stringify(value);
    if (isDouyin) {
      tt.setStorageSync(key, serialized);
    } else {
      localStorage.setItem(key, serialized);
    }
    return true;
  } catch {
    return false;
  }
}

function showToast(title, icon = 'none') {
  if (isDouyin && typeof tt.showToast === 'function') {
    tt.showToast({ title: String(title).slice(0, 28), icon, duration: 2000 });
  }
}

function vibrate(type = 'light') {
  if (isDouyin && typeof tt.vibrateShort === 'function') {
    try { tt.vibrateShort({ type }); } catch {}
  }
}

/**
 * 判定启动参数是否来自抖音首页侧边栏复访
 */
function isSidebarLaunch(options) {
  if (!options) return false;
  return (
    options.launch_from === 'homepage' &&
    options.location === 'sidebar_card'
  ) || options.scene === '021036' || options.scene === '101036';
}

function createDouyinSDK({ onShow, onHide, getSharePayload, onRecorderState }) {
  let sidebarSupported = false;
  let fromSidebar = false;
  let recorder = null;
  let isRecording = false;
  let recordStartTime = 0;
  let lastVideoPath = '';
  let rewardedAd = null;

  // 1. 检测宿主是否支持侧边栏复访能力（抖音小游戏必接）
  function checkSidebar() {
    return new Promise((resolve) => {
      if (!isDouyin || typeof tt.checkScene !== 'function') {
        // 本地浏览器模拟支持，便于验收弹窗与流程
        sidebarSupported = !isDouyin;
        resolve(sidebarSupported);
        return;
      }
      tt.checkScene({
        scene: 'sidebar',
        success(res) {
          sidebarSupported = Boolean(res && res.isExist);
          resolve(sidebarSupported);
        },
        fail() {
          sidebarSupported = false;
          resolve(false);
        },
      });
    });
  }

  function navigateToSidebar() {
    return new Promise((resolve) => {
      if (!isDouyin || typeof tt.navigateToScene !== 'function') {
        // 本地预览模拟回访
        fromSidebar = true;
        resolve(true);
        return;
      }
      tt.navigateToScene({
        scene: 'sidebar',
        success() { resolve(true); },
        fail(err) {
          console.warn('navigateToScene fail:', err);
          showToast('请在抖音首页左上角进入侧边栏');
          resolve(false);
        },
      });
    });
  }

  // 2. 初始化右上角分享菜单 & 分享回调
  if (isDouyin) {
    try {
      tt.showShareMenu({ menus: ['share', 'record'] });
    } catch {}
    if (typeof tt.onShareAppMessage === 'function') {
      tt.onShareAppMessage(() => {
        const payload = getSharePayload ? getSharePayload() : {};
        return {
          title: payload.title || '我亲手装扮了一棵 3D 圣诞树，快来 360° 看看！',
          desc: payload.desc || '3D 雪夜木屋圣诞树，支持自由装扮与贺卡制作',
          query: payload.query || '',
        };
      });
    }
  }

  function shareTreeCard() {
    const payload = getSharePayload ? getSharePayload() : {};
    if (!isDouyin || typeof tt.shareAppMessage !== 'function') {
      showToast('已生成 360° 分享卡片（真机可发给抖音好友）');
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      tt.shareAppMessage({
        channel: '',
        title: payload.title || '来看看我装扮的 3D 圣诞树 ✨',
        desc: payload.desc || '点开即可 360° 观赏，还能在我的基础上继续二创！',
        query: payload.query || '',
        success() {
          showToast('分享成功', 'success');
          resolve(true);
        },
        fail() {
          resolve(false);
        },
      });
    });
  }

  // 3. 录屏管理器（一键录屏 360° 圣诞树发抖音）
  if (isDouyin && typeof tt.getGameRecorderManager === 'function') {
    try {
      recorder = tt.getGameRecorderManager();
      recorder.onStart(() => {
        isRecording = true;
        recordStartTime = Date.now();
        lastVideoPath = '';
        if (onRecorderState) onRecorderState({ recording: true, videoPath: '' });
      });
      recorder.onStop((res) => {
        isRecording = false;
        const duration = Date.now() - recordStartTime;
        lastVideoPath = (res && res.videoPath) || '';
        if (onRecorderState) {
          onRecorderState({
            recording: false,
            videoPath: duration >= 3000 ? lastVideoPath : '',
            tooShort: duration < 3000,
          });
        }
      });
      recorder.onError((err) => {
        console.warn('GameRecorder error:', err);
        isRecording = false;
        if (onRecorderState) onRecorderState({ recording: false, videoPath: '', error: true });
      });
    } catch {}
  }

  function startRecording(durationSec = 15) {
    if (!recorder) {
      isRecording = true;
      recordStartTime = Date.now();
      if (onRecorderState) onRecorderState({ recording: true, videoPath: '' });
      return true;
    }
    try {
      recorder.start({ duration: durationSec });
      return true;
    } catch {
      return false;
    }
  }

  function stopRecording() {
    if (!recorder) {
      isRecording = false;
      if (onRecorderState) onRecorderState({ recording: false, videoPath: 'preview-mock' });
      return;
    }
    try {
      recorder.stop();
    } catch {}
  }

  function shareRecordedVideo(videoPath) {
    const path = videoPath || lastVideoPath;
    if (!isDouyin || typeof tt.shareAppMessage !== 'function') {
      showToast('已录制 360° 环绕视频（真机可一键发抖音）');
      return Promise.resolve(true);
    }
    if (!path) {
      showToast('录屏时长需满 3 秒，请重新录制');
      return Promise.resolve(false);
    }
    const payload = getSharePayload ? getSharePayload() : {};
    return new Promise((resolve) => {
      tt.shareAppMessage({
        channel: 'video',
        title: payload.title || '我的 3D 圣诞树点亮啦 ✨ #3D圣诞树 #圣诞快乐',
        extra: {
          videoPath: path,
          videoTopics: ['3D圣诞树', '圣诞快乐', '手工装扮'],
        },
        success() {
          showToast('发布成功', 'success');
          resolve(true);
        },
        fail() {
          resolve(false);
        },
      });
    });
  }

  // 4. 保存 2D Canvas 贺卡到手机相册
  function saveCanvasToAlbum(cardCanvas) {
    return new Promise((resolve) => {
      if (!isDouyin) {
        try {
          const url = cardCanvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = url;
          a.download = 'christmas-tree-card.png';
          a.click();
          resolve({ ok: true, message: '已导出节日贺卡图片' });
        } catch {
          resolve({ ok: false, message: '导出图片失败' });
        }
        return;
      }

      const doSave = () => {
        const exportTemp = (cb) => {
          if (typeof cardCanvas.toTempFilePath === 'function') {
            cardCanvas.toTempFilePath({
              fileType: 'png',
              quality: 1,
              success: (res) => cb(null, res.tempFilePath),
              fail: (err) => cb(err),
            });
          } else if (typeof cardCanvas.toTempFilePathSync === 'function') {
            try {
              cb(null, cardCanvas.toTempFilePathSync({ fileType: 'png', quality: 1 }));
            } catch (err) {
              cb(err);
            }
          } else {
            cb(new Error('toTempFilePath unavailable'));
          }
        };

        exportTemp((err, tempFilePath) => {
          if (err || !tempFilePath) {
            resolve({ ok: false, message: '生成图片失败，请重试' });
            return;
          }
          tt.saveImageToPhotosAlbum({
            filePath: tempFilePath,
            success() {
              showToast('已保存到手机相册', 'success');
              resolve({ ok: true, message: '贺卡已保存到手机相册' });
            },
            fail(saveErr) {
              console.warn('saveImageToPhotosAlbum fail:', saveErr);
              resolve({ ok: false, message: '保存失败，请在设置中开启相册权限' });
            },
          });
        });
      };

      tt.authorize({
        scope: 'scope.writePhotosAlbum',
        success: doSave,
        fail() {
          tt.showModal({
            title: '需要相册权限',
            content: '保存节日贺卡需要写入系统相册权限，是否前往设置开启？',
            confirmText: '去设置',
            success(res) {
              if (res.confirm) {
                tt.openSetting({
                  success(setting) {
                    if (setting.authSetting && setting.authSetting['scope.writePhotosAlbum']) {
                      doSave();
                    } else {
                      resolve({ ok: false, message: '未授权相册权限' });
                    }
                  },
                });
              } else {
                resolve({ ok: false, message: '已取消保存' });
              }
            },
          });
        },
      });
    });
  }

  // 5. 激励视频广告（未配置 adUnitId 时默认免广告直接通过，配置后生效）
  function showRewardedAd() {
    if (!isDouyin || !REWARDED_AD_UNIT_ID || typeof tt.createRewardedVideoAd !== 'function') {
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      try {
        if (!rewardedAd) {
          rewardedAd = tt.createRewardedVideoAd({ adUnitId: REWARDED_AD_UNIT_ID });
        }
        const onClose = (res) => {
          rewardedAd.offClose(onClose);
          resolve(Boolean(res && res.isEnded));
        };
        rewardedAd.onClose(onClose);
        rewardedAd.show().catch(() => {
          rewardedAd.load().then(() => rewardedAd.show()).catch(() => {
            rewardedAd.offClose(onClose);
            resolve(false);
          });
        });
      } catch {
        resolve(false);
      }
    });
  }

  // 6. 读取启动参数 & 绑定前后台生命周期
  let launchOptions = {};
  if (isDouyin && typeof tt.getLaunchOptionsSync === 'function') {
    try {
      launchOptions = tt.getLaunchOptionsSync() || {};
      if (isSidebarLaunch(launchOptions)) fromSidebar = true;
    } catch {}
  }

  if (isDouyin) {
    if (typeof tt.onShow === 'function') {
      tt.onShow((opts) => {
        if (isSidebarLaunch(opts)) fromSidebar = true;
        if (onShow) onShow({ options: opts || {}, fromSidebar });
      });
    }
    if (typeof tt.onHide === 'function') {
      tt.onHide(() => {
        if (isRecording) stopRecording();
        if (onHide) onHide();
      });
    }
  } else if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (onHide) onHide();
      } else if (onShow) {
        onShow({ options: {}, fromSidebar });
      }
    });
  }

  return {
    isDouyin,
    launchOptions,
    checkSidebar,
    navigateToSidebar,
    isSidebarSupported: () => sidebarSupported,
    isFromSidebar: () => fromSidebar,
    shareTreeCard,
    startRecording,
    stopRecording,
    shareRecordedVideo,
    isRecording: () => isRecording,
    getRecordElapsedSec: () => (isRecording ? Math.floor((Date.now() - recordStartTime) / 1000) : 0),
    saveCanvasToAlbum,
    showRewardedAd,
    showToast,
    vibrate,
  };
}

module.exports = {
  getSafeLayout,
  getStorage,
  setStorage,
  createDouyinSDK,
  showToast,
  vibrate,
};
