import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { SAFETY_SUFFIX } from "@/lib/safety";
import { createMultiNetworkHandler } from "@/lib/x402-config";

const handler = safeHandler(
  "summarize-thread",
  async (req: NextRequest): Promise<NextResponse> => {
    const body = await req.json();
    const { castUrl } = body as { castUrl?: string };

    if (!castUrl) return NextResponse.json({ error: "Cast URL is required." }, { status: 400 });

    const neynarKey = process.env.NEYNAR_API_KEY;
    if (!neynarKey) return NextResponse.json({ error: "Summarization API key missing." }, { status: 500 });

    const hash = castUrl.startsWith("0x") ? castUrl : encodeURIComponent(castUrl);
    const type = castUrl.startsWith("0x") ? "hash" : "url";
    
    const convo = await fetch(
      `https://api.neynar.com/v2/farcaster/cast/conversation?identifier=${hash}&type=${type}&reply_depth=2&limit=20`,
      { headers: { "x-api-key": neynarKey, accept: "application/json" } }
    );

    if (!convo.ok) throw new Error(`Neynar failed: ${convo.status}`);
    const data = await convo.json();
    const cast = data.conversation?.cast;
    if (!cast) throw new Error("Cast not found.");

    const transcript = `@${cast.author?.username}: ${cast.text}\n` + 
      (cast.direct_replies || []).map((r: any) => `- @${r.author?.username}: ${r.text}`).join("\n");

    const system = "Summarize the Farcaster thread in 3 bullets." + SAFETY_SUFFIX;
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

    if (!res.ok) throw new Error(`AI provider failed: ${res.status}`);
    const text = (await res.text()).trim();

    return NextResponse.json({ kind: "text", text, title: "Thread Summary", sourceUrl: castUrl });
  }
);

export const POST = createMultiNetworkHandler(handler, "$0.05", "Summarize a Farcaster thread");
