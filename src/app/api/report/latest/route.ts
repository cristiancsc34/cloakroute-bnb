import { NextResponse } from "next/server";
import { formatRoutingReportMarkdown, loadLatestRoutingReport } from "@/lib/routing-report";

export const dynamic = "force-dynamic";

export async function GET() {
  const report = loadLatestRoutingReport();
  if (!report) {
    return NextResponse.json(
      { ok: false, error: "No routing report has been generated yet. Run POST /api/report/run or pnpm report." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    report,
    markdown: formatRoutingReportMarkdown(report),
  });
}
