<div align="center">

[<img src="./docs/images/cryptopayserver.png" width="96" alt="CryptoPayServer logo">](https://cryptopayserver.space/)

# CryptoPayServer

**Self-hosted multi-chain payment rails for merchants**

[Website](https://cryptopayserver.space) · [Sign in](https://cryptopayserver.space/login) · [FAQ](https://cryptopayserver.space/#faq) · [Docs](https://docs.cryptopayserver.space) · [GitHub](https://github.com/cryptopayserver00/cryptopayserver) · [Telegram](https://t.me/cryptopayserver) · [Discord](https://discord.gg/JCMwAkaAdy) · [中文](./README.zh-CN.md)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Contributions Welcome](https://img.shields.io/badge/Contributions-Welcome-brightgreen.svg)](#contributing)

</div>

**CryptoPayServer** is a free, open-source, self-hosted cryptocurrency payment gateway.  
Run invoices, payment requests, pull payments, payouts, reporting, and multi-chain wallets on infrastructure you control — your keys, your data, no custodian fees.

The hosted instance is [cryptopayserver.space](https://cryptopayserver.space). Documentation lives at [docs.cryptopayserver.space](https://docs.cryptopayserver.space). `cryptopayserver.online` redirects to the `.space` site.

<div align="center">
  <img src="./docs/images/home.png" width="720" alt="CryptoPayServer homepage">
</div>

<div align="center">
  <img src="./docs/images/login.png" width="720" alt="CryptoPayServer sign-in page">
</div>

## Why CryptoPayServer?

- One dashboard for UTXO, EVM, Solana, TRON, TON, and XRP settlements
- Self-custody wallets (mnemonic / private key) — keys never leave your stack
- Merchant-ready: invoices, payment requests, pull payments, payouts, webhooks
- Privacy-first — no telemetry, no third-party analytics baked in
- MIT licensed and built to fork, extend, or embed behind your own storefront

## Features

### Supported chains & networks

| Family | Networks |
| ------ | -------- |
| UTXO | Bitcoin (+ Lightning), Litecoin, Bitcoin Cash |
| Account / ledger | XRP, TON, Tron, Solana |
| EVM | Ethereum, BNB Smart Chain, Arbitrum, Arbitrum Nova, Avalanche, Polygon, Base, Optimism |

Mainnet and testnet can be switched in the app. Chain coverage continues to grow.

### Payments

- **Invoices** — fixed-rate checkout with QR codes, expiry, and status tracking (UI or API)
- **Payment requests** — reusable shareable pages, including partial settlement
- **Pull payments** — claimable payouts for refunds, affiliates, or rewards
- **Payouts** — send funds from store wallets with configurable payout settings
- **Reports** — sales and payment reporting for stores
- **Webhooks** — signed notifications for payment events
- **Escrow** — hold, split, and refund settled invoices, with decision records and signed receipts
- **CREATE2 deposits** — per-invoice deposit addresses on supported EVM / Tron flows

### Wallets

- Generate or import wallets via mnemonic or private key
- HD wallets derive signing keys at use time (no long-lived per-address private-key ciphertext)
- Multi-chain address derivation from a single seed
- Balances, fee estimation, and on-chain / Lightning sends; My Assets adds EVM NFT / DeFi / spending-cap views
- Wallet password protection, backup reminders, and revoke / rotate controls
- Lightning backends: LND, Core Lightning, LNBits, LNDHub, Blink, OpenNode

### Stores & account

- Multi-store management tied to wallets
- Checkout, payment, email, notification, API key, and webhook delivery-history settings
- Roles & permissions for team access; **operation audit log** for key / payout / escrow / role changes
- Account security: session cookies, optional **2FA (TOTP)**, password reset via SMTP
- Store **API keys** (`X-API-Key`) for invoice create, lookup by `order_id`, and escrow actions
- Platform admins can review **address risk** holds and node watch addresses when a node service is configured

### Plugins

- Shopify (Admin API + HMAC webhook → invoice checkout)
- Point of Sale
- Pay Button
- Crowdfunding

### Operations

- Background **schedule worker** for chain scanning and invoice / request / pull-payment expiration
- Health endpoint: `GET /api/health` and `HEAD /api/health`
- Fiat quotes come from the configured node API (`/api/cryptoPrice`)
- Optional Tron and TON API keys for chain data
- i18n locales under `public/locales` (en, zh, ja, ko, es, fr, pt, ru, hi, …)

## Architecture

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────────┐
│  Next.js app    │────▶│  MySQL (Prisma)  │     │  Node API           │
│  (API + UI)     │────▶│                  │     │  BLOCKSCAN_BASE_URL │
└────────▲────────┘     └──────────────────┘     └─────────────────────┘
         │ cron + x-cron-secret
┌────────┴────────┐
│ schedule-worker │
└─────────────────┘
```

- **App**: Next.js (React + API routes), Prisma ORM, MySQL 8
- **Worker**: `scripts/schedule-worker.mjs` calls secured `/api/schedule/*` jobs
- **Node API**: chain scan, balances, quotes, faucet, and address screening via `BLOCKSCAN_BASE_URL` + `BLOCKSCAN_API_TOKEN`
- **Auth**: HTTP-only session cookies; API key auth for selected invoice endpoints; CSRF and rate limiting on sensitive routes

## Requirements

- **Node.js** 24 recommended (Docker image is `node:24-bookworm-slim`; `package.json` engines still allow older Node)
- **Yarn** 1.x
- **MySQL** 8.0+
- **Node service** for on-chain settlement, quotes, and faucet (`BLOCKSCAN_BASE_URL`)
- **Docker** + Docker Compose (recommended for production)

## Quick start

### Hosted instance

Open the public site: **[cryptopayserver.space](https://cryptopayserver.space)** or **[Sign in](https://cryptopayserver.space/login)**.

### Local development

```bash
git clone https://github.com/cryptopayserver00/cryptopayserver.git
cd cryptopayserver

cp .env.example .env
# Fill SESSION_SECRET, ENCRYPTION_KEY, CRON_SECRET, DATABASE_URL, APP_BASE_URL,
# BLOCKSCAN_BASE_URL, BLOCKSCAN_API_TOKEN, etc.
# Generate secrets: openssl rand -base64 48

yarn install
yarn db:generate
yarn db:migrate

# Web only (port 8888)
yarn dev

# Web + schedule worker
yarn dev:all
```

Open [http://127.0.0.1:8888](http://127.0.0.1:8888). Point `BLOCKSCAN_BASE_URL` at a running node API (local example: `http://127.0.0.1:7777/api`).

Useful scripts:

| Command | Description |
| ------- | ----------- |
| `yarn dev` / `yarn start` | Dev / production web server (port 8888) |
| `yarn worker` | Run the schedule worker alone |
| `yarn dev:all` / `yarn start:all` | Web + worker together |
| `yarn db:generate` | Generate Prisma client |
| `yarn db:migrate` | Apply migrations (`prisma migrate deploy`) |
| `yarn test` | Unit tests (Vitest) |
| `yarn lint` / `yarn typecheck` | ESLint / TypeScript |

### Docker (recommended)

`docker-compose.yml` runs **app**, **worker**, and **MySQL** from `viper00/cryptopayserver` (tag currently pinned in that file). The compose file expects an external Docker network named `shared-network`.

```bash
git clone https://github.com/cryptopayserver00/cryptopayserver.git
cd cryptopayserver

cp .env.example .env.production
# Set MYSQL_ROOT_PASSWORD, DB_*, SESSION_SECRET, ENCRYPTION_KEY, CRON_SECRET,
# APP_BASE_URL, BLOCKSCAN_BASE_URL, BLOCKSCAN_API_TOKEN, …

docker network create shared-network   # once

docker compose up -d
docker compose --profile migrate run --rm migrate
```

App listens on host port **8888** → container `3000`. Health check uses `/api/health`.

To build from source instead of the published image, uncomment the `build:` section in `docker-compose.yml` and comment out `image:`.

## Configuration

Copy [`.env.example`](./.env.example) to `.env` (local) or `.env.production` (Docker). Important variables:

| Variable | Purpose |
| -------- | ------- |
| `SESSION_SECRET` | Session / JWT signing (≥ 32 chars recommended) |
| `ENCRYPTION_KEY` | Encrypts sensitive stored secrets |
| `CRON_SECRET` | Authenticates schedule worker (≥ 16 chars) |
| `DATABASE_URL` | Prisma MySQL URL |
| `APP_BASE_URL` | Public base URL (password-reset links; never derived from `Host`) |
| `NEXT_PUBLIC_SITE_URL` | Optional canonical / Open Graph origin (defaults to `APP_BASE_URL`) |
| `DISABLE_PUBLIC_REGISTRATION` | Set `true` to close public signup |
| `NEXT_PUBLIC_DISABLE_PUBLIC_REGISTRATION` | Optional UI mirror to hide Register links when signup is closed |
| `CORS_ORIGIN` | Optional comma-separated allowed origins |
| `TRUST_PROXY` | `true` only behind a trusted reverse proxy |
| `REDIS_URL` | Optional Redis for multi-instance rate limiting + cron locks (empty = in-memory). If set but unreachable, `/api/health` stays 200 with `status: degraded`. Compose: `docker compose --profile redis up` |
| `REQUIRE_REDIS` | Set `true` in multi-instance production so boot/`yarn validate:env` fails without `REDIS_URL` |
| `FORCE_SECURE_COOKIES` | Force `Secure` cookies outside production (also auto when `APP_BASE_URL` is https) |
| `USE_HOST_PREFIX_COOKIES` | Optional `__Host-` session cookie names (HTTPS apex only; requires re-login) |
| `ALLOW_LEGACY_PLAINTEXT_API_KEYS` | Non-prod migration only: accept plaintext API keys and re-hash on use (ignored in production) |
| `ENABLE_SCHEDULE_WORKER` / `SCHEDULE_BASE_URL` | Worker on/off and job base URL |
| `SMTP_*` | Optional system SMTP for password reset |
| `BLOCKSCAN_BASE_URL` | Node / chain-scan API base, including `/api` |
| `BLOCKSCAN_API_TOKEN` | Node API token (`X-API-Token`); must match the node `security.api-token` |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | WalletConnect (Reown) project id |
| `TRON_API_KEY_*` / `TON_API_KEY` | Optional third-party chain APIs |
| `ALCHEMY_API_KEY` | Optional NFT indexing on My Assets |

Never commit real `.env` / `.env.production` files (they are gitignored). Keep `.env.example` as the template.

## Security notes

- Project is **beta (v0.x)** — see [SECURITY.md](./SECURITY.md)
- Report vulnerabilities privately to **viper.aur123@gmail.com** (do not open public issues)
- Put TLS and rate limiting on a reverse proxy (Caddy / nginx) in production
- Set strong `SESSION_SECRET`, `ENCRYPTION_KEY`, and `CRON_SECRET` before going live
- Prefer disabling public registration after the first admin account exists
- After upgrading, run `yarn secrets:reencrypt` (dry-run) then `yarn secrets:reencrypt:apply` to encrypt leftover plaintext secrets / hash legacy API keys
- Run `yarn secrets:audit-api-keys` before production to ensure no plaintext API keys remain
- Run `yarn validate:env` (and again with `NODE_ENV=production`) before going live — see [SECURITY.md](./SECURITY.md)

## Optional native USDC invoice help

For a self-hosted checkout, set `NEXT_PUBLIC_INVOICE_USDC_FUNDING=bitpont` before
`yarn build` or pass it as a Docker build argument. Leave it empty to keep the
default checkout. Changing this option requires rebuilding the app.

On an unpaid native USDC invoice on Base or Avalanche mainnet, a customer can
check the invoice and their connected wallet's balance. Only a verified shortfall
exposes the optional Bitpont market previews: ETH or AVAX swaps and USDC bridges
from Solana or BNB Smart Chain (Binance-Peg USDC) to either network, plus
Arbitrum to Base or Base to Avalanche. The swap choice also requires a
positive native balance. Checks use the invoice server and the wallet's read-only
RPC; external links carry no invoice details or wallet address. Bitpont and
network fees may apply. Check fresh route availability, fund the payer's own
wallet, reserve gas and return to recheck the balance and pay separately. See
[USDC invoice funding](docs/usdc-invoice-funding.md) for limitations.

## Contributing

Contributions of all kinds are welcome — bug fixes, features, docs, and translations.

- [Report bugs](https://github.com/cryptopayserver00/cryptopayserver/issues/new)
- [Pull requests](https://github.com/cryptopayserver00/cryptopayserver/pulls)
- [Translations](./public/locales)

Run `yarn test`, `yarn lint`, and `yarn typecheck` locally before opening a pull request.

## Privacy

CryptoPayServer is self-hosted: merchant data stays on the infrastructure you run. The app ships without telemetry or built-in third-party analytics. Hosted-instance operators remain responsible for the servers, logs, and mail they configure.

## License

© 2025–2027 [CryptoPayServer](https://cryptopayserver.space)

Open-source software under the [MIT License](./LICENSE).
