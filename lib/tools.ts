export type ToolId = "image" | "scrape" | "ask" | "summarize-thread" | "swap-signal" | "safescore";

export type ToolField = {
  name: string;
  label: string;
  placeholder: string;
  type: "text" | "textarea" | "url";
  required?: boolean;
};

export type Tool = {
  id: ToolId;
  label: string;
  tagline: string;
  /** Price charged to the user, in USD. */
  price: `$${string}`;
  /** What the user gets back. */
  resultKind: "image" | "text";
  fields: ToolField[];
  endpoint: string;
};

export const TOOLS: Tool[] = [
  {
    id: "image",
    label: "Image",
    tagline: "Generate an image from a prompt",
    price: "$0.10",
    resultKind: "image",
    endpoint: "/api/tools/image",
    fields: [
      {
        name: "prompt",
        label: "Prompt",
        placeholder: "a moody cyberpunk skyline at dusk, cinematic",
        type: "textarea",
        required: true,
      },
    ],
  },
  {
    id: "scrape",
    label: "Scrape",
    tagline: "Pull the key takeaway from a URL",
    price: "$0.05",
    resultKind: "text",
    endpoint: "/api/tools/scrape",
    fields: [
      {
        name: "url",
        label: "URL",
        placeholder: "https://example.com/article",
        type: "url",
        required: true,
      },
    ],
  },
  {
    id: "ask",
    label: "Ask AI",
    tagline: "One quick question, no subscription",
    price: "$0.05",
    resultKind: "text",
    endpoint: "/api/tools/ask",
    fields: [
      {
        name: "question",
        label: "Question",
        placeholder: "Explain x402 like I'm 12.",
        type: "textarea",
        required: true,
      },
    ],
  },
  {
    id: "summarize-thread",
    label: "Summarize Thread",
    tagline: "Catch up on a Farcaster cast thread",
    price: "$0.05",
    resultKind: "text",
    endpoint: "/api/tools/summarize-thread",
    fields: [
      {
        name: "castUrl",
        label: "Cast URL or hash",
        placeholder: "https://warpcast.com/~/conversations/0x…",
        type: "text",
        required: true,
      },
    ],
  },
  {
    id: "swap-signal",
    label: "Swap Signal",
    tagline: "AI alpha on any token before you swap on Unichain",
    price: "$0.05",
    resultKind: "text",
    endpoint: "/api/tools/swap-signal",
    fields: [
      {
        name: "token",
        label: "Token name or address",
        placeholder: "UNI, WETH, or 0x1f98…",
        type: "text",
        required: true,
      },
      {
        name: "context",
        label: "What are you trying to do? (optional)",
        placeholder: "Thinking of swapping 500 USDC → UNI on Uniswap V4",
        type: "textarea",
        required: false,
      },
    ],
  },
  {
    id: "safescore",
    label: "SafeScore",
    tagline: "Rug-risk score for any DeFi protocol before you deposit",
    price: "$0.05",
    resultKind: "text",
    endpoint: "/api/tools/safescore",
    fields: [
      {
        name: "protocol",
        label: "Protocol name",
        placeholder: "Aave, Pendle, Aerodrome, GMX…",
        type: "text",
        required: true,
      },
    ],
  },
];

export function getTool(id: string): Tool | undefined {
  return TOOLS.find((t) => t.id === id);
}
