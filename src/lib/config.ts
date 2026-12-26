import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const BSC_TESTNET_CHAIN_ID = 97;
export const BSC_TESTNET_CHAIN_ID_HEX = "0x61";
export const BSC_TESTNET_NETWORK_NAME = "bnb-testnet";

// Official Wrapped BNB (WBNB) contract on BSC Testnet
export const WBNB_TESTNET_ADDRESS = "0xae13d989daC2f0dEbFf460aC112a837C89BAa7cd";

// Well-known BSC Testnet burn/sink address for safe zero-cost gas estimation
export const SAFE_SIMULATION_RECIPIENT = "0x000000000000000000000000000000000000dEaD";

export function getBscRpcUrl(): string {
  return process.env.BSC_TESTNET_RPC_URL?.trim() || "https://bsc-testnet-rpc.publicnode.com";
}

export function getIpEchoUrl(): string {
  return process.env.IP_ECHO_URL?.trim() || "https://api.ipify.org?format=json";
}

export function getDefaultInspectAddress(): string {
  return process.env.DEFAULT_INSPECT_ADDRESS?.trim() || WBNB_TESTNET_ADDRESS;
}

export function isServerlessRuntime(): boolean {
  return process.env.VERCEL === "1" || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
}

export function getRuntimeReportDir(): string {
  if (isServerlessRuntime()) {
    return path.join(os.tmpdir(), "cloakroute-bnb");
  }
  const localReportsDir = path.join(process.cwd(), "reports");
  try {
    fs.mkdirSync(localReportsDir, { recursive: true });
    fs.accessSync(localReportsDir, fs.constants.W_OK);
    return localReportsDir;
  } catch {
    return path.join(os.tmpdir(), "cloakroute-bnb");
  }
}

export function getBundledReportPath(): string {
  return path.join(process.cwd(), "reports", "latest-routing-report.json");
}
