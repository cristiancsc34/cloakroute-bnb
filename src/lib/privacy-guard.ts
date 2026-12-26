import type {
  EthersCancelSignal,
  EthersFetchRequest,
  EthersGetUrlResponse,
} from "@nymproject/mix-fetch";

export type GuardViolationCode =
  | "BLOCKED_CLEARNET_BYPASS"
  | "TUNNEL_NOT_READY"
  | "EXIT_IP_MATCHES_CLEARNET"
  | "KILL_SWITCH_TRIPPED"
  | "INVALID_TARGET_URL";

export class AntiBypassViolationError extends Error {
  readonly code: GuardViolationCode;
  readonly targetUrl: string;

  constructor(code: GuardViolationCode, message: string, targetUrl: string) {
    super(message);
    this.name = "AntiBypassViolationError";
    this.code = code;
    this.targetUrl = targetUrl;
  }
}

export type TransportKind = "mixnet" | "clearnet";

export interface GuardAuditEvent {
  id: string;
  timestamp: string;
  action: "ALLOWED_MIXNET" | "ALLOWED_CLEARNET_BASELINE" | "BLOCKED_BYPASS" | "KILL_SWITCH_TRIPPED";
  transport: TransportKind;
  targetHost: string;
  flow: string;
  reason: string;
}

export interface LeakProbeResult {
  passed: boolean;
  strictModeActive: boolean;
  attemptedUrl: string;
  blockedCode: GuardViolationCode | null;
  clearnetBytesSent: number;
  message: string;
  checkedAt: string;
}

export interface GuardSnapshot {
  strictMixnet: boolean;
  killSwitchTripped: boolean;
  blockedAttempts: number;
  allowedMixnetCalls: number;
  clearnetBaselineCalls: number;
  recentEvents: GuardAuditEvent[];
}

const MAX_AUDIT_EVENTS = 60;

export class PrivacyTransportGuard {
  private strictMixnet: boolean;
  private killSwitchTripped = false;
  private blockedAttempts = 0;
  private allowedMixnetCalls = 0;
  private clearnetBaselineCalls = 0;
  private events: GuardAuditEvent[] = [];

  constructor(strictMixnet = true) {
    this.strictMixnet = strictMixnet;
  }

  isStrictMixnet(): boolean {
    return this.strictMixnet;
  }

  setStrictMixnet(enabled: boolean): void {
    this.strictMixnet = enabled;
  }

  isKillSwitchTripped(): boolean {
    return this.killSwitchTripped;
  }

  resetKillSwitch(): void {
    this.killSwitchTripped = false;
  }

  private parseSafeHost(url: string): string {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
        throw new AntiBypassViolationError(
          "INVALID_TARGET_URL",
          `Unsupported protocol ${parsed.protocol} for outbound transport`,
          url
        );
      }
      return parsed.host;
    } catch (err) {
      if (err instanceof AntiBypassViolationError) throw err;
      throw new AntiBypassViolationError("INVALID_TARGET_URL", `Malformed target URL: ${url}`, url);
    }
  }

  private recordEvent(event: Omit<GuardAuditEvent, "id" | "timestamp">): void {
    const entry: GuardAuditEvent = {
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      ...event,
    };
    this.events.unshift(entry);
    if (this.events.length > MAX_AUDIT_EVENTS) {
      this.events.length = MAX_AUDIT_EVENTS;
    }
  }

  assertOutboundRequest(params: {
    url: string;
    transport: TransportKind;
    flow: string;
    tunnelReady: boolean;
    allowClearnetBaseline?: boolean;
  }): void {
    const host = this.parseSafeHost(params.url);

    if (this.killSwitchTripped && !params.allowClearnetBaseline) {
      this.blockedAttempts += 1;
      this.recordEvent({
        action: "BLOCKED_BYPASS",
        transport: params.transport,
        targetHost: host,
        flow: params.flow,
        reason: "Kill-switch is tripped; all operational traffic halted until verified.",
      });
      throw new AntiBypassViolationError(
        "KILL_SWITCH_TRIPPED",
        "Privacy kill-switch is tripped. Reset only after confirming mixnet exit IP isolation.",
        params.url
      );
    }

    if (params.transport === "clearnet") {
      if (params.allowClearnetBaseline) {
        this.clearnetBaselineCalls += 1;
        this.recordEvent({
          action: "ALLOWED_CLEARNET_BASELINE",
          transport: "clearnet",
          targetHost: host,
          flow: params.flow,
          reason: "Explicitly authorized clearnet baseline comparison for Routing Report.",
        });
        return;
      }

      if (this.strictMixnet) {
        this.blockedAttempts += 1;
        this.recordEvent({
          action: "BLOCKED_BYPASS",
          transport: "clearnet",
          targetHost: host,
          flow: params.flow,
          reason: "Blocked accidental clearnet request while Strict Mixnet Mode is active.",
        });
        throw new AntiBypassViolationError(
          "BLOCKED_CLEARNET_BYPASS",
          `Anti-bypass guard blocked clearnet request to ${host} while Strict Mixnet Mode is enabled.`,
          params.url
        );
      }

      this.clearnetBaselineCalls += 1;
      this.recordEvent({
        action: "ALLOWED_CLEARNET_BASELINE",
        transport: "clearnet",
        targetHost: host,
        flow: params.flow,
        reason: "Clearnet request allowed because Strict Mixnet Mode is disabled.",
      });
      return;
    }

    if (!params.tunnelReady) {
      this.blockedAttempts += 1;
      this.recordEvent({
        action: "BLOCKED_BYPASS",
        transport: "mixnet",
        targetHost: host,
        flow: params.flow,
        reason: "Refused request because Nym mixnet tunnel is not connected (no fallback to clearnet).",
      });
      throw new AntiBypassViolationError(
        "TUNNEL_NOT_READY",
        "Nym mixnet tunnel is not ready. Refusing to fall back to clearnet.",
        params.url
      );
    }

    this.allowedMixnetCalls += 1;
    this.recordEvent({
      action: "ALLOWED_MIXNET",
      transport: "mixnet",
      targetHost: host,
      flow: params.flow,
      reason: "Routed through Nym mixnet tunnel.",
    });
  }

  verifyExitIpDistinct(clearnetIp: string, mixnetIp: string, echoUrl: string): boolean {
    const cleanClear = clearnetIp.trim();
    const cleanMix = mixnetIp.trim();
    if (!cleanClear || !cleanMix) {
      return false;
    }
    if (cleanClear === cleanMix) {
      this.killSwitchTripped = true;
      this.recordEvent({
        action: "KILL_SWITCH_TRIPPED",
        transport: "mixnet",
        targetHost: this.parseSafeHost(echoUrl),
        flow: "ip_echo_verification",
        reason: `Mixnet exit IP (${cleanMix}) matched clearnet origin IP (${cleanClear}). Kill-switch tripped.`,
      });
      throw new AntiBypassViolationError(
        "EXIT_IP_MATCHES_CLEARNET",
        `Mixnet exit IP (${cleanMix}) matched clearnet IP (${cleanClear}). Traffic halted.`,
        echoUrl
      );
    }
    return true;
  }

  runLeakProbe(targetUrl: string): LeakProbeResult {
    const prevStrict = this.strictMixnet;
    const prevTripped = this.killSwitchTripped;
    this.strictMixnet = true;
    this.killSwitchTripped = false;

    try {
      this.assertOutboundRequest({
        url: targetUrl,
        transport: "clearnet",
        flow: "anti_bypass_leak_probe",
        tunnelReady: true,
        allowClearnetBaseline: false,
      });

      return {
        passed: false,
        strictModeActive: true,
        attemptedUrl: targetUrl,
        blockedCode: null,
        clearnetBytesSent: 0,
        message: "Leak probe FAILED: clearnet bypass was not blocked.",
        checkedAt: new Date().toISOString(),
      };
    } catch (err) {
      if (err instanceof AntiBypassViolationError && err.code === "BLOCKED_CLEARNET_BYPASS") {
        return {
          passed: true,
          strictModeActive: true,
          attemptedUrl: targetUrl,
          blockedCode: err.code,
          clearnetBytesSent: 0,
          message: "Leak probe PASSED: unauthorized clearnet call intercepted with 0 bytes sent.",
          checkedAt: new Date().toISOString(),
        };
      }
      throw err;
    } finally {
      this.strictMixnet = prevStrict;
      this.killSwitchTripped = prevTripped;
    }
  }

  createGuardedEthersGetUrl(
    mixGetUrlFn: (req: EthersFetchRequest, cancel?: EthersCancelSignal) => Promise<EthersGetUrlResponse>,
    isTunnelReady: () => boolean,
    flowName = "ethers_json_rpc"
  ): (req: EthersFetchRequest, cancel?: EthersCancelSignal) => Promise<EthersGetUrlResponse> {
    return async (req: EthersFetchRequest, cancel?: EthersCancelSignal) => {
      this.assertOutboundRequest({
        url: req.url,
        transport: "mixnet",
        flow: flowName,
        tunnelReady: isTunnelReady(),
      });
      return mixGetUrlFn(req, cancel);
    };
  }

  getSnapshot(): GuardSnapshot {
    return {
      strictMixnet: this.strictMixnet,
      killSwitchTripped: this.killSwitchTripped,
      blockedAttempts: this.blockedAttempts,
      allowedMixnetCalls: this.allowedMixnetCalls,
      clearnetBaselineCalls: this.clearnetBaselineCalls,
      recentEvents: [...this.events],
    };
  }
}

const globalKey = "__cloakroute_privacy_guard__";
const g = globalThis as unknown as Record<string, PrivacyTransportGuard | undefined>;

export function getPrivacyGuard(): PrivacyTransportGuard {
  if (!g[globalKey]) {
    const defaultStrict = process.env.STRICT_MIXNET_DEFAULT !== "false";
    g[globalKey] = new PrivacyTransportGuard(defaultStrict);
  }
  return g[globalKey];
}
