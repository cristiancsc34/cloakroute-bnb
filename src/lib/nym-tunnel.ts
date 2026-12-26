import {
  setupMixTunnel,
  mixFetch,
  mixGetUrl,
  getTunnelState,
  disconnectMixTunnel,
} from "@nymproject/mix-fetch";
import { FetchRequest, JsonRpcProvider, Network } from "ethers";
import { BSC_TESTNET_CHAIN_ID, BSC_TESTNET_NETWORK_NAME, getBscRpcUrl } from "./config";
import { getPrivacyGuard } from "./privacy-guard";

export interface TunnelStatus {
  connected: boolean;
  state: string;
  setupLatencyMs: number | null;
  connectedAt: string | null;
  lastError: string | null;
}

interface TunnelTracker {
  setupPromise: Promise<TunnelStatus> | null;
  connected: boolean;
  setupLatencyMs: number | null;
  connectedAt: string | null;
  lastError: string | null;
}

const trackerKey = "__cloakroute_nym_tunnel__";
const g = globalThis as unknown as Record<string, TunnelTracker | undefined>;

function getTracker(): TunnelTracker {
  if (!g[trackerKey]) {
    g[trackerKey] = {
      setupPromise: null,
      connected: false,
      setupLatencyMs: null,
      connectedAt: null,
      lastError: null,
    };
  }
  return g[trackerKey];
}

export function getNymTunnelStatus(): TunnelStatus {
  const tracker = getTracker();
  let rawState = "disconnected";
  try {
    rawState = String(getTunnelState());
  } catch {
    rawState = tracker.connected ? "connected" : "disconnected";
  }

  return {
    connected: tracker.connected || rawState === "connected" || rawState === "ready",
    state: rawState,
    setupLatencyMs: tracker.setupLatencyMs,
    connectedAt: tracker.connectedAt,
    lastError: tracker.lastError,
  };
}

export async function ensureNymTunnel(): Promise<TunnelStatus> {
  const tracker = getTracker();
  if (tracker.connected) {
    return getNymTunnelStatus();
  }
  if (tracker.setupPromise) {
    return tracker.setupPromise;
  }

  tracker.setupPromise = (async () => {
    const start = Date.now();
    try {
      await setupMixTunnel();
      tracker.connected = true;
      tracker.setupLatencyMs = Date.now() - start;
      tracker.connectedAt = new Date().toISOString();
      tracker.lastError = null;
      return getNymTunnelStatus();
    } catch (err) {
      tracker.connected = false;
      tracker.lastError = err instanceof Error ? err.message : String(err);
      throw err;
    } finally {
      tracker.setupPromise = null;
    }
  })();

  return tracker.setupPromise;
}

export async function closeNymTunnel(): Promise<void> {
  const tracker = getTracker();
  try {
    await disconnectMixTunnel();
  } catch {
    // Ignore close errors if already disconnected
  }
  tracker.connected = false;
  tracker.setupPromise = null;
}

export async function guardedMixFetch(
  url: string,
  init: RequestInit | undefined,
  flowName: string
): Promise<Response> {
  const status = await ensureNymTunnel();
  const guard = getPrivacyGuard();
  guard.assertOutboundRequest({
    url,
    transport: "mixnet",
    flow: flowName,
    tunnelReady: status.connected,
  });
  return mixFetch(url, init);
}

export async function clearnetBaselineFetch(
  url: string,
  init: RequestInit | undefined,
  flowName: string
): Promise<Response> {
  const guard = getPrivacyGuard();
  guard.assertOutboundRequest({
    url,
    transport: "clearnet",
    flow: flowName,
    tunnelReady: getNymTunnelStatus().connected,
    allowClearnetBaseline: true,
  });
  return fetch(url, init);
}

export async function createBscProvider(
  transport: "mixnet" | "clearnet",
  flowName: string,
  rpcUrl = getBscRpcUrl()
): Promise<JsonRpcProvider> {
  const bscNetwork = new Network(BSC_TESTNET_NETWORK_NAME, BSC_TESTNET_CHAIN_ID);
  const request = new FetchRequest(rpcUrl);
  request.timeout = 30000;

  if (transport === "mixnet") {
    const status = await ensureNymTunnel();
    const guard = getPrivacyGuard();
    request.getUrlFunc = guard.createGuardedEthersGetUrl(
      mixGetUrl,
      () => status.connected && getNymTunnelStatus().connected,
      flowName
    );
  } else {
    const guard = getPrivacyGuard();
    guard.assertOutboundRequest({
      url: rpcUrl,
      transport: "clearnet",
      flow: flowName,
      tunnelReady: getNymTunnelStatus().connected,
      allowClearnetBaseline: true,
    });
  }

  return new JsonRpcProvider(request, bscNetwork, {
    staticNetwork: bscNetwork,
    batchMaxCount: 1,
  });
}
