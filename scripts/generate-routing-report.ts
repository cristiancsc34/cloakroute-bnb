import {
  formatRoutingReportMarkdown,
  generateLiveRoutingReport,
  saveRoutingReport,
} from "../src/lib/routing-report";
import { closeNymTunnel } from "../src/lib/nym-tunnel";

async function main() {
  console.log("[cloakroute-bnb] Starting live Nym mixnet vs clearnet Routing Report on BSC Testnet...");
  const report = await generateLiveRoutingReport();
  const { jsonPath, mdPath } = saveRoutingReport(report);

  console.log("\n" + formatRoutingReportMarkdown(report));
  console.log(`[cloakroute-bnb] Saved JSON: ${jsonPath}`);
  console.log(`[cloakroute-bnb] Saved Markdown: ${mdPath}`);
  console.log(`[cloakroute-bnb] Verdict: ${report.summary.verdict}`);

  await closeNymTunnel();
  process.exit(report.summary.verdict === "PASS" ? 0 : 1);
}

main().catch(async (err) => {
  console.error("[cloakroute-bnb] Report generation failed:", err);
  await closeNymTunnel();
  process.exit(1);
});
