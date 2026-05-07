"use client";

import { sdk } from "@farcaster/miniapp-sdk";
import { createWalletClient, custom, type WalletClient } from "viem";
import { base, baseSepolia } from "viem/chains";
import { wrapFetchWithPayment } from "x402-fetch";

const NETWORK = (process.env.NEXT_PUBLIC_X402_NETWORK ?? "base-sepolia") as
  | "base"
  | "base-sepolia";

const chain = NETWORK === "base" ? base : baseSepolia;

type FetchWithPay = ReturnType<typeof wrapFetchWithPayment>;

export type ConnectedWallet = {
  address: `0x${string}`;
  walletClient: WalletClient;
  fetchWithPay: FetchWithPay;
};

let cached: ConnectedWallet | null = null;

export async function getConnectedWallet(): Promise<ConnectedWallet> {
  if (cached) return cached;

  const provider = await sdk.wallet.getEthereumProvider();
  if (!provider) {
    throw new Error(
      "No Ethereum wallet available. Open this Mini App inside a Farcaster client.",
    );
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

  // Default max value: 0.50 USDC. Higher than any single tool charges, low
  // enough that a malicious 402 from a typo URL can't drain the user.
  const fetchWithPay = wrapFetchWithPayment(
    fetch,
    walletClient as unknown as Parameters<typeof wrapFetchWithPayment>[1],
    BigInt(500_000),
  );

  const next: ConnectedWallet = { address, walletClient, fetchWithPay };
  cached = next;
  return next;
}
