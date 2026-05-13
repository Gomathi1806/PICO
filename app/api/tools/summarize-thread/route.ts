import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { SAFETY_SUFFIX } from "@/lib/safety";
import { DEFAULT_NETWORK, OPERATOR_ADDRESS, x402Server, ensureX402Ready } from "@/lib/x402-config";

type NeynarCast = {
  hash: string;
  text: string;
  author?: { username?: string };
};

const handler = safeHandler(
  "summarize-thread",
  async (req: NextRequest): Promise<NextResponse> => {
    try {
      const network = req.headers.get("X-X402-Network") || DEFAULT_NETWORK;
      await ensureX402Ready(network);
      
      const body = await req.json();
      const { castUrl } = body as { castUrl?: string };

      if (!castUrl) {
        return NextResponse.json({ error: "Cast URL or hash is required." }, { status: 400 });
      }

      const neynarKey = process.env.NEYNAR_API_KEY;
      if (!neynarKey) {
        return NextResponse.json({ error: "Summarization requires NEYNAR_API_KEY." }, { status: 500 });
      }

      // 1. Fetch thread from Neynar
      const hash = castUrl.startsWith("0x") ? castUrl : encodeURIComponent(castUrl);
      const type = castUrl.startsWith("0x") ? "hash" : "url";
      
      const convo = await fetch(
        `https://api.neynar.com/v2/farcaster/cast/conversation?identifier=${hash}&type=${type}&reply_depth=2&limit=20`,
        {
          headers: { "x-api-key": neynarKey, accept: "application/json" },
        },
      );

      if (!convo.ok) {
        throw new Error(`Neynar failed: ${convo.status}`);
      }

      const data = await convo.json();
      const cast = data.conversation?.cast;
      if (!cast) throw new Error("Cast not found.");

      const transcript = `@${cast.author?.username}: ${cast.text}\n` + 
        (cast.direct_replies || []).map((r: any) => `- @${r.author?.username}: ${r.text}`).join("\n");

      // 2. Summarize with AI
      const system = "You summarize Farcaster conversation threads. Provide a 3-bullet summary. Be punchy." + SAFETY_SUFFIX;
      
      const res = await fetch("https://text.pollinations.ai/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            { role: "system", content: system },
            { role: "user", content: transcript.slice(0, 5000) },
          ],
          model: "openai",
        }),
      });

      if (!res.ok) {
        throw new Error(`AI provider failed: ${res.status}`);
      }
      const text = (await res.text()).trim();

      return NextResponse.json({ kind: "text", text, title: "Thread Summary", sourceUrl: castUrl });
    } catch (err: any) {
      console.error("[pico] Summarize Error:", err);
      return NextResponse.json({ error: `Summarization failed: ${err.message}` }, { status: 500 });
    }
  }
);

export const POST = withX402((req) => ({
  accepts: {
    scheme: "exact",
    price: "$0.05",
    network: req.headers.get("X-X402-Network") || DEFAULT_NETWORK,
    payTo: OPERATOR_ADDRESS,
  },
  description: "Summarize a Farcaster cast thread",
}), x402Server, undefined, undefined, true);
