import fs from "node:fs";
import path from "node:path";
import {
  BSC_TESTNET_CHAIN_ID,
  getBscRpcUrl,
  getBundledReportPath,
  getDefaultInspectAddress,
  getIpEchoUrl,
  getRuntimeReportDir,
} from "./config";
import {
  type FlowExecutionResult,
  type FlowId,
  runBscChainBlockFlow,
  runIpEchoFlow,
  runTxGasSimulationFlow,
  runWalletBalanceNonceFlow,
  runWbnbContractReadFlow,
} from "./bsc-flows";
import { ensureNymTunnel } from "./nym-tunnel";
import { type LeakProbeResult, getPrivacyGuard } from "./privacy-guard";

export interface FlowComparisonRow {
  flowId: FlowId;
  label: string;
  endpoint: string;
  clearnet: FlowExecutionResult;
  mixnet: FlowExecutionResult;
  latencyDeltaMs: number;
  latencyMultiplier: number;
  verified: boolean;
}

export interface RoutingReport {
  reportId: string;
  generatedAt: string;
  network: {
    name: string;
    chainId: number;
    rpcUrl: string;
    inspectAddress: string;
  };
  nym: {
    sdkPackage: string;
    tunnelSetupMs: number;
    tunnelState: string;
  };
  ipComparison: {
    echoService: string;
    clearnetIp: string;
    mixnetIp: string;
    ipMasked: boolean;
  };
  antiBypassCheck: LeakProbeResult;
  flows: FlowComparisonRow[];
  summary: {
    totalFlows: number;
    mixnetCoveredFlows: number;
    coveragePercent: number;
    medianClearnetLatencyMs: number;
    medianMixnetLatencyMs: number;
    verdict: "PASS" | "FAIL";
  };
}

export function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export async function generateLiveRoutingReport(options?: {
  inspectAddress?: string;
  rpcUrl?: string;
  ipEchoUrl?: string;
}): Promise<RoutingReport> {
  const inspectAddress = options?.inspectAddress || getDefaultInspectAddress();
  const rpcUrl = options?.rpcUrl || getBscRpcUrl();
  const ipEchoUrl = options?.ipEchoUrl || getIpEchoUrl();

  const guard = getPrivacyGuard();
  const tunnelStatus = await ensureNymTunnel();

  const runners: Array<{
    flowId: FlowId;
    run: (transport: "clearnet" | "mixnet") => Promise<FlowExecutionResult>;
  }> = [
    { flowId: "ip_echo", run: (t) => runIpEchoFlow(t, ipEchoUrl) },
    { flowId: "bsc_chain_block", run: (t) => runBscChainBlockFlow(t, rpcUrl) },
    { flowId: "wallet_balance_nonce", run: (t) => runWalletBalanceNonceFlow(t, inspectAddress, rpcUrl) },
    { flowId: "wbnb_contract_read", run: (t) => runWbnbContractReadFlow(t, inspectAddress, rpcUrl) },
    { flowId: "tx_gas_simulation", run: (t) => runTxGasSimulationFlow(t, inspectAddress, rpcUrl) },
  ];

  const rows: FlowComparisonRow[] = [];

  for (const item of runners) {
    const clearnet = await item.run("clearnet");
    const mixnet = await item.run("mixnet");
    const latencyDeltaMs = mixnet.latencyMs - clearnet.latencyMs;
    const latencyMultiplier =
      clearnet.latencyMs > 0 ? Number((mixnet.latencyMs / clearnet.latencyMs).toFixed(2)) : 0;

    rows.push({
      flowId: item.flowId,
      label: mixnet.label,
      endpoint: mixnet.endpoint,
      clearnet,
      mixnet,
      latencyDeltaMs,
      latencyMultiplier,
      verified: clearnet.ok && mixnet.ok,
    });
  }

  const ipRow = rows.find((r) => r.flowId === "ip_echo");
  const clearnetIp = String(ipRow?.clearnet.data.ip ?? "");
  const mixnetIp = String(ipRow?.mixnet.data.ip ?? "");
  const ipMasked =
    Boolean(clearnetIp && mixnetIp) && guard.verifyExitIpDistinct(clearnetIp, mixnetIp, ipEchoUrl);

  const antiBypassCheck = guard.runLeakProbe(rpcUrl);

  const mixnetCoveredFlows = rows.filter((r) => r.mixnet.ok).length;
  const coveragePercent = Math.round((mixnetCoveredFlows / rows.length) * 100);
  const medianClearnetLatencyMs = computeMedian(rows.map((r) => r.clearnet.latencyMs));
  const medianMixnetLatencyMs = computeMedian(rows.map((r) => r.mixnet.latencyMs));

  const verdict: "PASS" | "FAIL" =
    ipMasked && antiBypassCheck.passed && mixnetCoveredFlows === rows.length ? "PASS" : "FAIL";

  return {
    reportId: `cr_${Date.now()}`,
    generatedAt: new Date().toISOString(),
    network: {
      name: "BNB Smart Chain Testnet",
      chainId: BSC_TESTNET_CHAIN_ID,
      rpcUrl,
      inspectAddress,
    },
    nym: {
      sdkPackage: "@nymproject/mix-fetch@3.1.2",
      tunnelSetupMs: tunnelStatus.setupLatencyMs ?? 0,
      tunnelState: tunnelStatus.state,
    },
    ipComparison: {
      echoService: ipEchoUrl,
      clearnetIp,
      mixnetIp,
      ipMasked,
    },
    antiBypassCheck,
    flows: rows,
    summary: {
      totalFlows: rows.length,
      mixnetCoveredFlows,
      coveragePercent,
      medianClearnetLatencyMs,
      medianMixnetLatencyMs,
      verdict,
    },
  };
}

export function formatRoutingReportMarkdown(report: RoutingReport): string {
  const lines: string[] = [
    "# CloakRoute BNB: Automated Nym Mixnet Routing Report",
    "",
    `- **Report ID**: \`${report.reportId}\``,
    `- **Generated At**: ${report.generatedAt}`,
    `- **Network**: ${report.network.name} (Chain ID ${report.network.chainId})`,
    `- **RPC Endpoint**: ${report.network.rpcUrl}`,
    `- **Nym Transport**: ${report.nym.sdkPackage} (tunnel setup: ${report.nym.tunnelSetupMs} ms)`,
    `- **Overall Verdict**: **${report.summary.verdict}** (${report.summary.mixnetCoveredFlows}/${report.summary.totalFlows} flows routed via Nym mixnet, ${report.summary.coveragePercent}% coverage)`,
    "",
    "## 1. Origin IP Comparison (Echo Service)",
    "",
    "| Transport | Echo Service | Observed IP | Status |",
    "| --- | --- | --- | --- |",
    `| Clearnet (Baseline) | ${report.ipComparison.echoService} | \`${report.ipComparison.clearnetIp}\` | Origin exposed |`,
    `| Nym Mixnet | ${report.ipComparison.echoService} | \`${report.ipComparison.mixnetIp}\` | ${report.ipComparison.ipMasked ? "MASKED (distinct exit IP)" : "FAILED"} |`,
    "",
    "## 2. Anti-Bypass IP Guard Verification",
    "",
    `- **Strict Mixnet Mode**: ${report.antiBypassCheck.strictModeActive ? "ENABLED" : "DISABLED"}`,
    `- **Leak Probe Target**: ${report.antiBypassCheck.attemptedUrl}`,
    `- **Guard Decision**: ${report.antiBypassCheck.passed ? "BLOCKED" : "FAILED"} (\`${report.antiBypassCheck.blockedCode ?? "NONE"}\`)`,
    `- **Clearnet Bytes Sent During Probe**: ${report.antiBypassCheck.clearnetBytesSent}`,
    `- **Detail**: ${report.antiBypassCheck.message}`,
    "",
    "## 3. Mixnet vs Clearnet Flow Comparison (BSC Testnet)",
    "",
    "| Flow | Clearnet (ms) | Nym Mixnet (ms) | Delta (ms) | Mixnet Proof | Status |",
    "| --- | ---: | ---: | ---: | --- | --- |",
  ];

  for (const row of report.flows) {
    lines.push(
      `| ${row.label} | ${row.clearnet.latencyMs} | ${row.mixnet.latencyMs} | +${row.latencyDeltaMs} | ${row.mixnet.summary} | ${row.verified ? "PASS" : "FAIL"} |`
    );
  }

  lines.push(
    "",
    "## 4. Latency Summary",
    "",
    `- **Median Clearnet Latency**: ${report.summary.medianClearnetLatencyMs} ms`,
    `- **Median Nym Mixnet Latency**: ${report.summary.medianMixnetLatencyMs} ms`,
    `- **Privacy Overhead**: +${report.summary.medianMixnetLatencyMs - report.summary.medianClearnetLatencyMs} ms`,
    ""
  );

  return lines.join("\n");
}

export function saveRoutingReport(report: RoutingReport): { jsonPath: string; mdPath: string } {
  const dir = getRuntimeReportDir();
  fs.mkdirSync(dir, { recursive: true });
  const jsonPath = path.join(dir, "latest-routing-report.json");
  const mdPath = path.join(dir, "latest-routing-report.md");

  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  fs.writeFileSync(mdPath, formatRoutingReportMarkdown(report), "utf8");

  return { jsonPath, mdPath };
}

export function loadLatestRoutingReport(): RoutingReport | null {
  const runtimePath = path.join(getRuntimeReportDir(), "latest-routing-report.json");
  const bundledPath = getBundledReportPath();

  for (const candidate of [runtimePath, bundledPath]) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ candidate)) {
        const raw = fs.readFileSync(/*turbopackIgnore: true*/ candidate, "utf8");
        return JSON.parse(raw) as RoutingReport;
      }
    } catch {
      // Try next fallback
    }
  }
  return null;
}
