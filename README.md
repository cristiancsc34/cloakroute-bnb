# CloakRoute BNB

Network-layer privacy cockpit for BNB Smart Chain agents and treasury workflows. Built for the **BNB Chain Privacy Hackathon** targeting the **Nym: Network Privacy for Wallets, Apps and Agents ($10,000)** track on **BSC Testnet (Chain ID 97)** at **$0 cost**.

## Live Demo & Pitch Video

- **Live App (Vercel):** https://cloakroute-bnb.vercel.app
- **Web Video Player:** https://cloakroute-bnb.vercel.app/demo
- **Direct MP4 (GitHub Release v1.0.0-demo):** https://github.com/cristiancsc34/cloakroute-bnb/releases/download/v1.0.0-demo/cloakroute-bnb-pitch.mp4

## Problem & Solution

On-chain privacy tools do not hide network metadata. Whenever a wallet, treasury dashboard, or autonomous agent queries a BNB Smart Chain RPC endpoint or price/balance API over clearnet, the RPC operator and network observers can correlate the caller's origin IP address with wallet addresses, contract reads, and transaction submission timing.

**CloakRoute BNB** eliminates clearnet RPC metadata leaks by:

1. Routing every BNB Smart Chain Testnet JSON-RPC and HTTP call through the **Nym mixnet** using `@nymproject/mix-fetch@3.1.2` (`setupMixTunnel`, `mixFetch`, and ethers v6 `mixGetUrl`).
2. Enforcing a deterministic **Anti-Bypass IP Guard & Kill-Switch** (`src/lib/privacy-guard.ts`) that blocks accidental clearnet requests whenever Strict Mixnet Mode is active, refuses silent fallback when the Nym tunnel is offline, and trips the kill-switch if the mixnet exit IP ever matches the clearnet origin IP.
3. Generating an automated, verifiable **Routing Report** (CLI + Web UI + JSON/Markdown export) comparing clearnet baseline vs Nym mixnet across **5 real live flows** on BSC Testnet.

## Architecture

```
+-------------------------------------------------------------------+
|               CloakRoute BNB (Next.js 16 + React 19)              |
|  Dashboard UI  |  /api/report/run  |  /api/bsc/inspect  |  CLI    |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
|           PrivacyTransportGuard (Anti-Bypass Kill-Switch)         |
|  - Blocks unauthorized clearnet calls (BLOCKED_CLEARNET_BYPASS)   |
|  - Refuses silent fallback if tunnel is down (TUNNEL_NOT_READY)   |
|  - Verifies mixnet exit IP != clearnet IP (EXIT_IP_MATCHES_...)   |
+---------------------------------+---------------------------------+
                                  |
                 +----------------+----------------+
                 | Strict Mixnet (Default)         | Explicit Baseline Only
                 v                                 v
+-----------------------------------+   +---------------------------+
|  @nymproject/mix-fetch@3.1.2      |   | Clearnet fetch()          |
|  - smolmix / @nymproject/mix-tunnel|  | (Routing Report benchmark)|
|  - ethers v6 FetchRequest.mixGetUrl|  +-------------+-------------+
+-----------------+-----------------+                 |
                  | Sphinx-encrypted mixnet packets   |
                  v                                   |
+-----------------------------------+                 |
|  Nym Exit Gateway / IPR           |                 |
|  (Distinct Exit IP: 185.93.x.x)   |                 |
+-----------------+-----------------+                 |
                  |                                   |
                  +-----------------+-----------------+
                                    v
+-------------------------------------------------------------------+
|     BNB Smart Chain Testnet (Chain ID 97) + IP Echo Service       |
|  - RPC: https://bsc-testnet-rpc.publicnode.com                    |
|  - WBNB BEP-20: 0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd        |
|  - IP Echo: https://api.ipify.org?format=json                     |
+-------------------------------------------------------------------+
```

## Track Rubric Mapping (Nym Track)

| Rubric Criterion | Weight | How CloakRoute BNB Delivers |
| --- | :---: | --- |
| **Mixnet Flow Coverage** | 30% | 5/5 real operational flows (100% coverage) routed via `@nymproject/mix-fetch@3.1.2` and ethers v6 `mixGetUrl`: IP Echo, Chain ID & Head Block, Wallet Balance & Nonce, BEP-20 WBNB Contract Read, and Gas Fee + Offline Signed Tx Simulation. |
| **Routing Report** | 25% | Automated CLI (`pnpm report`) and API (`POST /api/report/run`) producing structured JSON & Markdown tables comparing clearnet vs Nym mixnet latency, origin vs exit IP echo proof, and anti-bypass leak probe verification. |
| **E2E Functionality on BNB Chain** | 25% | Full live BSC Testnet integration (Chain ID `97` / `0x61`), interactive mixnet-only address inspector, real BEP-20 WBNB contract reads, live gas estimation, and offline EIP-155 signed tx simulation. |
| **BNB Stack Usage** | 20% | Uses `ethers` v6 `JsonRpcProvider` with static BSC Testnet network config (`chainId: 97`), `FetchRequest` bound to `mixGetUrl`, official BSC Testnet WBNB contract (`0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd`), and public BNB Chain Testnet RPC. |

## Verified Live Evidence (Executed on BSC Testnet)

The measurements below were captured from a live run of `pnpm report` (saved in `reports/latest-routing-report.json` and `reports/latest-routing-report.md`, Report ID `cr_1798252513078`, generated `2026-12-26T02:35:13.078Z`):

- **Nym Transport**: `@nymproject/mix-fetch@3.1.2` (tunnel setup: `5892 ms`)
- **Clearnet Origin IP**: `94.192.72.174` (via `https://api.ipify.org?format=json`)
- **Nym Mixnet Exit IP**: `185.93.223.234` (distinct exit IP verified)
- **Anti-Bypass Guard Probe**: `BLOCKED_CLEARNET_BYPASS` (0 clearnet bytes sent)
- **Overall Verdict**: **PASS** (5/5 flows, 100% mixnet coverage)

| Flow | Clearnet (ms) | Nym Mixnet (ms) | Delta (ms) | Mixnet Proof (BSC Testnet) | Status |
| --- | ---: | ---: | ---: | --- | --- |
| Origin IP Echo Verification | 53 | 7963 | +7910 | Observed IP `185.93.223.234` | PASS |
| BSC Testnet Chain ID & Head Block | 65 | 9560 | +9495 | Chain `97` (`0x61`), Block `#150647844` | PASS |
| BSC Wallet Balance & Nonce Lookup | 71 | 2924 | +2853 | `278043.644017 tBNB`, nonce `1` | PASS |
| BEP-20 Contract Read (WBNB Testnet) | 96 | 3527 | +3431 | `WBNB` (dec `18`), supply `278043.64` | PASS |
| Gas Fee & Offline Signed Tx Simulation | 91 | 4865 | +4774 | `21000 gas @ 0.100 gwei` (signed offline) | PASS |

- **Median Clearnet Latency**: `71 ms`
- **Median Nym Mixnet Latency**: `4865 ms`
- **Privacy Overhead**: `+4794 ms`

## How to Run Locally

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000` to view the dashboard, trigger live Anti-Bypass Leak Probes, inspect any BSC Testnet address through the Nym mixnet, or run a fresh live Routing Report.

### CLI Commands

```bash
# Generate a live Nym mixnet vs clearnet Routing Report (writes JSON + Markdown to reports/)
pnpm report

# Run full verification suite
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

## Vercel Deployment

The app is Vercel serverless-safe out of the box:
- `next.config.ts` configures `serverExternalPackages: ["@nymproject/mix-fetch", "@nymproject/mix-tunnel"]`.
- Runtime report writes automatically fall back to `os.tmpdir()` when `VERCEL=1` or when the filesystem is read-only.
- The committed verified baseline report (`reports/latest-routing-report.json`) renders immediately on first load.

### Optional Environment Variables

No paid keys or secrets are required ($0 cost). Optional overrides (see `.env.example`):

- `BSC_TESTNET_RPC_URL` (default: `https://bsc-testnet-rpc.publicnode.com`)
- `IP_ECHO_URL` (default: `https://api.ipify.org?format=json`)
- `DEFAULT_INSPECT_ADDRESS` (default: `0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd`)
- `STRICT_MIXNET_DEFAULT` (default: `true`)

## License

MIT
