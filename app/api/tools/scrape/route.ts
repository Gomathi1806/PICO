import { generateText } from "ai";
import { groq } from "@ai-sdk/groq";
import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { MAX_URL_LENGTH, SAFETY_SUFFIX } from "@/lib/safety";
import { NETWORK, OPERATOR_ADDRESS, x402Server, ensureX402Ready } from "@/lib/x402-config";

export const maxDuration = 60; // Firecrawl scraping can take up to 60s

const handler = safeHandler(
  "scrape",
  async (req: NextRequest): Promise<NextResponse> => {
    try {
      console.log("[pico] Scrape request received");
      await ensureX402Ready();
      
      const body = await req.json();
      let { url } = body as { url?: string };
      
      if (url && !/^https?:\/\//i.test(url)) {
        url = `https://${url}`;
      }

      console.log("[pico] Scraping URL:", url);

      if (!url || !/^https?:\/\//.test(url)) {
        return NextResponse.json({ error: "Valid http(s) URL required." }, { status: 400 });
      }

      const firecrawlKey = process.env.FIRECRAWL_API_KEY;
      if (!firecrawlKey) {
        console.error("[pico] Missing FIRECRAWL_API_KEY");
        return NextResponse.json({ error: "Scraper config missing (API Key)." }, { status: 500 });
      }

      console.log("[pico] Calling Firecrawl...");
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
        console.error("[pico] Firecrawl failed:", detail);
        return NextResponse.json({ error: "Scraper failed.", detail }, { status: 502 });
      }

      const scraped = await scrape.json();
      
      if (scraped.success === false) {
        console.error("[pico] Firecrawl returned success: false", scraped);
        return NextResponse.json({ error: "Scraper failed.", detail: scraped.error }, { status: 502 });
      }

      const markdown = scraped.data?.markdown ?? "";
      const title = scraped.data?.metadata?.title ?? url;

      if (!markdown) {
        console.error("[pico] Scraper returned no content");
        return NextResponse.json({ error: "Scraper returned empty content." }, { status: 502 });
      }

      console.log("[pico] Generating summary with Groq...");
      const { text } = await generateText({
        model: groq("llama-3.1-8b-instant"),
        system: "You summarize web pages for a Farcaster user. Output 3 tight bullets." + SAFETY_SUFFIX,
        prompt: `Title: ${title}\n\nContent:\n${markdown.slice(0, 10000)}`,
      });

      console.log("[pico] Scrape successful");
      return NextResponse.json({ kind: "text", text, title, sourceUrl: url });
    } catch (err: any) {
      console.error("[pico] Critical Scrape Error:", err);
      return NextResponse.json({ 
        error: "Internal error during scrape.", 
        detail: err.message,
        stack: process.env.NODE_ENV === 'development' ? err.stack : undefined
      }, { status: 500 });
    }
  }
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
