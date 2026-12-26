import { afterAll, describe, expect, it } from "vitest";
import {
  runBscChainBlockFlow,
  runIpEchoFlow,
  runWbnbContractReadFlow,
} from "@/lib/bsc-flows";
import { closeNymTunnel, ensureNymTunnel } from "@/lib/nym-tunnel";
import { getPrivacyGuard } from "@/lib/privacy-guard";

describe("Live Nym Mixnet + BSC Testnet Integration", () => {
  afterAll(async () => {
    await closeNymTunnel();
  });

  it("routes IP echo, BSC Testnet RPC, and WBNB BEP-20 reads through the live Nym mixnet", async () => {
    const tunnel = await ensureNymTunnel();
    expect(tunnel.connected).toBe(true);

    const [clearIp, mixIp] = await Promise.all([
      runIpEchoFlow("clearnet"),
      runIpEchoFlow("mixnet"),
    ]);

    expect(clearIp.ok).toBe(true);
    expect(mixIp.ok).toBe(true);
    expect(clearIp.data.ip).toBeTruthy();
    expect(mixIp.data.ip).toBeTruthy();
    expect(mixIp.data.ip).not.toBe(clearIp.data.ip);

    const chainFlow = await runBscChainBlockFlow("mixnet");
    expect(chainFlow.ok).toBe(true);
    expect(chainFlow.data.chainId).toBe(97);
    expect(Number(chainFlow.data.blockNumber)).toBeGreaterThan(0);

    const wbnbFlow = await runWbnbContractReadFlow("mixnet");
    expect(wbnbFlow.ok).toBe(true);
    expect(wbnbFlow.data.symbol).toBe("WBNB");
    expect(wbnbFlow.data.decimals).toBe(18);

    const probe = getPrivacyGuard().runLeakProbe("https://bsc-testnet-rpc.publicnode.com");
    expect(probe.passed).toBe(true);
    expect(probe.blockedCode).toBe("BLOCKED_CLEARNET_BYPASS");
  });
});
