import { NextResponse } from "next/server";
import {
  BSC_TESTNET_CHAIN_ID,
  WBNB_TESTNET_ADDRESS,
  getBscRpcUrl,
  getDefaultInspectAddress,
  getIpEchoUrl,
  isServerlessRuntime,
} from "@/lib/config";
import { getNymTunnelStatus } from "@/lib/nym-tunnel";
import { getPrivacyGuard } from "@/lib/privacy-guard";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = getPrivacyGuard();
  return NextResponse.json({
    ok: true,
    service: "cloakroute-bnb",
    network: {
      name: "BNB Smart Chain Testnet",
      chainId: BSC_TESTNET_CHAIN_ID,
      rpcUrl: getBscRpcUrl(),
      wbnbContract: WBNB_TESTNET_ADDRESS,
      defaultInspectAddress: getDefaultInspectAddress(),
      ipEchoUrl: getIpEchoUrl(),
    },
    runtime: {
      serverless: isServerlessRuntime(),
      sdk: "@nymproject/mix-fetch@3.1.2",
    },
    tunnel: getNymTunnelStatus(),
    guard: guard.getSnapshot(),
  });
}

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      strictMixnet?: boolean;
      resetKillSwitch?: boolean;
    };
    const guard = getPrivacyGuard();

    if (typeof body.strictMixnet === "boolean") {
      guard.setStrictMixnet(body.strictMixnet);
    }
    if (body.resetKillSwitch === true) {
      guard.resetKillSwitch();
    }

    return NextResponse.json({
      ok: true,
      guard: guard.getSnapshot(),
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Invalid request payload" },
      { status: 400 }
    );
  }
}
