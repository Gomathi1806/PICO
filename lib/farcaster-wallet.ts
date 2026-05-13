"use client";

import { sdk } from "@farcaster/miniapp-sdk";
import { x402Client } from "@x402/core/client";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { wrapFetchWithPayment } from "@x402/fetch";
import { createWalletClient, custom, publicActions, type WalletClient } from "viem";
import { base, baseSepolia, unichain, unichainSepolia } from "viem/chains";

const RAW_NETWORK = (process.env.NEXT_PUBLIC_X402_NETWORK ?? "base-sepolia").trim();

export type SupportedNetwork = "base" | "base-sepolia" | "unichain" | "unichain-sepolia";

function resolveNetwork(raw: string): SupportedNetwork {
  const lower = raw.toLowerCase();
  if (lower === "base" || lower === "eip155:8453") return "base";
  if (lower === "unichain" || lower === "eip155:130") return "unichain";
  if (lower === "unichain-sepolia" || lower === "eip155:1301") return "unichain-sepolia";
  return "base-sepolia"; // default
}

const DEFAULT_RESOLVED = resolveNetwork(RAW_NETWORK);

const CHAIN_MAP = {
  "base": { viemChain: base, chainIdHex: "0x2105" },           // 8453
  "base-sepolia": { viemChain: baseSepolia, chainIdHex: "0x14a34" }, // 84532
  "unichain": { viemChain: unichain, chainIdHex: "0x82" },     // 130
  "unichain-sepolia": { viemChain: unichainSepolia, chainIdHex: "0x515" }, // 1301
} as const;

type FetchWithPay = ReturnType<typeof wrapFetchWithPayment>;

export type ConnectedWallet = {
  address: `0x${string}`;
  walletClient: WalletClient;
  fetchWithPay: FetchWithPay;
};

// Don't cache — always reconnect so network switches are picked up.
let cached: ConnectedWallet | null = null;
let cachedNetwork: SupportedNetwork | null = null;

export async function getConnectedWallet(requestedNetwork?: SupportedNetwork): Promise<ConnectedWallet> {
  const network = requestedNetwork || DEFAULT_RESOLVED;
  
  if (cached && cachedNetwork === network) return cached;

  const provider = await sdk.wallet.getEthereumProvider();
  if (!provider) {
    throw new Error(
      "No Ethereum wallet available. Open this Mini App inside a Farcaster client.",
    );
  }

  const { viemChain: chain, chainIdHex: CHAIN_ID_HEX } = CHAIN_MAP[network];

  // Ensure the wallet is on the correct chain before requesting accounts.
  try {
    const currentChain = await provider.request({ method: "eth_chainId" }) as string;
    if (currentChain.toLowerCase() !== CHAIN_ID_HEX.toLowerCase()) {
      await provider.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: CHAIN_ID_HEX }],
      });
    }
  } catch {
    // Ignore switch errors — the sign call will fail naturally if chain is wrong.
  }

  const accounts = (await provider.request({
    method: "eth_requestAccounts",
  })) as `0x${string}`[];
  const address = accounts[0];
  if (!address) throw new Error("Wallet did not return an address.");

  const walletClient = createWalletClient({
    account: address,
    chain,
    transport: custom(provider),
  });

  const extended = walletClient.extend(publicActions);

  const signer = {
    address,
    async signTypedData(msg: {
      domain: Record<string, unknown>;
      types: Record<string, unknown>;
      primaryType: string;
      message: Record<string, unknown>;
    }) {
      try {
        return await extended.signTypedData({
          ...msg,
          account: address,
        } as Parameters<typeof extended.signTypedData>[0]);
      } catch (err) {
        // Surface the real wallet error instead of swallowing it.
        const reason =
          err instanceof Error ? err.message : String(err);
        throw new Error(`Wallet sign failed: ${reason}`);
      }
    },
    async readContract(args: {
      address: `0x${string}`;
      abi: readonly unknown[];
      functionName: string;
      args?: readonly unknown[];
    }) {
      return extended.readContract(
        args as Parameters<typeof extended.readContract>[0],
      );
    },
  };

  const client = new x402Client();
  registerExactEvmScheme(client, { signer });

  const fetchWithPay = wrapFetchWithPayment(fetch, client);

  const next: ConnectedWallet = { address, walletClient, fetchWithPay };
  cached = next;
  cachedNetwork = network;
  return next;
}
