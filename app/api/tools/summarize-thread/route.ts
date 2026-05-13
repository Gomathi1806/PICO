import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { SAFETY_SUFFIX } from "@/lib/safety";
import { NETWORK, OPERATOR_ADDRESS, x402Server, ensureX402Ready } from "@/lib/x402-config";

type NeynarCast = {
  hash: string;
  text: string;
  author?: { username?: string };
};

const MAX_CAST_INPUT = 256;

function parseHashFromInput(input: string): string | null {
  const trimmed = input.trim();
  if (/^0x[a-f0-9]+$/i.test(trimmed)) return trimmed;
  const match = trimmed.match(/0x[a-f0-9]+/i);
  return match ? match[0] : null;
}

const handler = safeHandler(
  "summarize-thread",
  async (req: NextRequest): Promise<NextResponse> => {
    await ensureX402Ready();
    const { castUrl } = (await req.json()) as { castUrl?: string };
    if (!castUrl) {
      return NextResponse.json(
        { error: "castUrl is required." },
        { status: 400 },
      );
    }
    if (castUrl.length > MAX_CAST_INPUT) {
      return NextResponse.json(
        { error: `Input too long (max ${MAX_CAST_INPUT} chars).` },
        { status: 400 },
      );
    }

    const neynarKey = process.env.NEYNAR_API_KEY;
    if (!neynarKey) {
      return NextResponse.json(
        { error: "NEYNAR_API_KEY not configured." },
        { status: 500 },
      );
    }

    const hash = parseHashFromInput(castUrl);
    const identifier = hash ?? encodeURIComponent(castUrl);
    const type = hash ? "hash" : "url";

    const convo = await fetch(
      `https://api.neynar.com/v2/farcaster/cast/conversation?identifier=${identifier}&type=${type}&reply_depth=2&include_chronological_parent_casts=true&limit=50`,
      {
        headers: { "x-api-key": neynarKey, accept: "application/json" },
      },
    );

    if (!convo.ok) {
      const detail = await convo.text();
      return NextResponse.json(
        { error: "Neynar lookup failed.", detail },
        { status: 502 },
      );
    }

    const data = (await convo.json()) as {
      conversation?: { cast?: NeynarCast & { direct_replies?: NeynarCast[] } };
    };
    const root = data.conversation?.cast;
    if (!root) {
      return NextResponse.json({ error: "Cast not found." }, { status: 404 });
    }

    const flatten = (
      c: NeynarCast & { direct_replies?: NeynarCast[] },
    ): string[] => {
      const here = `@${c.author?.username ?? "unknown"}: ${c.text}`;
      const kids = (c.direct_replies ?? []).flatMap((r) =>
        flatten(r as NeynarCast & { direct_replies?: NeynarCast[] }),
      );
      return [here, ...kids];
    };

    const transcript = flatten(root).join("\n").slice(0, 12000);

    const system =
      "Summarize a Farcaster thread for someone catching up. Output: one sentence on the topic, then 3 bullets on the key points or disagreements. Plain text, no preamble." +
      SAFETY_SUFFIX;

    const res = await fetch("https://text.pollinations.ai/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [
          { role: "system", content: system },
          { role: "user", content: transcript },
        ],
        model: "openai",
        seed: Math.floor(Math.random() * 1000000),
      }),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => "Unknown error");
      console.error("[pico] Pollinations failed:", res.status, errorText);
      throw new Error(`AI provider failed: ${res.status} ${res.statusText}`);
    }
    const text = (await res.text()).trim();

    return NextResponse.json({
      kind: "text",
      text,
      sourceUrl: castUrl,
    });
  },
);

export const POST = withX402(
  handler,
  {
    accepts: {
      scheme: "exact",
      price: "$0.05",
      network: NETWORK as any,
      payTo: OPERATOR_ADDRESS,
    },
    description: "Summarize a Farcaster cast thread",
  },
  x402Server,
  undefined,
  undefined,
  true,
);
