import { generateText } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { withX402 } from "x402-next";
import { safeHandler } from "@/lib/safe-handler";
import { facilitator, NETWORK, OPERATOR_ADDRESS } from "@/lib/x402-config";

type NeynarCast = {
  hash: string;
  text: string;
  author?: { username?: string };
};

function parseHashFromInput(input: string): string | null {
  const trimmed = input.trim();
  if (/^0x[a-f0-9]+$/i.test(trimmed)) return trimmed;
  const match = trimmed.match(/0x[a-f0-9]+/i);
  return match ? match[0] : null;
}

const handler = safeHandler("summarize-thread", async (req: NextRequest): Promise<NextResponse> => {
  const { castUrl } = (await req.json()) as { castUrl?: string };
  if (!castUrl) {
    return NextResponse.json(
      { error: "castUrl is required." },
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

  const flatten = (c: NeynarCast & { direct_replies?: NeynarCast[] }): string[] => {
    const here = `@${c.author?.username ?? "unknown"}: ${c.text}`;
    const kids = (c.direct_replies ?? []).flatMap((r) =>
      flatten(r as NeynarCast & { direct_replies?: NeynarCast[] }),
    );
    return [here, ...kids];
  };

  const transcript = flatten(root).join("\n").slice(0, 12000);

  const { text } = await generateText({
    model: "anthropic/claude-haiku-4.5",
    system:
      "Summarize a Farcaster thread for someone catching up. Output: one sentence on the topic, then 3 bullets on the key points or disagreements. Plain text, no preamble.",
    prompt: transcript,
  });

  return NextResponse.json({
    kind: "text",
    text,
    sourceUrl: castUrl,
  });
});

export const POST = withX402(
  handler,
  OPERATOR_ADDRESS,
  {
    price: "$0.05",
    network: NETWORK,
    config: { description: "Summarize a Farcaster cast thread" },
  },
  facilitator,
);
