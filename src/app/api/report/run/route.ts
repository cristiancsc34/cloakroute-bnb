import { NextResponse } from "next/server";
import { isAddress } from "ethers";
import {
  formatRoutingReportMarkdown,
  generateLiveRoutingReport,
  saveRoutingReport,
} from "@/lib/routing-report";
import { getPrivacyGuard } from "@/lib/privacy-guard";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    let inspectAddress: string | undefined;
    try {
      const body = (await request.json()) as { inspectAddress?: string };
      if (body?.inspectAddress) {
        if (!isAddress(body.inspectAddress)) {
          return NextResponse.json(
            { ok: false, error: `Invalid EVM address: ${body.inspectAddress}` },
            { status: 400 }
          );
        }
        inspectAddress = body.inspectAddress;
      }
    } catch {
      // Optional JSON body
    }

    const report = await generateLiveRoutingReport({ inspectAddress });
    saveRoutingReport(report);

    return NextResponse.json({
      ok: true,
      report,
      markdown: formatRoutingReportMarkdown(report),
      guard: getPrivacyGuard().getSnapshot(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to run live routing report",
        guard: getPrivacyGuard().getSnapshot(),
      },
      { status: 500 }
    );
  }
}
