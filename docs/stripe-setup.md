# Stripe 收款上线部署指南（方案 A：Cloudflare Worker 直连 Stripe）

当前仓库的 [worker/index.js](../worker/index.js) 已完整实现原生 Stripe Checkout（支持信用卡 / Apple Pay / Google Pay / Link）、HMAC-SHA256 Webhook 验签、回跳主动查单兜底、iframe 新标签页自动轮询解锁以及免账号邮箱找回。

---

## 1. 应用 D1 数据库迁移

```bash
npx wrangler d1 migrations apply christmas-world-tree --remote
```

本地测试可用：
```bash
npx wrangler d1 migrations apply christmas-world-tree --local
```

---

## 2. 在 Stripe Dashboard 获取密钥与配置 Webhook

1. **获取 API Key**
   * 打开 Stripe Dashboard → **Developers → API keys**
   * 测试阶段先开启右上角 **Test mode**，复制 `Secret key`（`sk_test_...`）；验证通过后切回 Live 模式复制 `sk_live_...`。
2. **配置 Webhook**
   * 打开 **Developers → Webhooks → Add endpoint**
   * **Endpoint URL**：`https://play.decomytree.christmas/api/webhooks/payment`
   * **Select events**：勾选
     * `checkout.session.completed`
     * `checkout.session.async_payment_succeeded`
   * 创建后点击 **Signing secret → Reveal**，复制 `whsec_...`。
3. **防拒付账单名（强烈建议）**
   * 打开 **Settings → Business settings → Public details**
   * 将 **Statement descriptor** 设为 `DECOMYTREE.CHRISTMAS`，避免用户忘记消费而触发拒付（Chargeback）。
4. **合规页面链接**
   * 本仓库已内置双语合规页，上线后可直接提交给 Stripe 审核：
     * 定价与订单找回：`https://play.decomytree.christmas/pricing/`
     * 退款政策：`https://play.decomytree.christmas/refund-policy/`
     * 隐私政策：`https://play.decomytree.christmas/privacy/`
   * 记得将 `refund-policy/index.html` 与 `privacy/index.html` 中的客服邮箱换成你实际能收信的邮箱。
5. **Stripe Managed Payments（自动全球税务）**
   * [worker/index.js](../worker/index.js) 已默认附带数字商品税码 `txcd_10000000`（General Electronically Supplied Services），原生兼容 Stripe Managed Payments；如需覆盖，可设置环境变量 `STRIPE_TAX_CODE`。

---

## 3. 写入 Cloudflare Worker Secrets 并部署

```bash
npx wrangler secret put STRIPE_SECRET_KEY
# 粘贴 sk_test_... (上线换 sk_live_...)

npx wrangler secret put STRIPE_WEBHOOK_SECRET
# 粘贴 whsec_...

npx wrangler deploy
```

> 可选：如需自定义 12 月 25 日解锁时间（例如测试拆封效果），可设置环境变量 `UNLOCK_AT`（毫秒时间戳）。

---

## 4. Test Mode 验收清单

1. 打开 `https://decomytree.christmas/gift/`，填好收礼人名字与祝福语，点击「生成我的 3D 礼盒预览」。
2. 点击右侧「立即解锁」→ 跳转至 Stripe Checkout（若在 iframe 内打开，会自动新开标签页并在原页每 3 秒轮询）。
3. 使用 Stripe 测试卡号 `4242 4242 4242 4242`（任意未来有效期与 3 位 CVC）完成支付。
4. 确认自动跳回礼盒页并解锁「导出 1080p 无水印 3D 视频」与「保存 4K 纪念图」。
5. 打开 `https://decomytree.christmas/pricing/`，输入刚在 Stripe 结账页填写的邮箱，确认「找回我的订单」能查出已购 3D 礼盒链接。
6. 确认无误后，将两个 Secret 替换为 Live 模式密钥即可正式收款！
