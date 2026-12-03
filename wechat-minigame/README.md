# 雪夜圣诞树 3D · 微信小游戏工程

本目录为可直接导入 **微信开发者工具** 预览、真机调试与上传提审的独立 3D 微信小游戏包（单主包约 **1.7 MB**，远低于微信 4 MB 主包限制，零外部 CDN、零 WASM、零 HTML/CSS DOM 依赖）。

## 已完成的微信小游戏专项适配

- **全无 DOM 适配层（`src/wx-adapter.js`）**：严格遵守微信主屏 `wx.createCanvas()` 仅首次调用的规范；优先使用新版 `wx.getWindowInfo()` + `wx.getDeviceInfo()` + `wx.getAppBaseInfo()`（避免 `getSystemInfoSync` 废弃警告）；自动兼容老机型 Canvas2D `roundRect` / `setLineDash`。
- **28 款 3D 饰品全程序化（0 GLB / 0 WASM）**：28 款饰品 + 3 款立体针叶树 + 3 大 3D 场景离线秒开。
- **微信原生分享裂变（`src/wechat-sdk.js`）**：
  - 同时接入 **转发给好友**（`wx.onShareAppMessage` / `wx.shareAppMessage`）与 **分享到朋友圈**（`wx.onShareTimeline`）；
  - 转发时自动截取当前 3D 圣诞树实时画面作为封面，并携带压缩分享码 `query: 'share=...'`，好友点开即可 360° 欣赏或二创。
- **拍照贺卡存相册**：合成 1080×1440 酒红鎏金节日贺卡，提供 10 条精选祝福语切换（无自由文本输入，规避 UGC 敏感词审核后端门槛），按规范请求 `scope.writePhotosAlbum` 并调用 `wx.saveImageToPhotosAlbum`。
- **微信原生音频**：使用 `wx.createInnerAudioContext()` 并开启 `obeyMuteSwitch: true`（遵循 iOS 静音键），切后台自动暂停。
- **合规与安全区**：自动避让微信右上角胶囊与底部安全区；启动页内置《健康游戏忠告》与 `8+` 适龄提示；全程去除其他平台字样，避免审核驳回。
- **激励视频广告预留**：在 `src/wechat-sdk.js` 顶部 `REWARDED_AD_UNIT_ID` 填入微信流量主广告位 ID 即可开通 IAA 变现。

## 导入微信开发者工具步骤

1. 打开 **微信开发者工具** → 选择「小游戏」→ 导入项目，目录选择本目录 `wechat-minigame/`。
2. 填入你在微信公众平台注册的小游戏 AppID（或先用测试号预览，上传前替换 `project.config.json` 里的 `appid`）。
3. 点击**编译**并扫码在 iOS / Android 真机微信中实测：
   - 单指 360° 旋转、双指缩放、挂饰放置/移动/移除
   - 转发给好友 & 分享到朋友圈，验证对方点开能还原同一棵 3D 圣诞树
   - 拍照贺卡授权并保存到手机相册
4. 点击右上角**上传**，前往微信公众平台提交审核（同样需完成微信侧小程序/小游戏 ICP 备案 + 软著/电子版权资质）。
