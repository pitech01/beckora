# Beckora — Product Requirements Document (PRD)

> **Hedge downtime. Trade the uptime of the internet.**
> Prediction markets on infrastructure outages (Cloudflare, GitHub, payment gateways…), resolved by independent, verifiable evidence and settled on Solana.

**Hackathon:** Solana Foundation — Perps and Prediction Markets (hackathons.solana.com)
**Deadline:** Tuesday 8 December 2026, 4:00pm ET (= 10:00pm WAT / 21:00 UTC). No late submissions.
**Target prizes:** Main track ($50K across 6 places) + PREDICT "Best use of the pm-AMM" bounty ($1K investment + Spark raise support).
**Network:** Solana **devnet only**. No mainnet transactions, no real money.

---

## Current status (updated Mon 7 Dec, 00:30 WAT)

- **M1 ✅** Monitoring worker writes checks for 11 services every minute. Added OpenAI, Atlassian (both with Statuspage history) and AWS us-east-1 (probe only: AWS has no Statuspage JSON). Stripe and Slack were dropped: their `/api/v2/summary.json` and `incidents.json` return 404.
- **M2 ✅** Markets create on pm-AMM devnet with the resolver wallet. Current dev resolver `AmyPd4DM2ZyJMd2Z1RVMBua5urUTDD96m3Kxid3b4Dkh` (old `BQsFVf…` retired). Both keys were created on the infected PC: create a new resolver with `npm run wallet:create` on the clean machine.
- **M3 ✅** Landing, markets, market detail, burner wallet, trade ticket. Pages pass at 1440/390px.
- **M4 ✅** Auto-resolution in the worker, evidence page (built at `/markets/[id]/evidence` instead of `/resolutions/[id]`; keep it there), portfolio + claim, window-aware chart. Full demo flow verified on devnet (market `d0b07be8…`): buy YES → demo DOWN → auto-resolved YES → memo hash matches → claim paid.
- **M5 (in progress):**
  - ✅ Phone: on resolved markets the outcome + payout panels sit above the chart, rule and incidents.
  - ✅ Slippage is configurable (1% default, 2% or 5%, remembered per browser) and the ticket shows price impact before submitting (amber with a warning at 10% or more). Note: an earlier note said "trades that move the price more than 1% fail"; that was wrong. The quote already includes the trade's own price impact; slippage only covers the price moving between quote and landing (other traders), so large trades fill at a worse average price rather than failing.
  - ✅ Year-end markets: "Will {Service} have a major outage before Jan 1, 2027?" for Cloudflare, GitHub, Vercel, OpenAI, Atlassian, Discord (100 mUSDC each, DEFAULT_RULE, `npm run market:year-end`). Opening YES comes from history (`lib/opening.ts`: share of past same-length windows with a major+ incident, clamped 5–90%, 25% below 5 incidents or under one window of history); the basis is stored in `app_state` and explained on each market page. Caveats: Statuspage only returns the last 50 incidents, and many partial outages are labelled "major", so four markets opened at the 90% cap; the probe half of the rule needs 2 regions, so until a second worker runs (M6) only status pages can resolve these YES.
  - ✅ Sharing: per-market preview image (`opengraph-image` / `twitter-image`: question, live odds, service status, Beckora branding) and a Share menu (copy link, WhatsApp, X, Telegram, with the live YES% in the text).
  - ✅ Admin page `/admin` (secret kept in sessionStorage): worker heartbeat, demo UP/DOWN toggle, create market, manual resolution override (outcome + reason recorded in the hashed evidence and shown publicly). Override verified on devnet (market `9e68875c…`, hash matches).
- **Security:** the original dev PC is infected (binaries in `node_modules` get replaced repeatedly). Development continues on a clean machine or GitHub Codespaces. All secrets must be **new values created on the clean machine**; never reuse anything from the old `.env.local`. Before every `npm run dev`, check that `node_modules/@esbuild/*/esbuild*` is the expected size and stop if anything looks swapped.

**Next: finish M5 (Phantom/Solflare check, empty/loading/error states), then M6 (deploy), then M7 (README, traction, video, submit).**

---

## 0. Instructions for the AI building this (read first)

You (Claude / the coding agent) are building Beckora end to end from this document.

1. **Steps 1–3 of setup are done by the human** (app created, core packages installed). Verify them (section 5.1) and install anything missing. **You own everything from step 4 onward** (section 5.2+).
2. Build in the milestone order in section 13. After each milestone, make sure `npm run dev` starts cleanly and `npm run build` passes.
3. **Never invent pm-AMM SDK signatures.** Before writing `lib/solana/pmamm.ts`, read:
   - https://predict-pm-amm.dev/llms.txt (signatures, types, recipes for coding agents)
   - https://github.com/sparkfun-labs/pm-amm/blob/main/packages/sdk/README.md
   - https://github.com/sparkfun-labs/pm-amm/blob/main/doc/api-reference.md
   - https://predict-pm-amm.dev/hackathon.md (builder kit: devnet constants, faucet, gotchas, burner kit)
   Confirmed from docs so far: `PmAmmClient`, `client.send.createMarket(...)` → `{ marketPda }`, `client.send.swap(marketPda, "usdcToYes", amount, minOut)`, `client.send.depositLiquidity(marketPda, amount)`, `client.send.claimWinnings(marketPda)`, `fetchAllMarkets(...)`, helpers `quoteSwap` and `minOutput`. **The client constructor and the resolve call must be looked up.** If a doc can't be fetched, stop and ask the human to paste it.
4. **Secrets:** never expose `RESOLVER_SECRET_KEY`, `SUPABASE_SERVICE_ROLE_KEY` or `ADMIN_SECRET` to the client. Only `NEXT_PUBLIC_*` vars may be read in client components.
5. When you need something only the human can do (create an account, paste an API key, fund a wallet manually), **stop and give them a short checklist**, then continue.
6. Keep the code TypeScript-strict, small files, no dead code. Prefer server components; use `"use client"` only where needed (wallets, trading, charts).

---

## 1. Problem

Every online business depends on infrastructure it doesn't control: Cloudflare, AWS, GitHub, Vercel, payment gateways. When one goes down, revenue stops, but there is **no simple, market-priced way to hedge that risk**. SLA credits are tiny and slow, and outage insurance barely exists for small teams.

Meanwhile, prediction markets are mostly used for elections, sports and crypto prices: entertainment, not risk management.

## 2. Solution

Beckora turns infrastructure reliability into tradable markets:

- **"Will Cloudflare have a major outage between Dec 8 and Dec 10?"** YES / NO.
- A business that depends on Cloudflare **buys YES as a hedge**: if Cloudflare fails, the payout offsets lost revenue.
- Traders and SRE folks with views on reliability **provide the other side**, and the price becomes a live, crowd-sourced **probability of downtime**.
- Markets resolve from **explicit, published rules** using **independent evidence**: Beckora's own multi-location probes plus the provider's public status page. The evidence is hashed and **written on-chain** (Solana memo) at resolution, so it can't be changed afterwards.

Markets run on the **PREDICT pm-AMM** (Paradigm's pm-AMM, open-source on Solana), which is designed for outcome tokens: liquidity stays usable near 50% and LP losses are bounded as expiry approaches, which suits short-window event risk.

> Positioning: Beckora is a **risk-market / hedging prototype**, not regulated insurance. Say "hedge" and "protection", never "insurance policy".

## 3. Why Solana / why pm-AMM (for the pitch and README)

- Sub-cent fees and fast finality make **short windows** (hours/days) and small hedges practical.
- Evidence hashes in **SPL Memo** transactions give a public, timestamped audit trail for every resolution.
- USDC-collateralised outcome tokens: a winning token redeems for exactly 1 USDC; YES + NO always redeem 1:1.
- pm-AMM vs alternatives: no order-book liquidity needed for long-tail markets (a single market for "GitHub, Dec 8–10" would never attract makers); unlike constant-product AMMs, pricing is built for probabilities; the dynamic variant withdraws liquidity as expiry approaches, protecting LPs when the outcome becomes obvious.

## 4. Users & core stories

| User | Story |
|---|---|
| **Hedger** (startup / dev team / merchant) | I depend on Cloudflare. I buy YES on "Cloudflare outage this week" so I'm compensated if it goes down. |
| **Trader** (SRE, infra nerd) | I think GitHub will stay up. I buy NO at 85¢ and earn when it resolves NO. |
| **Viewer / judge** | I open a market, see the live uptime chart, the exact rule, and after resolution the evidence + on-chain tx. |
| **Admin** (us) | I create markets from a list of monitored services with a chosen window and rule; I can manually override in an emergency. |

**MVP must-haves (P0)**
1. Live monitoring of ≥5 services + 1 demo service we control.
2. Market list and market detail with live price, trade ticket (YES/NO), uptime chart, rule text.
3. Trading on pm-AMM devnet with **burner wallet (one tap, no install)** and **Phantom/Solflare** via wallet adapter.
4. Automatic resolution by the worker after window end, using the rule engine; resolution on-chain + evidence memo.
5. Evidence page per resolution.
6. Portfolio page: positions, claim winnings.
7. Admin page: create market, toggle demo service, manual resolve override.

**Nice-to-haves (P1, only if P0 is done)**
- "Hedge calculator": revenue per hour × expected downtime → suggested YES size.
- Share-to-X / WhatsApp market links with OG images.
- Early resolution: resolve YES as soon as the rule is met (before window end).
- Multi-outcome market: "Which provider has the next major outage?"

**Non-goals:** mainnet, real money, KYC, user accounts/passwords, our own on-chain program, mobile app.

---

## 5. Setup

### 5.1 Already done by the human (verify)

```bash
npx create-next-app@latest beckora --typescript --tailwind --eslint --app --src-dir=false --import-alias "@/*"
cd beckora
npm i @pm-amm/sdk @solana/web3.js@^1.98.4 @anchor-lang/core@^1.0.1 @solana/spl-token@^0.4.14 buffer
npm i @solana/wallet-adapter-react @solana/wallet-adapter-react-ui @solana/wallet-adapter-wallets @solana/wallet-adapter-base
npm i @supabase/supabase-js zod @tanstack/react-query recharts date-fns
npm i -D tsx dotenv
npx shadcn@latest init
npx shadcn@latest add button card badge tabs input dialog table sonner
```

Check `package.json`. Install anything missing. Facts:
- `@pm-amm/sdk` is v0.2.0, with **peer deps** `@solana/web3.js ^1.98.4`, `@anchor-lang/core ^1.0.1`, `@solana/spl-token ^0.4.14`.
- **Do NOT install `@solana/kit` or a second web3.js version.** Run `npm ls @solana/web3.js` and make sure only one version is present; duplicates break `PublicKey instanceof` checks.

### 5.2 Step 4 — scripts: `npm run dev` runs web + worker together

```bash
npm i -D concurrently
npm i @solana/spl-memo bs58
```

`package.json` scripts:

```json
"scripts": {
  "dev": "concurrently -k -n web,worker -c cyan,magenta \"npm:dev:web\" \"npm:dev:worker\"",
  "dev:web": "next dev",
  "dev:worker": "tsx watch --env-file=.env.local worker/index.ts",
  "worker": "tsx --env-file=.env.local worker/index.ts",
  "build": "next build",
  "start": "next start",
  "lint": "next lint",
  "wallet:create": "tsx --env-file=.env.local scripts/create-wallet.ts",
  "wallet:fund": "tsx --env-file=.env.local scripts/fund-wallet.ts",
  "db:seed": "tsx --env-file=.env.local scripts/seed-services.ts",
  "market:demo": "tsx --env-file=.env.local scripts/create-demo-market.ts"
}
```

- `npm run dev` → Next.js and the worker side by side, colour-labelled; `-k` kills both if one crashes.
- `npm run worker` → worker alone (used in production on Railway/Render).
- If `--env-file` isn't supported by the installed Node/tsx, fall back to `import "dotenv/config"` with `DOTENV_CONFIG_PATH=.env.local` at the top of worker and script entry files.

### 5.3 Step 5 — environment

Create **`.env.example`** (committed) and **`.env.local`** (gitignored, ask the human to fill values):

```bash
# --- Public (safe in browser) ---
NEXT_PUBLIC_RPC_URL=https://api.devnet.solana.com          # replace with Helius devnet URL
NEXT_PUBLIC_PMAMM_PROGRAM_ID=GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y
NEXT_PUBLIC_USDC_MINT=3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ   # devnet mock USDC (mUSDC), 6 decimals
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=

# --- Server only ---
SUPABASE_SERVICE_ROLE_KEY=
RESOLVER_SECRET_KEY=          # JSON array of the devnet resolver keypair (from npm run wallet:create)
ADMIN_SECRET=                 # random string; required header for admin API routes
WORKER_REGION=lagos-local     # label for probe location; set differently per worker instance
WORKER_INTERVAL_MS=60000
PMAMM_FAUCET_URL=             # verify from https://predict-pm-amm.dev/hackathon.md (reference app /api/faucet)
```

Add a startup env check (`lib/env.ts` with zod) that fails fast with a clear message listing missing vars.

⚠️ **The pm-AMM program ID is the same on mainnet with real USDC.** Hard-guard: `lib/solana/connection.ts` must throw if the RPC URL doesn't contain `devnet`, and every market/trade must use the mUSDC mint above.

### 5.4 Step 6 — browser polyfills & bundling

- `components/providers.tsx` (client) must set the Buffer polyfill **before** any Solana import runs:
  ```ts
  "use client";
  import { Buffer } from "buffer";
  if (typeof window !== "undefined") (window as any).Buffer ??= Buffer;
  ```
  If Solana code is imported elsewhere first, move the polyfill into a tiny `lib/polyfills.ts` imported at the very top of `providers.tsx`.
- `@anchor-lang/core` is CommonJS. If Next has trouble bundling it server-side, add it (and `@pm-amm/sdk`) to `serverExternalPackages` in `next.config.ts`. If the client bundle fails, try `transpilePackages`. Pick whatever makes `npm run build` pass.
- Wrap the app in: `QueryClientProvider` → `ConnectionProvider` → `WalletProvider` (Phantom + Solflare adapters, autoConnect) → `WalletModalProvider` → `BurnerWalletProvider` (ours) → `<Toaster />`.

### 5.5 Step 7 — accounts & keys (human does these; give them this checklist)

1. **Helius**: create a free account at dashboard.helius.dev, copy the **devnet** RPC URL into `NEXT_PUBLIC_RPC_URL`. (Hackathon perk: message @bradyowen on Telegram with the signup email for a free month of the Developer plan.)
2. **Supabase**: new project → copy URL, anon key and service role key → run `supabase/schema.sql` in the SQL editor.
3. **Resolver wallet**: `npm run wallet:create` → paste the printed array into `RESOLVER_SECRET_KEY` → `npm run wallet:fund`.
4. **Phantom**: switch to devnet for testing.
5. **Railway or Render** (later, milestone 6) for the production worker.

### 5.6 Step 8 — database

Run `supabase/schema.sql`, then `npm run db:seed`.

---

## 6. Architecture

```
Browser (Next.js UI)
  ├─ reads:  /api/* (services, checks, markets, evidence)
  └─ trades: directly on pm-AMM devnet (burner wallet or Phantom/Solflare)

Next.js API routes (Vercel) ──► Supabase Postgres ◄── Worker (Node, every 60s)
  └─ admin: create market (signs with resolver wallet)        ├─ HTTP probes
                                                              ├─ status-page polling
                                                              ├─ evaluate rules for due markets
                                                              └─ resolve on pm-AMM + write evidence memo
```

- **Resolver wallet** = the wallet that creates every market. On pm-AMM, resolution is manual: the **market creator** resolves after `endTs`. Therefore all markets MUST be created by the resolver wallet, never by a user's burner.
- Two worker instances with different `WORKER_REGION` values (e.g. Railway + the human's laptop) give "≥2 independent probe locations".

## 7. Project structure

```
beckora/
├── app/
│   ├── layout.tsx
│   ├── page.tsx                      # Landing: hero, live service health grid, open markets
│   ├── markets/page.tsx              # All markets, tabs: Open / Resolving / Resolved
│   ├── markets/[id]/page.tsx         # Market detail
│   ├── services/[slug]/page.tsx      # Service history
│   ├── resolutions/[id]/page.tsx     # Evidence page
│   ├── portfolio/page.tsx
│   ├── admin/page.tsx
│   ├── opengraph-image.tsx           # (P1)
│   └── api/
│       ├── services/route.ts                     # GET
│       ├── services/[slug]/checks/route.ts       # GET ?hours=24
│       ├── markets/route.ts                      # GET list, POST create (admin)
│       ├── markets/[id]/route.ts                 # GET
│       ├── markets/[id]/resolve/route.ts         # POST manual override (admin)
│       ├── faucet/route.ts                       # POST {pubkey} → fund burner (mUSDC + SOL)
│       ├── demo-service/health/route.ts          # The service we control (200 or 503)
│       └── demo-service/toggle/route.ts          # POST (admin) up/down
├── components/
│   ├── providers.tsx
│   ├── nav.tsx
│   ├── wallet/ConnectButton.tsx       # Shows burner or adapter wallet + mUSDC balance
│   ├── wallet/BurnerWalletProvider.tsx
│   ├── wallet/useActiveWallet.ts      # unified signer: adapter wallet if connected, else burner
│   ├── market/MarketCard.tsx
│   ├── market/TradeTicket.tsx
│   ├── market/PriceChart.tsx
│   ├── market/RuleBox.tsx
│   ├── service/UptimeBar.tsx          # 90 cells, green/amber/red
│   ├── service/LatencyChart.tsx
│   └── resolution/EvidenceTable.tsx
├── lib/
│   ├── env.ts
│   ├── solana/connection.ts
│   ├── solana/constants.ts
│   ├── solana/pmamm.ts                # client factory for browser (wallet) and server (keypair)
│   ├── solana/resolver.ts             # server-only: load keypair, create + resolve markets
│   ├── solana/memo.ts                 # write evidence hash via SPL Memo
│   ├── solana/format.ts               # raw ↔ human USDC (6 decimals)
│   ├── db/client.ts                   # browser (anon) + server (service role) clients
│   ├── db/queries.ts
│   ├── db/types.ts
│   ├── monitoring/services.ts         # seed list
│   ├── monitoring/probe.ts
│   ├── monitoring/statuspage.ts
│   ├── resolution/rules.ts
│   ├── resolution/evaluate.ts
│   └── resolution/evidence.ts
├── worker/
│   ├── index.ts                       # loop + graceful shutdown + overlap guard
│   ├── runProbes.ts
│   ├── pollStatusPages.ts
│   └── resolveDueMarkets.ts
├── scripts/
│   ├── create-wallet.ts
│   ├── fund-wallet.ts
│   ├── seed-services.ts
│   └── create-demo-market.ts
├── supabase/schema.sql
├── .env.example
├── next.config.ts
├── README.md
└── PRD.md
```

## 8. Data model (`supabase/schema.sql`)

```sql
create table services (
  id serial primary key,
  slug text unique not null,
  name text not null,
  category text,                       -- cdn | devtools | hosting | payments | demo
  probe_url text not null,
  statuspage_url text,                 -- base URL, e.g. https://www.githubstatus.com
  statuspage_component text,           -- optional component name to filter incidents
  is_demo boolean default false,
  created_at timestamptz default now()
);

create table checks (
  id bigserial primary key,
  service_id int references services on delete cascade,
  region text not null,
  ok boolean not null,
  status_code int,
  latency_ms int,
  error text,
  checked_at timestamptz default now()
);
create index on checks (service_id, checked_at desc);

create table incidents (
  id text primary key,                 -- provider incident id
  service_id int references services on delete cascade,
  name text,
  impact text,                         -- none | minor | major | critical
  status text,
  started_at timestamptz,
  resolved_at timestamptz,
  url text,
  raw jsonb,
  fetched_at timestamptz default now()
);

create table markets (
  id uuid primary key default gen_random_uuid(),
  market_pda text unique,
  service_id int references services,
  question text not null,
  rule jsonb not null,
  window_start timestamptz not null,
  window_end timestamptz not null,
  status text not null default 'open', -- open | resolving | resolved_yes | resolved_no | failed
  created_tx text,
  resolved_outcome text,               -- YES | NO
  evidence jsonb,
  evidence_hash text,
  resolve_tx text,
  memo_tx text,
  resolved_at timestamptz,
  created_at timestamptz default now()
);

create table app_state (key text primary key, value jsonb);  -- e.g. demo_service_up
insert into app_state values ('demo_service_up', 'true');
```

RLS: enable on all tables; allow `select` for `anon`; writes only via service role (worker/API).

## 9. Monitoring

### 9.1 Seed services (`lib/monitoring/services.ts`)

| slug | name | probe_url | statuspage |
|---|---|---|---|
| cloudflare | Cloudflare | https://www.cloudflare.com/cdn-cgi/trace | https://www.cloudflarestatus.com |
| github | GitHub | https://api.github.com/zen | https://www.githubstatus.com |
| vercel | Vercel | https://vercel.com | https://www.vercel-status.com |
| discord | Discord | https://discord.com/api/v10/gateway | https://discordstatus.com |
| solana-devnet | Solana Devnet RPC | (JSON-RPC getHealth POST to https://api.devnet.solana.com) | https://status.solana.com |
| beckora-demo | Beckora Demo API | `${APP_URL}/api/demo-service/health` | — (is_demo) |

**Before seeding, verify each status page serves Atlassian Statuspage JSON** at `/api/v2/summary.json` and `/api/v2/incidents.json`. If one doesn't, set `statuspage_url` to null for it (probes only) and tell the human. Add 1–2 African payment providers (e.g. Paystack, Flutterwave) only if a stable public health URL can be confirmed.

### 9.2 Probe (`probe.ts`)
- `fetch` with 10s timeout (`AbortSignal.timeout`), `cache: "no-store"`, a `User-Agent: BeckoraMonitor/1.0`.
- `ok = status < 500 && no network error` (4xx like 401/403/429 counts as UP: the service answered). Record latency.
- Support a `method: "POST"` + JSON body for the Solana `getHealth` check (`ok` = result `"ok"`).
- Insert one row per service per tick into `checks` with `WORKER_REGION`.

### 9.3 Status pages (`statuspage.ts`)
- Every 5 minutes: GET `/api/v2/incidents.json` (zod-validate), upsert incidents (last ~50) into `incidents`.
- Map impact strings to an ordinal: none 0, minor 1, major 2, critical 3.

## 10. Resolution engine (core differentiator)

### 10.1 Default rule (`rules.ts`) — stored per market as JSON and shown verbatim in the UI

```ts
export type OutageRule = {
  statusPage?: { minImpact: "minor" | "major" | "critical" };
  probes?: { consecutiveFailures: number; minRegions: number };
  mode: "any";   // YES if ANY condition is met inside the window
};

export const DEFAULT_RULE: OutageRule = {
  statusPage: { minImpact: "major" },
  probes: { consecutiveFailures: 5, minRegions: 2 },
  mode: "any",
};
// Demo service rule: probes only, consecutiveFailures 3, minRegions 1.
```

Human-readable rendering (RuleBox): *"Resolves **YES** if, between {start} and {end} (UTC), {provider}'s official status page reports an incident of **major** impact or higher, **or** Beckora probes from at least **2** locations each record **5 consecutive** failed checks. Otherwise resolves **NO** at {end}."*

### 10.2 Evaluate (`evaluate.ts`) — pure function, unit-testable

Input: rule, window, checks (all regions), incidents. Output:
```ts
{ outcome: "YES" | "NO" | "PENDING", reasons: string[], matchedIncidents: Incident[],
  failureStreaks: { region: string; streak: number; from: string; to: string }[] }
```
- An incident counts if its `[started_at, resolved_at ?? now]` overlaps the window and impact ≥ minImpact.
- Probe streak: per region, longest run of consecutive `ok=false` inside the window. Count regions whose longest streak ≥ `consecutiveFailures`; condition met if that count ≥ `minRegions`.
- `PENDING` if now < window_end and nothing met yet. (P1: return YES early as soon as met.)
- Write unit tests for this function (Vitest: `npm i -D vitest`) covering: incident overlap, below-threshold impact, streak across regions, NO at window end.

### 10.3 Evidence (`evidence.ts`)
- Build JSON: `{ marketId, marketPda, service, rule, window, outcome, reasons, matchedIncidents (id, name, impact, url, times), failureStreaks, checksSummary (per region: total, failed, firstFail, lastFail), generatedAt, version: 1 }`.
- Canonical stringify (sorted keys) → `sha256` hex = `evidence_hash`.

### 10.4 Resolve flow (`worker/resolveDueMarkets.ts`)
For each market with `status='open'` and `window_end <= now()` (or early-YES in P1):
1. Set `status='resolving'` (prevents double processing).
2. Evaluate → evidence → hash.
3. Call pm-AMM resolve with the resolver wallet (**look up exact call in SDK docs**). Save `resolve_tx`.
4. Send memo tx: `beckora:v1:{marketPda}:{outcome}:{evidence_hash}`. Save `memo_tx`.
5. Save evidence, outcome, `status='resolved_yes'|'resolved_no'`, `resolved_at`.
6. On error: `status='failed'`, log, retry next tick (max 5 attempts, then leave for admin override).

## 11. pm-AMM integration (`lib/solana/pmamm.ts`, `resolver.ts`)

Devnet constants: program `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`, collateral mUSDC `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ` (6 decimals), reference app https://pm-amm-devnet.vercel.app.

**Market creation (server, admin API + script):**
- Binary market, custom seed allowed (1–99%) → default seed **10% YES** for big providers (outages are rare), 50% for the demo market.
- Liquidity: 50–200 mUSDC from the resolver wallet.
- `endTs` = `window_end`. Market name must encode terms so it's parseable from chain alone, e.g. `Beckora: cloudflare outage 2026-12-08T00:00Z→2026-12-10T00:00Z`.
- Insert the DB row with `market_pda`, rule, window, `created_tx`.

**Trading (browser):**
- Buy YES: `usdcToYes`; Buy NO: `usdcToNo` (verify direction string names in docs). Sell: reverse directions if supported.
- **`send.swap` takes RAW 6-decimal units** (other `send.*` take human USDC). Use `lib/solana/format.ts` helpers everywhere.
- **Always quote with `quoteSwap` + `minOutput`** (default slippage 1%). Never hand-roll pricing math; stored reserves are stale until a swap accrues, so naive quotes cause `SlippageExceeded`.
- `ix.swap` needs **both YES and NO token accounts**; ensure ATAs exist (create idempotently).
- Claim: `client.send.claimWinnings(marketPda)` from portfolio after resolution.
- Market price for UI: derive from on-chain reserves via SDK pricing helpers; poll every 15s (public RPC rate limits → batch reads, pause polling when tab hidden).
- Listing: `fetchAllMarkets(...)` then filter to PDAs that exist in our `markets` table.

**Burner wallet (`BurnerWalletProvider`):**
- Keypair generated client-side, stored in `localStorage` (`beckora:burner`), devnet only, labelled clearly in UI ("Demo wallet — devnet play money").
- On first load: call `/api/faucet` → server POSTs pubkey to the pm-AMM faucet (1,000 mUSDC, may drip SOL; 1 claim/wallet/hour). If SOL is low, server sends 0.02 SOL from the resolver wallet.
- Signs transactions locally; exposes the same interface the SDK expects (wrap as an Anchor-compatible wallet).
- If a Phantom/Solflare wallet is connected, it takes priority (`useActiveWallet`).

## 12. UI / pages

Design: dark, terminal-meets-status-page. Font: Geist / Geist Mono. Colours: green (up), amber (degraded), red (down), purple accent for YES, slate for NO. Mobile-first; must look good at 390px wide.

1. **Landing `/`**: hero "Hedge downtime." + subline; **live health grid** (each service: dot, latency, uptime 24h %, current YES price of its open market); "How it works" in 3 steps (Monitor → Trade → Verified settlement); open markets list.
2. **Market `/markets/[id]`**: question; window countdown; big YES/NO prices (as % probability and ¢); TradeTicket (amount in mUSDC, YES/NO toggle, quote, est. payout, submit, explorer link toast); PriceChart; **live UptimeBar + LatencyChart for the service during the window, per region**; RuleBox; matched incidents list; status badge.
3. **Service `/services/[slug]`**: 24h/7d uptime, latency chart, incident history, markets for this service.
4. **Resolution `/resolutions/[id]`**: outcome badge, plain-English reasons, EvidenceTable (streaks, incidents with links), evidence JSON (collapsible), hash, links to `resolve_tx` and `memo_tx` on Solana Explorer (`?cluster=devnet`), "Verify" button that recomputes the hash client-side from the JSON and shows ✅ match.
5. **Portfolio `/portfolio`**: mUSDC balance, positions (market, side, tokens, value at current price), resolved positions with **Claim** button.
6. **Admin `/admin`** (prompt for ADMIN_SECRET, stored in sessionStorage, sent as `x-admin-secret`): create market form (service, window start/end, seed %, liquidity, rule preset), demo-service UP/DOWN toggle, manual resolve override (YES/NO + reason), worker heartbeat (last check time per region).

Explorer links: `https://explorer.solana.com/tx/{sig}?cluster=devnet`.

## 13. Milestones (build in this order)

| # | When | Deliverable | Done when |
|---|---|---|---|
| M1 | Fri 4 | Setup steps 4–8, env check, providers, schema, seed, `npm run dev` runs web+worker | Worker logs probes for all services every 60s; rows appear in `checks` |
| M2 | Fri 4 | pm-AMM wiring: resolver wallet, `create-demo-market` script, read market + price | Script prints market PDA + explorer link; market shows in reference app |
| M3 | Sat 5 | Landing, markets list, market detail with live uptime + rule, burner wallet + faucet, TradeTicket buy YES/NO | A fresh browser can trade YES in one tap with no wallet installed |
| M4 | Sun 6 | Status-page polling, rule engine + tests, evidence + memo, auto-resolution, resolution page, portfolio claim | Demo market: toggle demo service DOWN → resolves YES automatically → claim works |
| M5 | Mon 7 | Admin page, Phantom/Solflare, polish, mobile, empty/loading/error states | Full flow works on phone |
| M6 | Mon 7 | Deploy: Vercel (web) + Railway/Render (`npm run worker`, region `cloud-eu`) + laptop worker (`lagos-local`) | Two regions visible on market pages |
| M7 | Tue 8 | README, seed real markets (Dec 8–15 windows), demo video, submission | Submitted before 4pm ET |

## 14. Demo script (3-minute video)

1. Problem (20s): "When Cloudflare went down, thousands of businesses lost revenue with no way to hedge."
2. Landing (20s): live health grid across providers + regions.
3. Market (40s): open "Cloudflare outage this week" → read the rule → buy YES with burner wallet in one tap.
4. Live resolution (60s): open the 30-min **Beckora Demo API** market → buy YES → admin toggles demo service DOWN → probes go red in 2 regions → after 3 failures and window end, worker resolves **YES** → evidence page → verify hash → explorer memo tx → claim winnings.
5. Why Solana + pm-AMM + what's next (40s): real hedgers (SaaS, fintechs, merchants), more providers, oracle-signed probes, mainnet after audit.

## 15. Submission checklist

- [ ] Public GitHub repo, README with: problem, solution, architecture diagram, how to run, devnet addresses, **"Built during the hackathon"** section, open-source components used (pm-AMM SDK, shadcn/ui, wallet adapter), mention of Helius RPC.
- [ ] Live demo URL (Vercel) that works with burner wallet, no setup.
- [ ] Pitch video ≤3 min + optional technical video ≤5 min.
- [ ] Select the PREDICT pm-AMM bounty track in the submit form.
- [ ] For the PREDICT bounty: a **"Traction" section** with real on-chain numbers (unique wallets, trades, volume, fees on our markets) pulled from the DB/chain. Get friends trading from Mon 7.
- [ ] For the PREDICT bounty: a **"Why pm-AMM"** section (vs order book, LMSR, constant-product, parimutuel).
- [ ] Wording check: "hedge/protection", never "insurance".

## 16. Risks & mitigations

| Risk | Mitigation |
|---|---|
| SDK API differs from this doc | Read llms.txt / api-reference first; adapt; ask human if docs unreachable |
| Public devnet RPC 429s | Helius RPC; poll ≥15s; batch reads; pause when tab hidden |
| No real outage during judging | Demo service market shows full lifecycle; real markets still show live monitoring |
| False positives (our network down, not theirs) | Require ≥2 regions for big providers; status page as second source; admin override |
| Resolver key leak | Server-only env; devnet only; never log it |
| Mainnet accident | Connection guard throws unless RPC is devnet; mUSDC mint hard-coded |
| Regulatory framing | Prototype, devnet play money, hedging language |
