import { describe, expect, it } from "vitest";
import {
  computeMedian,
  formatRoutingReportMarkdown,
  loadLatestRoutingReport,
} from "@/lib/routing-report";

describe("Routing Report utilities", () => {
  it("computes median latency accurately for odd and even arrays", () => {
    expect(computeMedian([])).toBe(0);
    expect(computeMedian([50, 90, 70])).toBe(70);
    expect(computeMedian([50, 70, 90, 110])).toBe(80);
  });

  it("loads the verified bundled routing report and formats valid Markdown without em dashes", () => {
    const report = loadLatestRoutingReport();
    expect(report).not.toBeNull();
    if (!report) return;

    expect(report.summary.verdict).toBe("PASS");
    expect(report.summary.totalFlows).toBeGreaterThanOrEqual(3);
    expect(report.summary.mixnetCoveredFlows).toBe(report.summary.totalFlows);
    expect(report.ipComparison.ipMasked).toBe(true);
    expect(report.ipComparison.clearnetIp).not.toBe(report.ipComparison.mixnetIp);
    expect(report.antiBypassCheck.passed).toBe(true);

    const md = formatRoutingReportMarkdown(report);
    expect(md).toContain("CloakRoute BNB: Automated Nym Mixnet Routing Report");
    expect(md).toContain("Origin IP Comparison");
    expect(md).toContain("Anti-Bypass IP Guard Verification");
    expect(md).toContain("Mixnet vs Clearnet Flow Comparison");
    expect(md).not.toContain("\u2014");
  });
});
