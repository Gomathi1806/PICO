import { ImageResponse } from "next/og";

export const dynamic = "force-static";
export const revalidate = 86400;

/**
 * Listing hero — wide banner shown on the Mini App's directory page.
 * 3:1 ratio per the Farcaster Mini App spec.
 */
export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background:
            "linear-gradient(120deg, #0a0a0a 0%, #1e1b4b 50%, #0a0a0a 100%)",
          color: "white",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          padding: "0 100px",
        }}
      >
        {/* Left: text */}
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div
            style={{
              display: "flex",
              fontSize: 144,
              fontWeight: 700,
              letterSpacing: "-0.05em",
              lineHeight: 1,
              fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace",
            }}
          >
            pico
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 24,
              fontSize: 38,
              color: "rgba(255,255,255,0.75)",
              letterSpacing: "-0.01em",
            }}
          >
            Pennies of AI, settled inline.
          </div>
          <div
            style={{
              display: "flex",
              marginTop: 16,
              fontSize: 22,
              color: "rgba(255,255,255,0.4)",
              fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace",
            }}
          >
            pay-per-use AI · USDC · x402
          </div>
        </div>
        {/* Right: glowing orb */}
        <div
          style={{
            position: "relative",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <div
            style={{
              position: "absolute",
              display: "flex",
              width: 480,
              height: 480,
              borderRadius: "50%",
              background:
                "radial-gradient(circle, rgba(168,85,247,0.45) 0%, rgba(168,85,247,0) 70%)",
            }}
          />
          <div
            style={{
              display: "flex",
              width: 280,
              height: 280,
              borderRadius: "50%",
              background:
                "radial-gradient(circle at 35% 30%, #fef9c3 0%, #f59e0b 28%, #a855f7 65%, #1e1b4b 100%)",
            }}
          />
        </div>
      </div>
    ),
    { width: 1200, height: 400 },
  );
}
