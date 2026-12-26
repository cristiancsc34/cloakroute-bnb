import { NextResponse } from "next/server";
import { isAddress } from "ethers";
import { inspectBscAddressViaMixnet } from "@/lib/bsc-flows";
import { getDefaultInspectAddress } from "@/lib/config";
import { AntiBypassViolationError, getPrivacyGuard } from "@/lib/privacy-guard";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { address?: string };
    const address = body.address?.trim() || getDefaultInspectAddress();

    if (!isAddress(address)) {
      return NextResponse.json(
        { ok: false, error: `Invalid BSC Testnet address: ${address}` },
        { status: 400 }
      );
    }

    const inspection = await inspectBscAddressViaMixnet(address);
    return NextResponse.json({
      ok: true,
      inspection,
      guard: getPrivacyGuard().getSnapshot(),
    });
  } catch (err) {
    if (err instanceof AntiBypassViolationError) {
      return NextResponse.json(
        {
          ok: false,
          code: err.code,
          error: err.message,
          guard: getPrivacyGuard().getSnapshot(),
        },
        { status: 403 }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Mixnet inspection failed",
        guard: getPrivacyGuard().getSnapshot(),
      },
      { status: 500 }
    );
  }
}
