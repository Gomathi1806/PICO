import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { SAFETY_SUFFIX } from "@/lib/safety";
import { createMultiNetworkHandler } from "@/lib/x402-config";
import { chatCompletion } from "@/lib/ai-provider";

const handler = safeHandler(
  "scrape",
  async (req: NextRequest): Promise<NextResponse> => {
    const body = await req.json();
    let { url } = body as { url?: string };
    
    if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`;
    if (!url || !/^https?:\/\//.test(url)) return NextResponse.json({ error: "Valid URL required." }, { status: 400 });

    const firecrawlKey = process.env.FIRECRAWL_API_KEY;
    if (!firecrawlKey) return NextResponse.json({ error: "Scraper API key missing." }, { status: 500 });

    const scrape = await fetch("https://api.firecrawl.dev/v1/scrape", {
      method: "POST",
      headers: { Authorization: `Bearer ${firecrawlKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ url, formats: ["markdown"] }),
    });

    if (!scrape.ok) {
      const errBody = await scrape.text().catch(() => "");
      let detail = "";
      try {
        detail = (JSON.parse(errBody) as { error?: string }).error ?? "";
      } catch {
        detail = errBody.slice(0, 200);
      }
      throw new Error(`Scraper failed: ${scrape.status}${detail ? ` — ${detail}` : ""}`);
    }
    const scraped = await scrape.json();
    if (!scraped.success) throw new Error("Scraper failed to process page.");

    const markdown = scraped.data?.markdown ?? "";
    const title = scraped.data?.metadata?.title ?? url;

    const system = "Summarize the web page in 3 tight bullets." + SAFETY_SUFFIX;

    const text = await chatCompletion({
      messages: [
        { role: "system", content: system },
        { role: "user", content: `Title: ${title}\n\nContent:\n${markdown.slice(0, 10000)}` },
      ],
    });

    return NextResponse.json({ kind: "text", text, title, sourceUrl: url });
  }
);

export const POST = createMultiNetworkHandler(handler, "$0.05", "Scrape a URL and summarize");
