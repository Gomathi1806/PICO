import { withX402 } from "@x402/next";
import { NextRequest, NextResponse } from "next/server";
import { safeHandler } from "@/lib/safe-handler";
import { MAX_URL_LENGTH, SAFETY_SUFFIX } from "@/lib/safety";
const handler = safeHandler(
  "scrape",
  async (req: NextRequest): Promise<NextResponse> => {
    try {
      const network = req.headers.get("X-X402-Network") || DEFAULT_NETWORK;
      console.log(`[pico] Scrape request for network: ${network}`);
      await ensureX402Ready(network);
      
      const body = await req.json();
      let { url } = body as { url?: string };
      
      if (url && !/^https?:\/\//i.test(url)) {
        url = `https://${url}`;
      }

      if (!url || !/^https?:\/\//.test(url)) {
        return NextResponse.json({ error: "Valid http(s) URL required." }, { status: 400 });
      }

      const firecrawlKey = process.env.FIRECRAWL_API_KEY;
      if (!firecrawlKey) {
        return NextResponse.json({ error: "Scraper config missing (API Key)." }, { status: 500 });
      }

      console.log("[pico] Calling Firecrawl for:", url);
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
        console.error("[pico] Firecrawl failed:", scrape.status, detail);
        return NextResponse.json({ error: `Scraper failed with status ${scrape.status}` }, { status: 502 });
      }

      const scraped = await scrape.json();
      if (!scraped.success) {
        return NextResponse.json({ error: "Scraper failed to process page." }, { status: 502 });
      }

      const markdown = scraped.data?.markdown ?? "";
      const title = scraped.data?.metadata?.title ?? url;

      if (!markdown) {
        return NextResponse.json({ error: "Scraper returned empty content." }, { status: 502 });
      }

      const system = "You summarize web pages for a Farcaster user. Output 3 tight bullets." + SAFETY_SUFFIX;
      const userPrompt = `Title: ${title}\n\nContent:\n${markdown.slice(0, 10000)}`;

      const res = await fetch("https://text.pollinations.ai/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [
            { role: "system", content: system },
            { role: "user", content: userPrompt },
          ],
          model: "openai",
        }),
      });

      if (!res.ok) {
        throw new Error(`AI provider failed: ${res.status}`);
      }
      const text = (await res.text()).trim();

      return NextResponse.json({ kind: "text", text, title, sourceUrl: url });
    } catch (err: any) {
      console.error("[pico] Scrape Error:", err);
      return NextResponse.json({ error: `Scrape failed: ${err.message}` }, { status: 500 });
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
  description: "Scrape a URL and summarize",
}), x402Server, undefined, undefined, true);
