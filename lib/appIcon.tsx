import { ImageResponse } from "next/og";

// The app's home-screen icon, drawn in code (no image assets in the repo):
// a small stack of note cards — the "deck" in 노트덱 — on the app's dark
// background. No text, since the built-in font has no Hangul.
export function renderAppIcon(size: number): ImageResponse {
  const u = size / 100;
  const card = (top: number, left: number, background: string, opacity = 1) => (
    <div
      style={{
        position: "absolute",
        top: top * u,
        left: left * u,
        width: 50 * u,
        height: 62 * u,
        borderRadius: 8 * u,
        background,
        opacity,
        display: "flex",
        flexDirection: "column",
        padding: 9 * u,
        gap: 6 * u,
      }}
    />
  );
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: "#0a0a0a",
        }}
      >
        {card(14, 34, "#3730a3", 0.55)}
        {card(19, 27, "#4f46e5", 0.8)}
        <div
          style={{
            position: "absolute",
            top: 25 * u,
            left: 20 * u,
            width: 50 * u,
            height: 62 * u,
            borderRadius: 8 * u,
            background: "linear-gradient(160deg, #818cf8, #6366f1)",
            display: "flex",
            flexDirection: "column",
            padding: 9 * u,
            gap: 6 * u,
          }}
        >
          {[30, 24, 30, 18].map((w, i) => (
            <div key={i} style={{ width: w * u, height: 4 * u, borderRadius: 2 * u, background: "rgba(255,255,255,0.85)" }} />
          ))}
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
