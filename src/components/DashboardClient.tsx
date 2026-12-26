"use client";

import { useState } from "react";
import type { RoutingReport } from "@/lib/routing-report";
import type { GuardSnapshot, LeakProbeResult } from "@/lib/privacy-guard";
import type { FlowExecutionResult } from "@/lib/bsc-flows";

interface InitialStatus {
  network: {
    name: string;
    chainId: number;
    rpcUrl: string;
    wbnbContract: string;
    defaultInspectAddress: string;
  };
  tunnel: {
    connected: boolean;
    state: string;
    setupLatencyMs: number | null;
  };
  guard: GuardSnapshot;
}

interface InspectionPayload {
  address: string;
  transport: "mixnet";
  chain: FlowExecutionResult;
  wallet: FlowExecutionResult;
  wbnb: FlowExecutionResult;
  gas: FlowExecutionResult;
}

export default function DashboardClient({
  initialReport,
  initialMarkdown,
  initialStatus,
}: {
  initialReport: RoutingReport | null;
  initialMarkdown: string;
  initialStatus: InitialStatus;
}) {
  const [report, setReport] = useState<RoutingReport | null>(initialReport);
  const [markdown, setMarkdown] = useState<string>(initialMarkdown);
  const [guard, setGuard] = useState<GuardSnapshot>(initialStatus.guard);
  const [runningReport, setRunningReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);

  const [inspectAddress, setInspectAddress] = useState(initialStatus.network.defaultInspectAddress);
  const [inspecting, setInspecting] = useState(false);
  const [inspection, setInspection] = useState<InspectionPayload | null>(null);
  const [inspectError, setInspectError] = useState<string | null>(null);

  const [probeLoading, setProbeLoading] = useState(false);
  const [lastProbe, setLastProbe] = useState<LeakProbeResult | null>(
    initialReport?.antiBypassCheck ?? null
  );

  async function handleToggleStrict() {
    const nextStrict = !guard.strictMixnet;
    const res = await fetch("/api/status", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ strictMixnet: nextStrict }),
    });
    const data = (await res.json()) as { ok: boolean; guard?: GuardSnapshot };
    if (data.ok && data.guard) {
      setGuard(data.guard);
    }
  }

  async function handleRunLiveReport() {
    setRunningReport(true);
    setReportError(null);
    try {
      const res = await fetch("/api/report/run", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ inspectAddress }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        report?: RoutingReport;
        markdown?: string;
        guard?: GuardSnapshot;
        error?: string;
      };
      if (!data.ok || !data.report) {
        throw new Error(data.error || "Live report run failed");
      }
      setReport(data.report);
      setMarkdown(data.markdown || "");
      setLastProbe(data.report.antiBypassCheck);
      if (data.guard) setGuard(data.guard);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : "Failed to run live report");
    } finally {
      setRunningReport(false);
    }
  }

  async function handleInspectAddress(e: React.FormEvent) {
    e.preventDefault();
    setInspecting(true);
    setInspectError(null);
    try {
      const res = await fetch("/api/bsc/inspect", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address: inspectAddress }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        inspection?: InspectionPayload;
        guard?: GuardSnapshot;
        error?: string;
      };
      if (!data.ok || !data.inspection) {
        throw new Error(data.error || "Inspection failed");
      }
      setInspection(data.inspection);
      if (data.guard) setGuard(data.guard);
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : "Inspection failed");
    } finally {
      setInspecting(false);
    }
  }

  async function handleRunLeakProbe() {
    setProbeLoading(true);
    try {
      const res = await fetch("/api/guard/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ targetUrl: initialStatus.network.rpcUrl }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        probe?: LeakProbeResult;
        guard?: GuardSnapshot;
      };
      if (data.probe) setLastProbe(data.probe);
      if (data.guard) setGuard(data.guard);
    } finally {
      setProbeLoading(false);
    }
  }

  function handleCopyMarkdown() {
    if (!markdown) return;
    navigator.clipboard.writeText(markdown).then(() => {
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 2000);
    });
  }

  function handleDownloadJson() {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cloakroute-routing-report-${report.reportId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="mb-8 flex flex-col gap-4 border-b border-zinc-800 pb-6 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
              Nym Mixnet Track
            </span>
            <span className="inline-flex items-center rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-300">
              BSC Testnet (Chain 97)
            </span>
            <span className="inline-flex items-center rounded-full border border-zinc-700 bg-zinc-900 px-2.5 py-0.5 font-mono text-xs text-zinc-300">
              @nymproject/mix-fetch@3.1.2
            </span>
          </div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            CloakRoute BNB
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-zinc-400">
            Network-layer privacy cockpit for BNB Smart Chain agents and treasury workflows.
            Routes ethers v6 JSON-RPC and API calls through the Nym mixnet with an anti-bypass IP
            kill-switch and automated Routing Reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleToggleStrict}
            className={`rounded-lg border px-3.5 py-2 text-xs font-medium transition ${
              guard.strictMixnet
                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                : "border-rose-500/50 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
            }`}
          >
            Kill-Switch: {guard.strictMixnet ? "STRICT MIXNET ON" : "STRICT MIXNET OFF"}
          </button>

          <button
            type="button"
            onClick={handleRunLiveReport}
            disabled={runningReport}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {runningReport ? "Running Live Nym Audit (~30s)..." : "Run Live Mixnet Audit"}
          </button>
        </div>
      </header>

      {reportError && (
        <div className="mb-6 rounded-lg border border-rose-500/40 bg-rose-950/40 p-4 text-sm text-rose-200">
          {reportError}
        </div>
      )}

      {/* KPI Strip */}
      <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Mixnet Flow Coverage
          </p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {report
              ? `${report.summary.mixnetCoveredFlows}/${report.summary.totalFlows} (${report.summary.coveragePercent}%)`
              : "Pending"}
          </p>
          <p className="mt-1 text-xs text-emerald-400">
            {report?.summary.verdict === "PASS"
              ? "All BSC Testnet flows verified"
              : "Run audit to verify"}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Origin vs Mixnet Exit IP
          </p>
          <div className="mt-2 font-mono text-xs text-zinc-200">
            <div>Clear: {report?.ipComparison.clearnetIp || "n/a"}</div>
            <div className="text-emerald-300">Mixnet: {report?.ipComparison.mixnetIp || "n/a"}</div>
          </div>
          <p className="mt-1 text-xs text-emerald-400">
            {report?.ipComparison.ipMasked ? "Exit IP isolated from origin" : "Unverified"}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Anti-Bypass IP Guard
          </p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {lastProbe?.passed ? "BLOCKED" : "CHECK"}
          </p>
          <p className="mt-1 font-mono text-xs text-zinc-400">
            {lastProbe?.blockedCode || "No probe yet"} (0 leak bytes)
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Median Latency (Mix vs Clear)
          </p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {report
              ? `${report.summary.medianMixnetLatencyMs} ms`
              : "n/a"}
          </p>
          <p className="mt-1 text-xs text-zinc-400">
            {report
              ? `Clearnet baseline: ${report.summary.medianClearnetLatencyMs} ms`
              : "Waiting for report"}
          </p>
        </div>
      </section>

      {/* Routing Report Comparison Table */}
      <section className="mb-8 rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Automated Routing Report: Mixnet vs Clearnet
            </h2>
            <p className="text-xs text-zinc-400">
              {report
                ? `Report ${report.reportId} generated at ${report.generatedAt} (tunnel setup ${report.nym.tunnelSetupMs} ms)`
                : "No report available yet."}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyMarkdown}
              disabled={!markdown}
              className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
            >
              {copiedMd ? "Copied Markdown" : "Copy Markdown"}
            </button>
            <button
              type="button"
              onClick={handleDownloadJson}
              disabled={!report}
              className="rounded-md border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700 disabled:opacity-50"
            >
              Download JSON
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400">
                <th className="py-2.5 pr-4 font-medium">Flow</th>
                <th className="py-2.5 pr-4 font-medium">Clearnet</th>
                <th className="py-2.5 pr-4 font-medium">Nym Mixnet</th>
                <th className="py-2.5 pr-4 font-medium">Overhead</th>
                <th className="py-2.5 pr-4 font-medium">Mixnet Proof (BSC Testnet)</th>
                <th className="py-2.5 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {report?.flows.map((row) => (
                <tr key={row.flowId} className="hover:bg-zinc-800/30">
                  <td className="py-3 pr-4 font-medium text-zinc-100">{row.label}</td>
                  <td className="py-3 pr-4 font-mono text-zinc-300">{row.clearnet.latencyMs} ms</td>
                  <td className="py-3 pr-4 font-mono text-emerald-300">{row.mixnet.latencyMs} ms</td>
                  <td className="py-3 pr-4 font-mono text-amber-300">+{row.latencyDeltaMs} ms</td>
                  <td className="py-3 pr-4 font-mono text-zinc-300">{row.mixnet.summary}</td>
                  <td className="py-3">
                    <span
                      className={`inline-flex rounded px-2 py-0.5 text-[11px] font-semibold ${
                        row.verified
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-rose-500/15 text-rose-300"
                      }`}
                    >
                      {row.verified ? "PASS" : "FAIL"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Two-Column Interactive Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Interactive BSC Testnet Mixnet Inspector */}
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
          <h2 className="text-base font-semibold text-white">
            Private BSC Testnet Inspector (Mixnet Only)
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Query any BSC Testnet wallet or contract via ethers v6 + Nym mixGetUrl without exposing
            your origin IP to the RPC node.
          </p>

          <form onSubmit={handleInspectAddress} className="mt-4 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={inspectAddress}
              onChange={(e) => setInspectAddress(e.target.value)}
              placeholder="0x..."
              className="flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono text-xs text-zinc-100 focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={inspecting}
              className="rounded-lg bg-zinc-100 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-white disabled:opacity-60"
            >
              {inspecting ? "Routing via Nym..." : "Inspect via Mixnet"}
            </button>
          </form>

          {inspectError && (
            <p className="mt-3 rounded border border-rose-500/40 bg-rose-950/40 p-2.5 text-xs text-rose-200">
              {inspectError}
            </p>
          )}

          {inspection && (
            <div className="mt-4 space-y-2.5 rounded-lg border border-zinc-800 bg-zinc-950/70 p-3.5 font-mono text-xs">
              <div className="flex justify-between text-zinc-300">
                <span className="text-zinc-500">Chain / Block</span>
                <span>{inspection.chain.summary}</span>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span className="text-zinc-500">tBNB Balance / Nonce</span>
                <span>{inspection.wallet.summary}</span>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span className="text-zinc-500">WBNB BEP-20</span>
                <span>{inspection.wbnb.summary}</span>
              </div>
              <div className="flex justify-between text-zinc-300">
                <span className="text-zinc-500">Gas / Offline Tx</span>
                <span>{inspection.gas.summary}</span>
              </div>
            </div>
          )}
        </section>

        {/* Anti-Bypass Guard Console */}
        <section className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">
                Anti-Bypass IP Guard &amp; Audit Log
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Verifies unauthorized clearnet calls are blocked before leaving the process.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunLeakProbe}
              disabled={probeLoading}
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20 disabled:opacity-60"
            >
              {probeLoading ? "Probing..." : "Trigger Leak Probe"}
            </button>
          </div>

          {lastProbe && (
            <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3 text-xs">
              <div className="flex items-center justify-between font-mono">
                <span className="font-semibold text-emerald-300">
                  {lastProbe.passed ? "PROBE BLOCKED (PASS)" : "LEAK DETECTED (FAIL)"}
                </span>
                <span className="text-zinc-400">{lastProbe.blockedCode}</span>
              </div>
              <p className="mt-1 text-zinc-300">{lastProbe.message}</p>
            </div>
          )}

          <div className="mt-4 grid grid-cols-3 gap-2 text-center font-mono text-xs">
            <div className="rounded border border-zinc-800 bg-zinc-950/60 p-2">
              <div className="text-zinc-500">Mixnet Calls</div>
              <div className="mt-0.5 text-sm font-semibold text-emerald-300">
                {guard.allowedMixnetCalls}
              </div>
            </div>
            <div className="rounded border border-zinc-800 bg-zinc-950/60 p-2">
              <div className="text-zinc-500">Blocked Leaks</div>
              <div className="mt-0.5 text-sm font-semibold text-amber-300">
                {guard.blockedAttempts}
              </div>
            </div>
            <div className="rounded border border-zinc-800 bg-zinc-950/60 p-2">
              <div className="text-zinc-500">Baselines</div>
              <div className="mt-0.5 text-sm font-semibold text-zinc-300">
                {guard.clearnetBaselineCalls}
              </div>
            </div>
          </div>

          <div className="mt-4 max-h-44 overflow-y-auto rounded border border-zinc-800 bg-zinc-950/70 p-2.5 font-mono text-[11px]">
            {guard.recentEvents.length === 0 ? (
              <p className="text-zinc-500">
                Trigger a leak probe or run a live mixnet query to populate live guard events.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {guard.recentEvents.slice(0, 12).map((evt) => (
                  <li key={evt.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={
                        evt.action === "BLOCKED_BYPASS" || evt.action === "KILL_SWITCH_TRIPPED"
                          ? "text-amber-300"
                          : evt.action === "ALLOWED_MIXNET"
                            ? "text-emerald-300"
                            : "text-zinc-400"
                      }
                    >
                      [{evt.action}] {evt.flow}
                    </span>
                    <span className="text-zinc-500">{evt.targetHost}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
