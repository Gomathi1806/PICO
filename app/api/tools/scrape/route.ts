import { generateText } from "ai";
import { groq } from "@ai-sdk/groq";
import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { MAX_URL_LENGTH, SAFETY_SUFFIX } from "@/lib/safety";
import { NETWORK, OPERATOR_ADDRESS, x402Server, ensureX402Ready } from "@/lib/x402-config";

const handler = safeHandler(
  "scrape",
  async (req: NextRequest): Promise<NextResponse> => {
    await ensureX402Ready();
    const { url } = (await req.json()) as { url?: string };
    if (!url || !/^https?:\/\//.test(url)) {
      return NextResponse.json(
        { error: "Valid http(s) URL required." },
        { status: 400 },
      );
    }
    if (url.length > MAX_URL_LENGTH) {
      return NextResponse.json(
        { error: `URL too long (max ${MAX_URL_LENGTH} chars).` },
        { status: 400 },
      );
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
      model: groq("llama-3.1-8b-instant"),
      system:
        "You summarize web pages for a Farcaster user. Output 3 tight bullets, plain text, no preamble." +
        SAFETY_SUFFIX,
      prompt: `Title: ${title}\n\nContent:\n${trimmed}`,
    });

    return NextResponse.json({ kind: "text", text, title, sourceUrl: url });
  },
);

export const POST = withX402(
  handler,
  {
    accepts: {
      scheme: "exact",
      price: "$0.05",
      network: NETWORK,
      payTo: OPERATOR_ADDRESS,
    },
    description: "Scrape a URL and summarize",
  },
  x402Server,
  undefined,
  undefined,
  false,
);
