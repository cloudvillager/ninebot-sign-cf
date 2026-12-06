# ninebot-sign-cf · 九号出行自动签到

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/cloudvillager/ninebot-sign-cf)

基于 [waistu/Ninebot](https://github.com/waistu/Ninebot)（原项目基于 [wan-kong/ninebot-sign](https://github.com/wan-kong/ninebot-sign)）重构的 **Cloudflare Workers + KV** 极简单账号自动签到工具：零第三方运行时依赖，免费托管，内置响应式**月度签到日历**、**AES-GCM 加密凭证热更新**与 **Gotify 分级推送**。

---

## 界面展示

![界面展示](docs/images/dashboard.png)

![历史签到](docs/images/history-calendar.png)

![定时设置](docs/images/schedule-settings.png)

---

## 功能特性

- **零依赖原生 Workers 运行时**：移除 `axios`、`moment`、`dotenv`，完全使用标准 Web API（`fetch` + `AbortSignal.timeout` + `Web Crypto`），Cloudflare 免费额度即可长期稳定运行。
- **前台可视化定时与随机浮动设置**：
  - 底层采用每 5 分钟低功耗心跳检查（`*/5 * * * *`），点击仪表盘上的**「自动签到」**卡片即可随时开启/暂停自动签到、选择北京时间开始时间（5 分钟一档）及**随机向后浮动时间**（`0 ~ 180` 分钟，例如设置 `07:00` 浮动 `30` 分钟则每天在 `07:00 ~ 07:30` 内随机签到），保存后立即生效，无需修改代码或重新部署。
  - 内置防重复与防失败刷屏机制，绝不会在已签到或 Token 过期时重复打扰。
- **清爽月度签到日历**：
  - 按**北京时间（UTC+8）**精确记录每日签到状态（已签到 / 失败过期），避免凌晨跨日错位。
  - 支持自动与一键批量**同步九号官方历史签到日历**（`v2/calendar?signDate=YYYY-MM`，单次并发拉取近一年共 13 个自然月并持久化到 KV，绝不覆盖已有脚本日志）。
  - 展示连续签到天数、跨月累计已签天数、7 天盲盒周期倒计时与最近一次执行记录，点击任意日期可查看详细日志。
- **凭证安全存储与热更新**：
  - 既可通过 Cloudflare Secrets 配置，也可登录面板点击**「🔑 更新凭证」**直接粘贴新 Token 并立即签到验证（写入 KV 前自动使用 Web Crypto `AES-GCM` 加密，前端永远只展示脱敏片段）。
  - 面板采用 `ADMIN_PASSWORD` 登录保护，使用 `SHA-256 + timingSafeEqual` 校验、HMAC 签名 `HttpOnly` Cookie，并内置登录防爆破限流（15 分钟内连续错 5 次锁定）。
  - 预留 `POST /api/token` 鉴权接口，可配合 **iOS 快捷指令**或抓包脚本一键同步新 Token。
- **Gotify 分级推送（支持前台加密配置）**：
  - 点击仪表盘上的**「Gotify 推送」**卡片即可在线开启/关闭推送、配置服务器地址与 App Token（AES-GCM 加密存入 KV，绝不暴露明文）、切换推送模式和优先级，并在弹窗内一键发送测试通知；同样兼容 Cloudflare Secrets 兜底。
  - 通过请求头 `X-Gotify-Key` 认证发送 Markdown 战报，支持 `all`（每次都推）或 `fail_only`（仅失败/Token 过期告警）。

---

## 快速部署

### 方式一：一键部署到 Cloudflare（推荐，零本地环境）

1. 点击页面顶部的 **Deploy to Cloudflare** 按钮（或 Fork 本仓库后在 Cloudflare Dashboard → **Workers & Pages** → **Create** → 连接你的 GitHub 仓库）。
2. Cloudflare 会自动创建 Worker、绑定 `SIGN_KV` 命名空间并启用心跳定时触发器（默认北京时间 `08:00` 自动签到，部署后可直接在网页「⏰ 定时设置」中随时修改）。
3. 进入 Cloudflare Dashboard → 你的 Worker → **Settings → Variables and Secrets**，添加以下 **Secret（勾选 Encrypt）**：
   - `ADMIN_PASSWORD`（必填）：日历面板登录密码
   - `GOTIFY_URL`（可选）：Gotify 服务地址，例如 `https://gotify.example.com`
   - `GOTIFY_TOKEN`（可选）：Gotify 应用 Token
   - 九号凭证可在此通过 `NINEBOT_APP_ID` + `NINEBOT_AUTHORIZATION` 配置，也可以留空，部署后直接登录网页点击「🔑 更新凭证」加密保存。
4. 访问你的 `*.workers.dev` 网址，输入 `ADMIN_PASSWORD` 登录，即可在网页中直接点击「🔑 更新凭证」以及「自动签到」「Gotify 推送」卡片完成全部配置并测试验证。

### 方式二：本地 Wrangler CLI 部署

```bash
# 1. 安装开发依赖
npm install

# 2. 登录 Cloudflare
npx wrangler login

# 3. 创建 KV 命名空间，并将返回的 id 填入 wrangler.jsonc 的 kv_namespaces[0].id
npx wrangler kv namespace create SIGN_KV

# 4. 配置加密 Secrets（不会写入代码仓库）
npx wrangler secret put ADMIN_PASSWORD
npx wrangler secret put GOTIFY_URL
npx wrangler secret put GOTIFY_TOKEN
# 可选：也可部署后在网页端点击「更新凭证」填写
npx wrangler secret put NINEBOT_APP_ID
npx wrangler secret put NINEBOT_AUTHORIZATION

# 5. 部署上线
npm run deploy
```

### 本地调试

```bash
cp .dev.vars.example .dev.vars
# 编辑 .dev.vars 填入测试用密码与凭证（已被 .gitignore 忽略）
npm run dev
```

打开 `http://localhost:8787` 即可本地预览与实测。

---

## 环境变量说明

### 1. 加密 Secrets（通过 Cloudflare 后台或 `wrangler secret put` 配置）

| 变量名 | 必填 | 说明 |
| :--- | :---: | :--- |
| `ADMIN_PASSWORD` | ✅ | 面板登录密码与快捷 API 鉴权密码；未配置时系统拒绝访问面板 |
| `ENCRYPTION_KEY` | ❌ | 独立的 KV 凭证加密密钥（不填则默认基于 `ADMIN_PASSWORD` 派生） |
| `NINEBOT_APP_ID` | ❌ | 抓包请求头中的 `X-App-Id`（也可在网页面板填写；兼容旧版变量名 `NINEBOT_DEVICE_ID`） |
| `NINEBOT_AUTHORIZATION` | ❌ | 抓包请求头中的 `Authorization`（原样复制即可） |
| `GOTIFY_URL` | ❌ | Gotify 服务器地址，例如 `https://gotify.example.com` |
| `GOTIFY_TOKEN` | ❌ | Gotify 应用 Token（通过 `X-Gotify-Key` 请求头发送） |

### 2. 普通配置 Vars（在 `wrangler.jsonc` 或 Cloudflare Variables 中配置）

| 变量名 | 默认值 | 说明 |
| :--- | :--- | :--- |
| `GOTIFY_NOTIFY_MODE` | `all` | `all`（每次签到都推送）或 `fail_only`（仅失败/过期时告警） |
| `GOTIFY_PRIORITY_SUCCESS` | `4` | 签到成功时的 Gotify 消息优先级 |
| `GOTIFY_PRIORITY_FAIL` | `8` | 签到失败/Token 过期时的 Gotify 消息优先级 |
| `APP_TITLE` | `九号出行自动签到` | 网页标题与面板名称 |

---

## 如何抓包获取 `X-App-Id` 和 `Authorization`

> 本脚本**复用**你手机九号出行 APP 的登录态，**不会顶号下线**。只要不在 APP 内手动退出登录，Token 通常可稳定使用较长时间。

1. 在手机安装抓包工具（如 iOS 端的 Stream / Surge / Loon / Quantumult X）并信任 HTTPS CA 证书。
2. 开启抓包后，打开九号出行 APP 进入**签到页面**，再停止抓包。
3. 在抓包记录中搜索 `api/user-sign/v2/status` 或 `api/user-sign/v2/sign`，查看请求的 **请求头（Headers）**：
   - `Authorization`：请求头中的授权令牌（原样复制即可）
   - `X-App-Id`：请求头中的应用/设备标识（新版九号出行 APP 已将原 `device_id` 变更为 `X-App-Id`，用途相同）

---

## 进阶：通过 iOS 快捷指令 / 脚本一键同步新 Token

当 Token 过期时，除了在日历网页里点「🔑 更新凭证」手动粘贴，也可以直接调用以下接口自动同步并触发签到验证：

```bash
curl -X POST "https://你的域名.workers.dev/api/token" \
  -H "Authorization: Bearer 你的ADMIN_PASSWORD" \
  -H "Content-Type: application/json" \
  -d '{
    "authorization": "原样粘贴新抓到的Token",
    "runSign": true
  }'
```

- 如果 `X-App-Id` 也发生了变化，可在 JSON 中一并传入 `"appId": "新的X-App-Id"`。

---

## 致谢与免责声明

- 签到接口与原始思路来自 [waistu/Ninebot](https://github.com/waistu/Ninebot) 与 [wan-kong/ninebot-sign](https://github.com/wan-kong/ninebot-sign)。
- 项目界面展示的九号品牌图标版权归原厂商所有，仅用于个人学习与展示。
- 本项目仅供个人学习 Cloudflare Workers 与自动化实践使用，请勿用于任何商业或违规用途。使用本项目产生的任何后果由使用者自行承担。
