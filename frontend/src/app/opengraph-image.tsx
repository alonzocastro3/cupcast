import { ImageResponse } from "next/og";

export const alt = "CupCast — World Cup 2026 Prediction Dashboard";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          background: "#030712",
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "system-ui, -apple-system, sans-serif",
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Subtle grid pattern */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgb(16 185 129 / 0.03) 1px, transparent 1px), linear-gradient(90deg, rgb(16 185 129 / 0.03) 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />

        {/* Emerald glow */}
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: 600,
            height: 300,
            background: "radial-gradient(ellipse at center, rgb(16 185 129 / 0.08) 0%, transparent 70%)",
          }}
        />

        {/* Badge */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: "rgb(16 185 129 / 0.1)",
            border: "1px solid rgb(16 185 129 / 0.3)",
            borderRadius: 100,
            padding: "6px 16px",
            marginBottom: 32,
          }}
        >
          <div
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: "#10b981",
            }}
          />
          <span style={{ color: "#34d399", fontSize: 14, fontWeight: 600 }}>
            World Cup 2026 · Live Intelligence
          </span>
        </div>

        {/* Title */}
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: 0,
            marginBottom: 20,
          }}
        >
          <span
            style={{
              fontSize: 96,
              fontWeight: 800,
              color: "white",
              letterSpacing: "-3px",
            }}
          >
            Cup
          </span>
          <span
            style={{
              fontSize: 96,
              fontWeight: 800,
              color: "#10b981",
              letterSpacing: "-3px",
            }}
          >
            Cast
          </span>
        </div>

        {/* Tagline */}
        <p
          style={{
            fontSize: 22,
            color: "#9ca3af",
            margin: 0,
            textAlign: "center",
            maxWidth: 600,
            lineHeight: 1.5,
          }}
        >
          Model-powered win probabilities and community predictions for every fixture.
        </p>
      </div>
    ),
    { ...size },
  );
}
