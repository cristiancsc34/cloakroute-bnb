import { Contract, Wallet, formatEther, formatUnits, isAddress, parseEther } from "ethers";
import {
  BSC_TESTNET_CHAIN_ID,
  SAFE_SIMULATION_RECIPIENT,
  WBNB_TESTNET_ADDRESS,
  getBscRpcUrl,
  getDefaultInspectAddress,
  getIpEchoUrl,
} from "./config";
import { clearnetBaselineFetch, createBscProvider, guardedMixFetch } from "./nym-tunnel";
import type { TransportKind } from "./privacy-guard";

const ERC20_READ_ABI = [
  "function symbol() view returns (string)",
  "function decimals() view returns (uint8)",
  "function totalSupply() view returns (uint256)",
  "function balanceOf(address owner) view returns (uint256)",
];

export type FlowId =
  | "ip_echo"
  | "bsc_chain_block"
  | "wallet_balance_nonce"
  | "wbnb_contract_read"
  | "tx_gas_simulation";

export interface FlowExecutionResult {
  flowId: FlowId;
  label: string;
  endpoint: string;
  transport: TransportKind;
  ok: boolean;
  latencyMs: number;
  summary: string;
  data: Record<string, string | number | boolean | null>;
  error?: string;
}

export async function runIpEchoFlow(
  transport: TransportKind,
  echoUrl = getIpEchoUrl()
): Promise<FlowExecutionResult> {
  const started = Date.now();
  try {
    const res =
      transport === "mixnet"
        ? await guardedMixFetch(echoUrl, { method: "GET" }, "ip_echo")
        : await clearnetBaselineFetch(echoUrl, { method: "GET" }, "ip_echo");

    if (!res.ok) {
      throw new Error(`IP echo HTTP ${res.status}`);
    }

    const payload = (await res.json()) as { ip?: string };
    const ip = payload.ip?.trim() ?? "";
    if (!ip) {
      throw new Error("IP echo response did not contain an ip field");
    }

    return {
      flowId: "ip_echo",
      label: "Origin IP Echo Verification",
      endpoint: echoUrl,
      transport,
      ok: true,
      latencyMs: Date.now() - started,
      summary: `Observed IP ${ip}`,
      data: { ip },
    };
  } catch (err) {
    return {
      flowId: "ip_echo",
      label: "Origin IP Echo Verification",
      endpoint: echoUrl,
      transport,
      ok: false,
      latencyMs: Date.now() - started,
      summary: "IP echo failed",
      data: {},
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function runBscChainBlockFlow(
  transport: TransportKind,
  rpcUrl = getBscRpcUrl()
): Promise<FlowExecutionResult> {
  const started = Date.now();
  try {
    const provider = await createBscProvider(transport, "bsc_chain_block", rpcUrl);
    const [chainIdHex, blockNumber] = await Promise.all([
      provider.send("eth_chainId", []) as Promise<string>,
      provider.getBlockNumber(),
    ]);
    const chainId = Number.parseInt(chainIdHex, 16);

    return {
      flowId: "bsc_chain_block",
      label: "BSC Testnet Chain ID & Head Block",
      endpoint: rpcUrl,
      transport,
      ok: chainId === BSC_TESTNET_CHAIN_ID && blockNumber > 0,
      latencyMs: Date.now() - started,
      summary: `Chain ${chainId} (${chainIdHex}), Block #${blockNumber}`,
      data: {
        chainId,
        chainIdHex,
        blockNumber,
      },
    };
  } catch (err) {
    return {
      flowId: "bsc_chain_block",
      label: "BSC Testnet Chain ID & Head Block",
      endpoint: rpcUrl,
      transport,
      ok: false,
      latencyMs: Date.now() - started,
      summary: "Chain sync failed",
      data: {},
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function runWalletBalanceNonceFlow(
  transport: TransportKind,
  address = getDefaultInspectAddress(),
  rpcUrl = getBscRpcUrl()
): Promise<FlowExecutionResult> {
  const started = Date.now();
  try {
    if (!isAddress(address)) {
      throw new Error(`Invalid EVM address: ${address}`);
    }
    const provider = await createBscProvider(transport, "wallet_balance_nonce", rpcUrl);
    const [balanceWei, nonce] = await Promise.all([
      provider.getBalance(address),
      provider.getTransactionCount(address),
    ]);
    const balanceTbnb = Number.parseFloat(formatEther(balanceWei)).toFixed(6);

    return {
      flowId: "wallet_balance_nonce",
      label: "BSC Wallet Balance & Nonce Lookup",
      endpoint: rpcUrl,
      transport,
      ok: true,
      latencyMs: Date.now() - started,
      summary: `${balanceTbnb} tBNB, nonce ${nonce}`,
      data: {
        address,
        balanceWei: balanceWei.toString(),
        balanceTbnb,
        nonce,
      },
    };
  } catch (err) {
    return {
      flowId: "wallet_balance_nonce",
      label: "BSC Wallet Balance & Nonce Lookup",
      endpoint: rpcUrl,
      transport,
      ok: false,
      latencyMs: Date.now() - started,
      summary: "Wallet inspection failed",
      data: {},
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function runWbnbContractReadFlow(
  transport: TransportKind,
  holderAddress = getDefaultInspectAddress(),
  rpcUrl = getBscRpcUrl()
): Promise<FlowExecutionResult> {
  const started = Date.now();
  try {
    if (!isAddress(holderAddress)) {
      throw new Error(`Invalid EVM address: ${holderAddress}`);
    }
    const provider = await createBscProvider(transport, "wbnb_contract_read", rpcUrl);
    const wbnb = new Contract(WBNB_TESTNET_ADDRESS, ERC20_READ_ABI, provider);

    const [symbol, decimalsRaw, totalSupplyRaw, holderBalanceRaw] = await Promise.all([
      wbnb.symbol() as Promise<string>,
      wbnb.decimals() as Promise<bigint>,
      wbnb.totalSupply() as Promise<bigint>,
      wbnb.balanceOf(holderAddress) as Promise<bigint>,
    ]);

    const decimals = Number(decimalsRaw);
    const totalSupply = Number.parseFloat(formatUnits(totalSupplyRaw, decimals)).toFixed(2);
    const holderBalance = Number.parseFloat(formatUnits(holderBalanceRaw, decimals)).toFixed(4);

    return {
      flowId: "wbnb_contract_read",
      label: "BEP-20 Contract Read (WBNB Testnet)",
      endpoint: rpcUrl,
      transport,
      ok: symbol === "WBNB" && decimals === 18,
      latencyMs: Date.now() - started,
      summary: `${symbol} (dec ${decimals}), supply ${totalSupply}`,
      data: {
        contract: WBNB_TESTNET_ADDRESS,
        symbol,
        decimals,
        totalSupply,
        holderAddress,
        holderBalance,
      },
    };
  } catch (err) {
    return {
      flowId: "wbnb_contract_read",
      label: "BEP-20 Contract Read (WBNB Testnet)",
      endpoint: rpcUrl,
      transport,
      ok: false,
      latencyMs: Date.now() - started,
      summary: "BEP-20 contract read failed",
      data: {},
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function runTxGasSimulationFlow(
  transport: TransportKind,
  fromAddress = getDefaultInspectAddress(),
  rpcUrl = getBscRpcUrl()
): Promise<FlowExecutionResult> {
  const started = Date.now();
  try {
    if (!isAddress(fromAddress)) {
      throw new Error(`Invalid EVM address: ${fromAddress}`);
    }
    const provider = await createBscProvider(transport, "tx_gas_simulation", rpcUrl);
    const [feeData, gasLimit] = await Promise.all([
      provider.getFeeData(),
      provider.estimateGas({
        from: fromAddress,
        to: SAFE_SIMULATION_RECIPIENT,
        value: parseEther("0"),
      }),
    ]);

    const gasPriceWei = feeData.gasPrice ?? BigInt(0);
    const gasPriceGwei = Number.parseFloat(formatUnits(gasPriceWei, "gwei")).toFixed(3);
    const estimatedFeeTbnb = formatEther(gasPriceWei * gasLimit);

    // Offline ephemeral EIP-155 signed payload demonstration (never broadcast, $0 cost)
    const ephemeralSigner = Wallet.createRandom();
    const signedOfflinePayload = await ephemeralSigner.signTransaction({
      to: SAFE_SIMULATION_RECIPIENT,
      value: parseEther("0"),
      gasLimit,
      gasPrice: gasPriceWei || BigInt(3_000_000_000),
      nonce: 0,
      chainId: BSC_TESTNET_CHAIN_ID,
    });

    return {
      flowId: "tx_gas_simulation",
      label: "Gas Fee & Offline Signed Tx Simulation",
      endpoint: rpcUrl,
      transport,
      ok: gasLimit >= BigInt(21000),
      latencyMs: Date.now() - started,
      summary: `${gasLimit.toString()} gas @ ${gasPriceGwei} gwei (signed offline)`,
      data: {
        fromAddress,
        toAddress: SAFE_SIMULATION_RECIPIENT,
        gasLimit: gasLimit.toString(),
        gasPriceGwei,
        estimatedFeeTbnb,
        ephemeralSigner: ephemeralSigner.address,
        signedTxPrefix: `${signedOfflinePayload.slice(0, 22)}...`,
      },
    };
  } catch (err) {
    return {
      flowId: "tx_gas_simulation",
      label: "Gas Fee & Offline Signed Tx Simulation",
      endpoint: rpcUrl,
      transport,
      ok: false,
      latencyMs: Date.now() - started,
      summary: "Tx gas simulation failed",
      data: {},
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function inspectBscAddressViaMixnet(address: string): Promise<{
  address: string;
  transport: "mixnet";
  chain: FlowExecutionResult;
  wallet: FlowExecutionResult;
  wbnb: FlowExecutionResult;
  gas: FlowExecutionResult;
}> {
  if (!isAddress(address)) {
    throw new Error(`Invalid BSC Testnet address: ${address}`);
  }

  const chain = await runBscChainBlockFlow("mixnet");
  const wallet = await runWalletBalanceNonceFlow("mixnet", address);
  const wbnb = await runWbnbContractReadFlow("mixnet", address);
  const gas = await runTxGasSimulationFlow("mixnet", address);

  return {
    address,
    transport: "mixnet",
    chain,
    wallet,
    wbnb,
    gas,
  };
}
