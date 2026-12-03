# 雪夜圣诞树 3D · 抖音小游戏工程

本目录为可直接导入 **抖音开发者工具（ByteDance IDE）** 预览、真机调试与上传提审的独立 3D 抖音小游戏包（单主包约 **1.5 MB**，远低于 4MB 限额，零外部 CDN、零 WASM、零 HTML/CSS DOM 依赖）。

## 已完成的上架适配

- **全无 DOM 架构**：`game.js` + `src/tt-adapter.js` 完整适配 Three.js r180，主画布渲染 3D 场景，独立离屏 2D Canvas 渲染竖屏移动端 HUD（自动避让状态栏、右上角抖音胶囊与底部安全区）。
- **28 款 3D 饰品全程序化（0 GLB / 0 WASM）**：摆脱 `MeshoptDecoder` WASM 与 `GLTFLoader` 网络加载坑，28 款饰品 + 3 款立体针叶树 + 3 大 3D 场景全部离线秒开。
- **抖音原生音频**：使用 `tt.createInnerAudioContext()` 播放预合成 MP3 氛围音乐与 6 种清脆音效，前后台切换自动暂停与恢复。
- **抖音必接与流量能力（`src/douyin-sdk.js`）**：
  - **侧边栏复访闭环（机审必接）**：`tt.checkScene` + `tt.navigateToScene` + `tt.onShow` 场景值识别 + 侧边栏福利弹窗领取「限定星愿祝福语」。
  - **好友 360° 互访**：`tt.shareAppMessage` 携带压缩分享码 `query: 'share=...'`，好友点开即可 360° 观赏你的圣诞树并二创。
  - **一键录屏发抖音**：`tt.getGameRecorderManager` 自动开启 360° 环绕录屏，满 3 秒一键发布短视频。
  - **拍照贺卡存相册**：离屏合成 1080×1440 酒红鎏金圣诞贺卡，按规范申请 `scope.writePhotosAlbum` 并调用 `tt.saveImageToPhotosAlbum`。
  - **合规启动页与内容安全**：启动页内置《健康游戏忠告》与 `8+` 适龄提示；贺卡祝福语采用精选预设切换，避免自由文本输入带来的敏感词审核风险。
  - **激励视频广告预留**：在 `src/douyin-sdk.js` 顶部 `REWARDED_AD_UNIT_ID` 填入流量主广告位 ID 即可启用 IAA 变现。

## 导入抖音开发者工具步骤

1. 下载并登录 **抖音开发者工具**，新建/导入项目，**项目目录直接选择本目录 `douyin-minigame/`**。
2. 将 `project.config.json` 中的 `"appid": "touristappid"` 替换为你自己在抖音开放平台申请的小游戏 AppID。
3. 在开发者工具内点击**编译**预览效果，并通过**真机调试**在 iOS 与 Android 抖音 App 中验证：
   - 单指 360° 旋转 / 双指缩放 / 点选挂饰 / 拖拽移动
   - 侧边栏复访跳转与回访自动弹窗领福利
   - 录屏 3 秒以上拉起抖音发布器
   - 拍照贺卡授权并保存到系统相册
   - 分享卡片给好友，对方点开还原同一棵 3D 圣诞树
4. 点击右上角**上传**提交版本审核。
