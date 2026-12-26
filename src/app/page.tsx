import DashboardClient from "@/components/DashboardClient";
import {
  BSC_TESTNET_CHAIN_ID,
  WBNB_TESTNET_ADDRESS,
  getBscRpcUrl,
  getDefaultInspectAddress,
} from "@/lib/config";
import { getNymTunnelStatus } from "@/lib/nym-tunnel";
import { getPrivacyGuard } from "@/lib/privacy-guard";
import { formatRoutingReportMarkdown, loadLatestRoutingReport } from "@/lib/routing-report";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const report = loadLatestRoutingReport();
  const markdown = report ? formatRoutingReportMarkdown(report) : "";
  const guard = getPrivacyGuard().getSnapshot();
  const tunnel = getNymTunnelStatus();

  return (
    <main className="min-h-screen bg-[#090b10]">
      <DashboardClient
        initialReport={report}
        initialMarkdown={markdown}
        initialStatus={{
          network: {
            name: "BNB Smart Chain Testnet",
            chainId: BSC_TESTNET_CHAIN_ID,
            rpcUrl: getBscRpcUrl(),
            wbnbContract: WBNB_TESTNET_ADDRESS,
            defaultInspectAddress: getDefaultInspectAddress(),
          },
          tunnel: {
            connected: tunnel.connected,
            state: tunnel.state,
            setupLatencyMs: tunnel.setupLatencyMs,
          },
          guard,
        }}
      />
    </main>
  );
}
