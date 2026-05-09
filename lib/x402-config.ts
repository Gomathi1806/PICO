import { facilitator as cdpFacilitator } from "@coinbase/x402";
import type { Network, withX402 } from "x402-next";

export const OPERATOR_ADDRESS = (process.env.OPERATOR_WALLET_ADDRESS?.trim() ||
  "0x0000000000000000000000000000000000000000") as `0x${string}`;

// Trim the env value — `echo "base" | vercel env add` stores `"base\n"`,
// which fails the runtime SupportedEVMNetworks check ("Unsupported network: base").
export const NETWORK: Network =
  ((process.env.X402_NETWORK?.trim() || "base-sepolia") as Network);

// `@coinbase/x402` is built against x402 v2 types; `x402-next` v1 uses the v1
// types. The runtime shape is compatible, so we re-type the facilitator to
// what `withX402` expects.
type WithX402Facilitator = Parameters<typeof withX402>[3];

/**
 * On mainnet (`base`) we use the Coinbase CDP facilitator, which gas-sponsors
 * USDC transfers — making sub-cent pricing economically viable. On testnet
 * (`base-sepolia`) we let x402-next default to the public x402.org facilitator.
 */
export const facilitator: WithX402Facilitator =
  NETWORK === "base"
    ? (cdpFacilitator as unknown as WithX402Facilitator)
    : undefined;
