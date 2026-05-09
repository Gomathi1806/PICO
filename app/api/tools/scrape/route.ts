import { generateText } from "ai";
import { NextRequest, NextResponse } from "next/server";
import { withX402 } from "x402-next";
import { safeHandler } from "@/lib/safe-handler";
import { facilitator, NETWORK, OPERATOR_ADDRESS } from "@/lib/x402-config";

const handler = safeHandler("scrape", async (req: NextRequest): Promise<NextResponse> => {
  const { url } = (await req.json()) as { url?: string };
  if (!url || !/^https?:\/\//.test(url)) {
    return NextResponse.json({ error: "Valid URL required." }, { status: 400 });
  }

  const firecrawlKey = process.env.FIRECRAWL_API_KEY;
  if (!firecrawlKey) {
    return NextResponse.json(
      { error: "FIRECRAWL_API_KEY not configured." },
      { status: 500 },
    );
  }

  const scrape = await fetch("https://api.firecrawl.dev/v1/scrape", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${firecrawlKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ url, formats: ["markdown"] }),
  });

  if (!scrape.ok) {
    const detail = await scrape.text();
    return NextResponse.json(
      { error: "Scrape failed.", detail },
      { status: 502 },
    );
  }

  const scraped = (await scrape.json()) as {
    data?: { markdown?: string; metadata?: { title?: string } };
  };
  const markdown = scraped.data?.markdown ?? "";
  const title = scraped.data?.metadata?.title ?? url;
  if (!markdown) {
    return NextResponse.json(
      { error: "Scraper returned empty content." },
      { status: 502 },
    );
  }

  const trimmed = markdown.slice(0, 12000);
  const { text } = await generateText({
    model: "anthropic/claude-haiku-4.5",
    system:
      "You summarize web pages for a Farcaster user. Output 3 tight bullets, plain text, no preamble.",
    prompt: `Title: ${title}\n\nContent:\n${trimmed}`,
  });

  return NextResponse.json({ kind: "text", text, title, sourceUrl: url });
});

export const POST = withX402(
  handler,
  OPERATOR_ADDRESS,
  {
    price: "$0.05",
    network: NETWORK,
    config: { description: "Scrape a URL and summarize" },
  },
  facilitator,
);
