import { describe, expect, it, vi } from "vitest";
import { AntiBypassViolationError, PrivacyTransportGuard } from "@/lib/privacy-guard";

describe("PrivacyTransportGuard", () => {
  it("blocks accidental clearnet requests when Strict Mixnet Mode is enabled", () => {
    const guard = new PrivacyTransportGuard(true);

    expect(() =>
      guard.assertOutboundRequest({
        url: "https://bsc-testnet-rpc.publicnode.com",
        transport: "clearnet",
        flow: "bsc_chain_block",
        tunnelReady: true,
      })
    ).toThrowError(AntiBypassViolationError);

    const snapshot = guard.getSnapshot();
    expect(snapshot.blockedAttempts).toBe(1);
    expect(snapshot.recentEvents[0]?.action).toBe("BLOCKED_BYPASS");
  });

  it("refuses mixnet calls when the Nym tunnel is not connected (no silent clearnet fallback)", () => {
    const guard = new PrivacyTransportGuard(true);

    try {
      guard.assertOutboundRequest({
        url: "https://bsc-testnet-rpc.publicnode.com",
        transport: "mixnet",
        flow: "wallet_balance_nonce",
        tunnelReady: false,
      });
      expect.unreachable("Should have thrown TUNNEL_NOT_READY");
    } catch (err) {
      expect(err).toBeInstanceOf(AntiBypassViolationError);
      expect((err as AntiBypassViolationError).code).toBe("TUNNEL_NOT_READY");
    }
  });

  it("allows mixnet requests when tunnel is ready and logs ALLOWED_MIXNET", () => {
    const guard = new PrivacyTransportGuard(true);
    guard.assertOutboundRequest({
      url: "https://bsc-testnet-rpc.publicnode.com",
      transport: "mixnet",
      flow: "wbnb_contract_read",
      tunnelReady: true,
    });

    const snapshot = guard.getSnapshot();
    expect(snapshot.allowedMixnetCalls).toBe(1);
    expect(snapshot.blockedAttempts).toBe(0);
    expect(snapshot.recentEvents[0]?.action).toBe("ALLOWED_MIXNET");
  });

  it("allows explicitly flagged clearnet baseline calls for Routing Report comparison", () => {
    const guard = new PrivacyTransportGuard(true);
    guard.assertOutboundRequest({
      url: "https://api.ipify.org?format=json",
      transport: "clearnet",
      flow: "ip_echo",
      tunnelReady: true,
      allowClearnetBaseline: true,
    });

    const snapshot = guard.getSnapshot();
    expect(snapshot.clearnetBaselineCalls).toBe(1);
    expect(snapshot.recentEvents[0]?.action).toBe("ALLOWED_CLEARNET_BASELINE");
  });

  it("trips the kill-switch if mixnet exit IP matches clearnet origin IP", () => {
    const guard = new PrivacyTransportGuard(true);

    expect(guard.verifyExitIpDistinct("94.192.72.174", "185.93.223.234", "https://api.ipify.org?format=json")).toBe(
      true
    );
    expect(guard.isKillSwitchTripped()).toBe(false);

    expect(() =>
      guard.verifyExitIpDistinct("94.192.72.174", "94.192.72.174", "https://api.ipify.org?format=json")
    ).toThrowError(AntiBypassViolationError);
    expect(guard.isKillSwitchTripped()).toBe(true);

    // Subsequent operational mixnet requests remain blocked until operator resets kill-switch
    expect(() =>
      guard.assertOutboundRequest({
        url: "https://bsc-testnet-rpc.publicnode.com",
        transport: "mixnet",
        flow: "tx_gas_simulation",
        tunnelReady: true,
      })
    ).toThrowError(AntiBypassViolationError);

    guard.resetKillSwitch();
    expect(guard.isKillSwitchTripped()).toBe(false);
  });

  it("passes the automated anti-bypass leak probe with 0 clearnet bytes sent", () => {
    const guard = new PrivacyTransportGuard(true);
    const probe = guard.runLeakProbe("https://bsc-testnet-rpc.publicnode.com");

    expect(probe.passed).toBe(true);
    expect(probe.blockedCode).toBe("BLOCKED_CLEARNET_BYPASS");
    expect(probe.clearnetBytesSent).toBe(0);
  });

  it("wraps ethers v6 getUrlFunc and blocks calls when tunnel disconnects", async () => {
    const guard = new PrivacyTransportGuard(true);
    const mockMixGetUrl = vi.fn().mockResolvedValue({
      statusCode: 200,
      statusMessage: "OK",
      headers: {},
      body: new Uint8Array(),
    });

    let tunnelUp = true;
    const guarded = guard.createGuardedEthersGetUrl(mockMixGetUrl, () => tunnelUp, "ethers_test");

    await guarded({
      url: "https://bsc-testnet-rpc.publicnode.com",
      method: "POST",
      headers: {},
      body: null,
      timeout: 5000,
    });
    expect(mockMixGetUrl).toHaveBeenCalledTimes(1);

    tunnelUp = false;
    await expect(
      guarded({
        url: "https://bsc-testnet-rpc.publicnode.com",
        method: "POST",
        headers: {},
        body: null,
        timeout: 5000,
      })
    ).rejects.toThrowError(AntiBypassViolationError);
    expect(mockMixGetUrl).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed or non-HTTP(S) target URLs", () => {
    const guard = new PrivacyTransportGuard(true);
    expect(() =>
      guard.assertOutboundRequest({
        url: "file:///etc/passwd",
        transport: "mixnet",
        flow: "bad_url",
        tunnelReady: true,
      })
    ).toThrowError(AntiBypassViolationError);
  });
});
