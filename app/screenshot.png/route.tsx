import { ImageResponse } from "next/og";

export const dynamic = "force-static";
export const revalidate = 86400;

/**
 * Listing screenshot — portrait device-like mockup of the launcher.
 * Renders a stylized representation of the Mini App's primary surface.
 */
export async function GET() {
  const tools: Array<{ label: string; price: string; sub: string }> = [
    { label: "Image", price: "$0.10", sub: "fal.ai" },
    { label: "Scrape", price: "$0.05", sub: "Firecrawl" },
    { label: "Ask AI", price: "$0.05", sub: "Claude" },
    { label: "Thread", price: "$0.05", sub: "Neynar" },
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background:
            "radial-gradient(circle at 50% 25%, #1e1b4b 0%, #0a0a0a 70%)",
          color: "white",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          padding: 60,
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 60,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
            }}
          >
            <div
              style={{
                display: "flex",
                width: 64,
                height: 64,
                borderRadius: "50%",
                background:
                  "radial-gradient(circle at 35% 30%, #fef9c3 0%, #f59e0b 28%, #a855f7 65%, #1e1b4b 100%)",
              }}
            />
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                lineHeight: 1,
              }}
            >
              <span
                style={{
                  fontSize: 56,
                  fontWeight: 700,
                  letterSpacing: "-0.04em",
                  fontFamily:
                    "ui-monospace, 'SF Mono', Menlo, monospace",
                }}
              >
                pico
              </span>
              <span
                style={{
                  marginTop: 8,
                  fontSize: 18,
                  color: "rgba(255,255,255,0.55)",
                }}
              >
                Pennies of AI, settled inline.
              </span>
            </div>
          </div>
          <div
            style={{
              display: "flex",
              padding: "10px 20px",
              borderRadius: 999,
              background: "rgba(255,255,255,0.08)",
              border: "1px solid rgba(255,255,255,0.12)",
              fontSize: 18,
              fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace",
              color: "rgba(255,255,255,0.7)",
            }}
          >
            base
          </div>
        </div>

        {/* Hero orb */}
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            position: "relative",
            marginBottom: 80,
          }}
        >
          <div
            style={{
              position: "absolute",
              top: -40,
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
              width: 360,
              height: 360,
              borderRadius: "50%",
              background:
                "radial-gradient(circle at 35% 30%, #fef9c3 0%, #f59e0b 28%, #a855f7 65%, #1e1b4b 100%)",
            }}
          />
        </div>

        {/* Tool grid */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 24,
          }}
        >
          {tools.map((t) => (
            <div
              key={t.label}
              style={{
                display: "flex",
                flexDirection: "column",
                width: 480,
                padding: 32,
                background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: 24,
              }}
            >
              <span
                style={{
                  fontSize: 36,
                  fontWeight: 600,
                  letterSpacing: "-0.02em",
                }}
              >
                {t.label}
              </span>
              <span
                style={{
                  marginTop: 12,
                  fontSize: 22,
                  color: "rgba(255,255,255,0.5)",
                }}
              >
                {t.sub}
              </span>
              <span
                style={{
                  marginTop: 16,
                  fontSize: 28,
                  fontFamily:
                    "ui-monospace, 'SF Mono', Menlo, monospace",
                  color: "#fef9c3",
                }}
              >
                {t.price}
              </span>
            </div>
          ))}
        </div>
      </div>
    ),
    { width: 1080, height: 1920 },
  );
}
