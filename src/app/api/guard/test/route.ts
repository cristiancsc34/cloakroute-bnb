import { NextResponse } from "next/server";
import { getBscRpcUrl } from "@/lib/config";
import { getPrivacyGuard } from "@/lib/privacy-guard";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { targetUrl?: string };
  const targetUrl = body.targetUrl?.trim() || getBscRpcUrl();
  const guard = getPrivacyGuard();

  const probe = guard.runLeakProbe(targetUrl);
  return NextResponse.json({
    ok: probe.passed,
    probe,
    guard: guard.getSnapshot(),
  });
}
