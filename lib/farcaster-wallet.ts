"use client";

import { sdk } from "@farcaster/miniapp-sdk";
import { x402Client } from "@x402/core/client";
import { registerExactEvmScheme } from "@x402/evm/exact/client";
import { wrapFetchWithPayment } from "@x402/fetch";
import { createWalletClient, custom, publicActions, type WalletClient } from "viem";
import { base, baseSepolia } from "viem/chains";

const RAW_NETWORK = (process.env.NEXT_PUBLIC_X402_NETWORK ?? "base-sepolia").trim();
const IS_MAINNET = RAW_NETWORK === "base" || RAW_NETWORK === "eip155:8453";
const chain = IS_MAINNET ? base : baseSepolia;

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

  // x402 v2's ClientEvmSigner expects address + signTypedData at the top
  // level. Viem's WalletClient stores the address on `client.account` and
  // requires an `account` arg on signTypedData, so compose a thin adapter.
  const extended = walletClient.extend(publicActions);
  const signer = {
    address,
    async signTypedData(msg: {
      domain: Record<string, unknown>;
      types: Record<string, unknown>;
      primaryType: string;
      message: Record<string, unknown>;
    }) {
      return extended.signTypedData({
        ...msg,
        account: address,
      } as Parameters<typeof extended.signTypedData>[0]);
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
  return next;
}
