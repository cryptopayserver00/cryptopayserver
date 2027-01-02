<div align="center">

[<img src="./docs/images/cryptopayserver.png" width="96" alt="CryptoPayServer logo">](https://cryptopayserver.space/)

# CryptoPayServer

**面向商户的自托管多链支付网关**

[官网](https://cryptopayserver.space) · [登录](https://cryptopayserver.space/login) · [常见问题](https://cryptopayserver.space/#faq) · [文档](https://docs.cryptopayserver.space) · [GitHub](https://github.com/cryptopayserver00/cryptopayserver) · [Telegram](https://t.me/cryptopayserver) · [Discord](https://discord.gg/JCMwAkaAdy) · [English](./README.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Contributions Welcome](https://img.shields.io/badge/Contributions-Welcome-brightgreen.svg)](#贡献指南)

</div>

**CryptoPayServer** 是一款免费、开源、可自托管的加密货币支付网关。
在你自己的基础设施上运行发票、付款请求、Pull Payments、出款、报表与多链钱包——密钥归你，数据归你，没有托管抽成。

托管站点是 [cryptopayserver.space](https://cryptopayserver.space)，文档在 [docs.cryptopayserver.space](https://docs.cryptopayserver.space)。`cryptopayserver.online` 会跳转到 `.space` 站点。

<div align="center">
  <img src="./docs/images/home.png" width="720" alt="CryptoPayServer 首页">
</div>

<div align="center">
  <img src="./docs/images/login.png" width="720" alt="CryptoPayServer 登录页">
</div>

## 为什么选择 CryptoPayServer？

- 一个后台覆盖 UTXO、EVM、Solana、TRON、TON、XRP 等结算
- 自托管钱包（助记词 / 私钥，或只收款的 Ledger / Trezor），密钥不离开你的环境
- 面向商户：发票、付款请求、拉取付款、出款、Webhook
- 隐私优先——无遥测、无内置第三方统计
- MIT 开源，便于二次开发，或嵌入自有店面

## 功能特性

### 支持的链与网络

| 类型 | 网络 |
| ---- | ---- |
| UTXO | Bitcoin（含闪电网络）、Litecoin、Bitcoin Cash |
| 账户 / 账本 | XRP、TON、Tron、Solana |
| EVM | Ethereum、BNB Smart Chain、Arbitrum、Arbitrum Nova、Avalanche、Polygon、Base、Optimism |

应用内可切换主网 / 测试网，后续会持续扩展更多网络。

### 支付能力

- **发票（Invoices）** — 固定汇率结账，二维码、过期与状态跟踪（界面或 API）
- **付款请求（Payment Requests）** — 可分享、可复用的收款页，支持部分结算
- **拉取付款（Pull Payments）** — 用于退款、分销、奖励等可领取出款
- **出款（Payouts）** — 从店铺钱包出款，支持出款相关配置
- **报表（Reports）** — 店铺销售与支付报表
- **Webhook** — 支付事件的签名回调通知
- **托管** — 对已结算账单进行暂存、分账和退款，并提供操作记录与签名收据
- **CREATE2 收款地址** — 在支持的 EVM / Tron 流程中为每张发票生成独立充值地址

### 钱包

- 通过助记词或私钥生成 / 导入钱包
- 连接 Ledger 或 Trezor，作为 Bitcoin 与 Ethereum 的只收款硬件钱包
- 通过公开地址或 xpub 导入只收款的只读钱包
- HD 钱包在使用时从助记词派生签名密钥（不长期保存每地址私钥密文）
- 单一种子派生多链地址
- 余额、手续费估算、链上转账与闪电支付；My Assets 支持 EVM NFT / DeFi / Spending Caps 视图
- 钱包密码保护、备份提醒、撤销 / 轮换
- 闪电后端：LND、Core Lightning、LNBits、LNDHub、Blink、OpenNode

### 店铺与账户

- 多店铺管理，并与钱包关联
- 结账、支付、邮件、通知、API Key、Webhook 投递历史等设置
- 角色与权限，便于团队协作；**操作审计日志**（密钥 / 出款 / 托管 / 角色变更）
- 账户安全：会话 Cookie、可选 **2FA（TOTP）**、SMTP 密码重置
- 店铺 **API Key**（请求头 `X-API-Key`）用于建票、按 `order_id` 查询与 escrow 操作
- Agent REST（`/api/agent/*`）和 MCP（`/api/mcp`、`yarn mcp`），供商户 Agent 查询发票并创建结账发票
- 配置节点服务后，平台管理员可处理 **地址风控** 审核，并查看节点监听地址
- 可选的 **只读 AI 助手**，用于解释发票 / 托管、报表摘要、配置排查、客服草稿和风控备注，支持店铺自备 Key 或平台 Key。托管店铺在定价页购买 Starter / Pro，平台账号也可开出该发票。

### 插件

- Shopify（Admin API + HMAC webhook → 发票结账）
- 收银台（Point of Sale）
- 支付按钮（Pay Button）
- 众筹（Crowdfunding）

### 运维

- 后台 **定时 Worker**：扫链，以及发票 / 付款请求 / 拉取付款过期处理
- 健康检查：`GET /api/health` 与 `HEAD /api/health`
- 法币报价来自已配置的节点 API（`/api/cryptoPrice`）
- 可选配置 Tron、TON API Key，用于链上数据
- 多语言：`public/locales`（en、zh、ja、ko、es、fr、pt、ru、hi 等）

## 架构概览

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────────┐
│  Next.js 应用   │────▶│  MySQL (Prisma)  │     │  Node API           │
│  （API + 界面） │────▶│                  │     │  BLOCKSCAN_BASE_URL │
└────────▲────────┘     └──────────────────┘     └─────────────────────┘
         │ cron + x-cron-secret
┌────────┴────────┐
│ schedule-worker │
└─────────────────┘
```

- **应用**：Next.js（React + API Routes）、Prisma、MySQL 8
- **Worker**：`scripts/schedule-worker.mjs` 调用受保护的 `/api/schedule/*` 任务
- **Node API**：通过 `BLOCKSCAN_BASE_URL` + `BLOCKSCAN_API_TOKEN` 做扫链、余额、报价、水龙头与地址筛查
- **鉴权**：HTTP-only 会话 Cookie；部分发票接口支持 API Key；敏感路由带有 CSRF 与限流

## 环境要求

- **Node.js** 24（推荐；Docker 镜像为 `node:24-bookworm-slim`。`package.json` 的 engines 仍允许更旧的 Node）
- **Yarn** 1.x
- **MySQL** 8.0+
- **Node 服务**：链上结算、报价与水龙头依赖 `BLOCKSCAN_BASE_URL`
- **Docker** + Docker Compose（生产环境推荐）

## 快速开始

### 托管站点

打开 **[cryptopayserver.space](https://cryptopayserver.space)** 或 **[登录页](https://cryptopayserver.space/login)**。

### 本地开发

```bash
git clone https://github.com/cryptopayserver00/cryptopayserver.git
cd cryptopayserver

cp .env.example .env
# 填写 SESSION_SECRET、ENCRYPTION_KEY、CRON_SECRET、DATABASE_URL、APP_BASE_URL、
# BLOCKSCAN_BASE_URL、BLOCKSCAN_API_TOKEN 等
# 生成密钥：openssl rand -base64 48

yarn install
yarn db:generate
yarn db:migrate

# 仅启动 Web（端口 8888）
yarn dev

# Web + 定时 Worker
yarn dev:all
```

浏览器打开 [http://127.0.0.1:8888](http://127.0.0.1:8888)。把 `BLOCKSCAN_BASE_URL` 指向正在运行的节点 API（本地示例：`http://127.0.0.1:7777/api`）。

常用命令：

| 命令 | 说明 |
| ---- | ---- |
| `yarn dev` / `yarn start` | 开发 / 生产 Web 服务（端口 8888） |
| `yarn worker` | 单独运行定时 Worker |
| `yarn dev:all` / `yarn start:all` | Web + Worker 一起跑 |
| `yarn db:generate` | 生成 Prisma Client |
| `yarn db:migrate` | 执行迁移（`prisma migrate deploy`） |
| `yarn test` | 单元测试（Vitest） |
| `yarn lint` / `yarn typecheck` | ESLint / TypeScript 检查 |

### Docker（推荐）

`docker-compose.yml` 会用 `viper00/cryptopayserver` 启动 **app**、**worker** 与 **MySQL**（具体 tag 以该文件当前固定值为准）。Compose 使用名为 `shared-network` 的外部 Docker 网络。

```bash
git clone https://github.com/cryptopayserver00/cryptopayserver.git
cd cryptopayserver

cp .env.example .env.production
# 配置 MYSQL_ROOT_PASSWORD、DB_*、SESSION_SECRET、ENCRYPTION_KEY、CRON_SECRET、
# APP_BASE_URL、BLOCKSCAN_BASE_URL、BLOCKSCAN_API_TOKEN 等

docker network create shared-network   # 只需执行一次

docker compose up -d
docker compose --profile migrate run --rm migrate
```

宿主机端口 **8888** 映射到容器 `3000`，健康检查走 `/api/health`。

若要从源码构建而非使用已发布镜像，可在 `docker-compose.yml` 中取消注释 `build:`，并注释掉 `image:`。

## 配置说明

将 [`.env.example`](./.env.example) 复制为 `.env`（本地）或 `.env.production`（Docker）。重要变量：

| 变量 | 作用 |
| ---- | ---- |
| `SESSION_SECRET` | 会话 / JWT 签名（建议 ≥ 32 字符） |
| `ENCRYPTION_KEY` | 加密库内敏感字段 |
| `CRON_SECRET` | 校验定时 Worker（≥ 16 字符） |
| `DATABASE_URL` | Prisma MySQL 连接串 |
| `APP_BASE_URL` | 对外访问根地址（密码重置邮件等；不从 `Host` 推断） |
| `NEXT_PUBLIC_SITE_URL` | 可选，canonical / Open Graph 根地址（默认跟随 `APP_BASE_URL`） |
| `DISABLE_PUBLIC_REGISTRATION` | 设为 `true` 关闭公开注册 |
| `NEXT_PUBLIC_DISABLE_PUBLIC_REGISTRATION` | 可选 UI 镜像：关闭注册入口链接 |
| `CORS_ORIGIN` | 可选，逗号分隔的跨域白名单 |
| `TRUST_PROXY` | 仅在可信反向代理后设为 `true` |
| `REDIS_URL` | 可选 Redis，用于多实例限流与定时锁（空则用内存）。若已设置但不可达，`/api/health` 仍为 200（`status: degraded`）。Compose：`docker compose --profile redis up` |
| `REQUIRE_REDIS` | 多实例生产环境设为 `true`，缺少 `REDIS_URL` 时启动 / `yarn validate:env` 失败 |
| `FORCE_SECURE_COOKIES` | 非 production 也强制 Secure Cookie（`APP_BASE_URL` 为 https 时也会自动开启） |
| `USE_HOST_PREFIX_COOKIES` | 可选 `__Host-` 会话 Cookie 名（仅 HTTPS apex；开启后需重新登录） |
| `ALLOW_LEGACY_PLAINTEXT_API_KEYS` | 仅非生产迁移：临时接受明文 API Key 并自动改哈希（production 下忽略） |
| `ENABLE_SCHEDULE_WORKER` / `SCHEDULE_BASE_URL` | Worker 开关与任务基址 |
| `SMTP_*` | 可选系统 SMTP（密码重置） |
| `BLOCKSCAN_BASE_URL` | 节点 / 扫链 API 根地址，需包含 `/api` |
| `BLOCKSCAN_API_TOKEN` | 节点 API Token（`X-API-Token`），需与节点 `security.api-token` 一致 |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect（Reown）项目 ID |
| `TRON_API_KEY_*` / `TON_API_KEY` | 可选第三方链上 API |
| `ALCHEMY_API_KEY` | 可选，用于 My Assets 的 NFT 索引 |
| `PLATFORM_AI_API_KEY` / `PLATFORM_AI_BASE_URL` / `PLATFORM_AI_MODEL` | 可选平台 AI 服务 |
| `PLATFORM_BILLING_STORE_ID` | `/admin/ai` 保存计费设置前的回退店铺。不设置则继续用管理员赠予 |

切勿提交真实的 `.env` / `.env.production`（已在 `.gitignore` 中忽略），以 `.env.example` 作为模板即可。

## 安全说明

- 项目目前为 **beta（v0.x）**，详见 [SECURITY.md](./SECURITY.md)
- 安全问题请私信 **viper.aur123@gmail.com**（请勿公开提 Issue）
- 生产环境建议在反向代理（Caddy / nginx）上启用 TLS 与限流
- 上线前务必设置高强度的 `SESSION_SECRET`、`ENCRYPTION_KEY`、`CRON_SECRET`
- 创建首个管理员后，建议关闭公开注册
- 升级后可先 `yarn secrets:reencrypt`（演练），再 `yarn secrets:reencrypt:apply`，批量加密存量明文密钥并哈希旧 API Key
- 上线前跑 `yarn secrets:audit-api-keys`，确认库内无明文 API Key
- 上线前跑 `yarn validate:env`（再用 `NODE_ENV=production` 跑一次），详见 [SECURITY.md](./SECURITY.md)

## 贡献指南

欢迎各种形式的贡献：修 bug、加功能、写文档、做翻译。

- [报告问题](https://github.com/cryptopayserver00/cryptopayserver/issues/new)
- [提交 PR](https://github.com/cryptopayserver00/cryptopayserver/pulls)
- [协助翻译](./public/locales)

提交 PR 前请先在本地跑 `yarn test`、`yarn lint` 与 `yarn typecheck`。

## 隐私

CryptoPayServer 是自托管软件，商户数据保存在你自己运行的基础设施上。应用本身不含遥测或内置第三方统计。托管站点的运营者仍需自行负责所配置的服务器、日志与邮件。若店铺开启 AI 助手，脱敏后的发票与托管上下文会发送到所配置的模型服务。

## 许可证

© 2025–2027 [CryptoPayServer](https://cryptopayserver.space)

基于 [MIT 许可证](./LICENSE) 开源。
