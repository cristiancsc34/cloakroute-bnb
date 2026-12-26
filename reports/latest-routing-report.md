# CloakRoute BNB: Automated Nym Mixnet Routing Report

- **Report ID**: `cr_1798252513078`
- **Generated At**: 2026-12-26T02:35:13.078Z
- **Network**: BNB Smart Chain Testnet (Chain ID 97)
- **RPC Endpoint**: https://bsc-testnet-rpc.publicnode.com
- **Nym Transport**: @nymproject/mix-fetch@3.1.2 (tunnel setup: 5892 ms)
- **Overall Verdict**: **PASS** (5/5 flows routed via Nym mixnet, 100% coverage)

## 1. Origin IP Comparison (Echo Service)

| Transport | Echo Service | Observed IP | Status |
| --- | --- | --- | --- |
| Clearnet (Baseline) | https://api.ipify.org?format=json | `94.192.72.174` | Origin exposed |
| Nym Mixnet | https://api.ipify.org?format=json | `185.93.223.234` | MASKED (distinct exit IP) |

## 2. Anti-Bypass IP Guard Verification

- **Strict Mixnet Mode**: ENABLED
- **Leak Probe Target**: https://bsc-testnet-rpc.publicnode.com
- **Guard Decision**: BLOCKED (`BLOCKED_CLEARNET_BYPASS`)
- **Clearnet Bytes Sent During Probe**: 0
- **Detail**: Leak probe PASSED: unauthorized clearnet call intercepted with 0 bytes sent.

## 3. Mixnet vs Clearnet Flow Comparison (BSC Testnet)

| Flow | Clearnet (ms) | Nym Mixnet (ms) | Delta (ms) | Mixnet Proof | Status |
| --- | ---: | ---: | ---: | --- | --- |
| Origin IP Echo Verification | 53 | 7963 | +7910 | Observed IP 185.93.223.234 | PASS |
| BSC Testnet Chain ID & Head Block | 65 | 9560 | +9495 | Chain 97 (0x61), Block #150647844 | PASS |
| BSC Wallet Balance & Nonce Lookup | 71 | 2924 | +2853 | 278043.644017 tBNB, nonce 1 | PASS |
| BEP-20 Contract Read (WBNB Testnet) | 96 | 3527 | +3431 | WBNB (dec 18), supply 278043.64 | PASS |
| Gas Fee & Offline Signed Tx Simulation | 91 | 4865 | +4774 | 21000 gas @ 0.100 gwei (signed offline) | PASS |

## 4. Latency Summary

- **Median Clearnet Latency**: 71 ms
- **Median Nym Mixnet Latency**: 4865 ms
- **Privacy Overhead**: +4794 ms
