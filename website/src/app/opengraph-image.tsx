import { ImageResponse } from "next/og";
import { join } from "node:path";
import { readFile } from "node:fs/promises";

export const alt = "Lunaria: Offline Hi-Res Android & Windows Music Player";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const asset = async (file: string) =>
  `data:image/png;base64,${await readFile(join(process.cwd(), "public/mascot", file), "base64")}`;

const markSrc = await asset("og-mark.png");
const mascotSrc = await asset("og-senang.png");

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: "#0D101B",
          color: "#F4F6FC",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            width: "680px",
            height: "100%",
            padding: "64px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
            <img src={markSrc} width={64} height={64} alt="" />
            <span style={{ fontSize: "34px", fontWeight: 600 }}>Lunaria</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
            <div style={{ fontSize: "60px", fontWeight: 600, lineHeight: 1.08 }}>
              Your local music, played bit for bit.
            </div>
            <div style={{ fontSize: "26px", color: "#B8C0D9", lineHeight: 1.35 }}>
              32-bit float DSP and bit-perfect USB DAC output for Android &amp; Windows. No accounts or telemetry.
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: "22px",
              color: "#9AB0FF",
              lineHeight: 1.4,
            }}
          >
            <span>Android 6.0+ (3 editions) · Windows 10/11</span>
            <span>FLAC · WAV · ALAC · MP3 · GPL-3.0</span>
          </div>
        </div>

        <img
          src={mascotSrc}
          width={478}
          height={560}
          alt=""
          style={{ position: "absolute", right: "48px", bottom: "0px" }}
        />
      </div>
    ),
    { ...size },
  );
}
