/**
 * 微信小游戏平台能力统一封装：
 * 1. 安全区 & 微信胶囊避让（基于新版 wx.getWindowInfo / wx.getDeviceInfo / wx.getMenuButtonBoundingClientRect）
 * 2. 微信好友转发 & 分享到朋友圈（携带实时 3D 封面截图与 360° 树分享码 query）
 * 3. 拍照贺卡保存至系统相册（canvas.toTempFilePath / wx.authorize / wx.saveImageToPhotosAlbum）
 * 4. 本地存档（wx.getStorageSync / wx.setStorageSync）
 * 5. 激励视频广告预留接口（wx.createRewardedVideoAd，填入 adUnitId 即可开通微信流量主 IAA）
 * 6. 触觉轻震动、音频静音键遵循 & 前后台生命周期
 */
const { isWechat, getScreenMetrics, readWindowAndDevice } = require('./wx-adapter.js');

// 如需开通微信流量主激励视频广告（IAA），创建广告位后将 adUnitId 填入此处
const REWARDED_AD_UNIT_ID = '';

function getSafeLayout() {
  const { width, height, pixelRatio } = getScreenMetrics();
  let topInset = 44;
  let bottomInset = 24;
  let capsuleLeft = width - 98;
  let capsuleBottom = 78;
  let platform = 'devtools';
  let benchmarkLevel = 30;

  if (isWechat) {
    try {
      const sys = readWindowAndDevice();
      platform = sys.platform || 'mobile';
      if (typeof sys.benchmarkLevel === 'number') benchmarkLevel = sys.benchmarkLevel;
      const safe = sys.safeArea || {};
      topInset = Math.max(sys.statusBarHeight || 28, safe.top || 28);
      if (safe.bottom && safe.bottom < height) {
        bottomInset = Math.max(16, height - safe.bottom);
      } else {
        bottomInset = platform === 'ios' && height >= 800 ? 28 : 14;
      }
      if (typeof wx.getMenuButtonBoundingClientRect === 'function') {
        const rect = wx.getMenuButtonBoundingClientRect();
        if (rect && rect.left > 0) {
          capsuleLeft = rect.left;
          capsuleBottom = rect.bottom;
          topInset = Math.max(topInset, rect.top);
        }
      }
    } catch {}
  }

  let qualityTier = 'high';
  if (isWechat && platform === 'android' && benchmarkLevel > 0 && benchmarkLevel < 15) {
    qualityTier = 'low';
  } else if (isWechat && platform === 'android' && benchmarkLevel > 0 && benchmarkLevel < 28) {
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
    if (isWechat) {
      const val = wx.getStorageSync(key);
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
    if (isWechat) {
      wx.setStorageSync(key, serialized);
    } else {
      localStorage.setItem(key, serialized);
    }
    return true;
  } catch {
    return false;
  }
}

function showToast(title, icon = 'none') {
  if (isWechat && typeof wx.showToast === 'function') {
    wx.showToast({ title: String(title).slice(0, 28), icon, duration: 2000 });
  }
}

function vibrate(type = 'light') {
  if (isWechat && typeof wx.vibrateShort === 'function') {
    try { wx.vibrateShort({ type }); } catch {}
  }
}

function captureCanvasTempFile(canvas) {
  if (!isWechat || !canvas) return '';
  try {
    if (typeof canvas.toTempFilePathSync === 'function') {
      return canvas.toTempFilePathSync({
        fileType: 'jpg',
        quality: 0.85,
      }) || '';
    }
  } catch {}
  return '';
}

function createWechatSDK({ onShow, onHide, getSharePayload }) {
  let rewardedAd = null;

  // 1. 开启微信右上角转发菜单（同时支持“转发给朋友”与“分享到朋友圈”）
  if (isWechat) {
    try {
      if (typeof wx.setInnerAudioOption === 'function') {
        wx.setInnerAudioOption({ obeyMuteSwitch: true });
      }
    } catch {}

    try {
      if (typeof wx.showShareMenu === 'function') {
        wx.showShareMenu({
          withShareTicket: true,
          menus: ['shareAppMessage', 'shareTimeline'],
        });
      }
    } catch {}

    if (typeof wx.onShareAppMessage === 'function') {
      wx.onShareAppMessage(() => {
        const payload = getSharePayload ? getSharePayload() : {};
        return {
          title: payload.title || '我亲手装扮了一棵 3D 圣诞树，快来 360° 看看 ✨',
          query: payload.query || '',
          imageUrl: payload.imageUrl || '',
        };
      });
    }

    if (typeof wx.onShareTimeline === 'function') {
      wx.onShareTimeline(() => {
        const payload = getSharePayload ? getSharePayload() : {};
        return {
          title: payload.title || '我亲手装扮了一棵 3D 圣诞树，点击 360° 欣赏 ✨',
          query: payload.query || '',
          imageUrl: payload.imageUrl || '',
        };
      });
    }
  }

  function shareTreeCard(snapshotCanvas) {
    const payload = getSharePayload ? getSharePayload() : {};
    const imageUrl = payload.imageUrl || captureCanvasTempFile(snapshotCanvas);
    if (!isWechat || typeof wx.shareAppMessage !== 'function') {
      showToast('已生成微信 360° 分享卡片（真机可发给好友）');
      return Promise.resolve(true);
    }
    try {
      wx.shareAppMessage({
        title: payload.title || '来看看我装扮的 3D 圣诞树 ✨',
        query: payload.query || '',
        imageUrl,
      });
      return Promise.resolve(true);
    } catch {
      return Promise.resolve(false);
    }
  }

  // 2. 保存 2D Canvas 贺卡到手机相册
  function saveCanvasToAlbum(cardCanvas) {
    return new Promise((resolve) => {
      if (!isWechat) {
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
          wx.saveImageToPhotosAlbum({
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

      wx.authorize({
        scope: 'scope.writePhotosAlbum',
        success: doSave,
        fail() {
          wx.showModal({
            title: '需要相册权限',
            content: '保存节日贺卡需要写入系统相册权限，是否前往设置开启？',
            confirmText: '去设置',
            success(res) {
              if (res.confirm) {
                wx.openSetting({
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

  // 3. 激励视频广告（未配置 adUnitId 时默认免广告通过，填入流量主广告位 ID 后生效）
  function showRewardedAd() {
    if (!isWechat || !REWARDED_AD_UNIT_ID || typeof wx.createRewardedVideoAd !== 'function') {
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      try {
        if (!rewardedAd) {
          rewardedAd = wx.createRewardedVideoAd({ adUnitId: REWARDED_AD_UNIT_ID });
        }
        const onClose = (res) => {
          rewardedAd.offClose(onClose);
          resolve(Boolean(!res || res.isEnded));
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

  // 4. 启动参数 & 前后台生命周期
  let launchOptions = {};
  if (isWechat && typeof wx.getLaunchOptionsSync === 'function') {
    try {
      launchOptions = wx.getLaunchOptionsSync() || {};
    } catch {}
  }

  if (isWechat) {
    if (typeof wx.onShow === 'function') {
      wx.onShow((opts) => {
        if (onShow) onShow({ options: opts || {} });
      });
    }
    if (typeof wx.onHide === 'function') {
      wx.onHide(() => {
        if (onHide) onHide();
      });
    }
  } else if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (onHide) onHide();
      } else if (onShow) {
        onShow({ options: {} });
      }
    });
  }

  return {
    isWechat,
    launchOptions,
    shareTreeCard,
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
  createWechatSDK,
  showToast,
  vibrate,
};
