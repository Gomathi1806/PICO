import { ImageResponse } from "next/og";

export const dynamic = "force-static";
export const revalidate = 86400;

export async function GET() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background:
            "radial-gradient(circle at 50% 35%, #1e1b4b 0%, #0a0a0a 70%)",
          color: "white",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: 240,
            display: "flex",
            width: 640,
            height: 640,
            borderRadius: "50%",
            background:
              "radial-gradient(circle, rgba(168,85,247,0.4) 0%, rgba(168,85,247,0) 70%)",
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
            marginBottom: 80,
          }}
        />
        <div
          style={{
            display: "flex",
            fontSize: 200,
            fontWeight: 700,
            letterSpacing: "-0.05em",
            lineHeight: 1,
            fontFamily: "ui-monospace, 'SF Mono', Menlo, monospace",
          }}
        >
          pico
        </div>
      </div>
    ),
    { width: 1024, height: 1024 },
  );
}
