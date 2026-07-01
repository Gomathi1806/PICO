import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { getAppUrl } from "@/lib/app-url";
import { Analytics } from "@vercel/analytics/react";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const APP_URL = getAppUrl();

const miniAppEmbed = {
  version: "1",
  imageUrl: `${APP_URL}/og.png`,
  button: {
    title: "Open pico",
    action: {
      type: "launch_miniapp",
      url: APP_URL,
      name: "pico",
      splashImageUrl: `${APP_URL}/splash.png`,
      splashBackgroundColor: "#0a0a0a",
    },
  },
};

export const metadata: Metadata = {

  title: "pico — pennies of AI, settled inline",
  description:
    "Pico is a Farcaster Mini App that runs AI tools (image, scrape, ask, summarize) and charges a few cents of USDC per call over the x402 protocol.",
  metadataBase: new URL(APP_URL),
  openGraph: {
    title: "pico — pennies of AI, settled inline",
    description: "Pay-per-use AI tools for Farcaster, settled in USDC over x402.",
    images: ["/og.png"],
  },
  other: {
    "fc:miniapp": JSON.stringify(miniAppEmbed),
    "fc:frame": JSON.stringify(miniAppEmbed),
    "base:app_id": "6a01adcb9ee68cd142d1b18a",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="bg-background text-foreground min-h-full flex flex-col">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
