import { ImageResponse } from "next/og";

import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-static";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "seal · end-to-end encrypted one-time secrets";

// next/og (Satori) ignores global CSS, so these mirror the globals.css light tokens.
const BG = "#fbfaf7";
const INK = "#141310";
const INK_MUTED = "#595652";
const INK_DIM = "#8a8782";
const BORDER = "#dcdad6";
const ACCENT = "#ab4700";

const sealMark = (c: string): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">` +
  `<g fill="${c}" opacity="0.85">` +
  `<circle cx="22.50" cy="12.00" r="0.9"/><circle cx="22.14" cy="14.72" r="0.9"/><circle cx="21.09" cy="17.25" r="0.9"/><circle cx="19.42" cy="19.42" r="0.9"/><circle cx="17.25" cy="21.09" r="0.9"/><circle cx="14.72" cy="22.14" r="0.9"/><circle cx="12.00" cy="22.50" r="0.9"/><circle cx="9.28" cy="22.14" r="0.9"/><circle cx="6.75" cy="21.09" r="0.9"/><circle cx="4.58" cy="19.42" r="0.9"/><circle cx="2.91" cy="17.25" r="0.9"/><circle cx="1.86" cy="14.72" r="0.9"/><circle cx="1.50" cy="12.00" r="0.9"/><circle cx="1.86" cy="9.28" r="0.9"/><circle cx="2.91" cy="6.75" r="0.9"/><circle cx="4.58" cy="4.58" r="0.9"/><circle cx="6.75" cy="2.91" r="0.9"/><circle cx="9.28" cy="1.86" r="0.9"/><circle cx="12.00" cy="1.50" r="0.9"/><circle cx="14.72" cy="1.86" r="0.9"/><circle cx="17.25" cy="2.91" r="0.9"/><circle cx="19.42" cy="4.58" r="0.9"/><circle cx="21.09" cy="6.75" r="0.9"/><circle cx="22.14" cy="9.28" r="0.9"/>` +
  `</g>` +
  `<circle cx="12" cy="12" r="7.2" fill="none" stroke="${c}" stroke-width="1.3"/>` +
  `<path d="M14.6 9.2c-1.0 -1.0 -2.6 -1.0 -3.6 0c-1.0 1.0 -1.0 2.6 0 3.6l1.6 1.6c1.0 1.0 1.0 2.6 0 3.6c-1.0 1.0 -2.6 1.0 -3.6 0" fill="none" stroke="${c}" stroke-width="1.5" stroke-linecap="round"/>` +
  `<circle cx="12" cy="12" r="0.9" fill="${c}"/>` +
  `</svg>`;

const sealMarkSrc = `data:image/svg+xml,${encodeURIComponent(sealMark(ACCENT))}`;

async function loadFont(
  family: "Geist" | "Geist Mono",
  weight: number,
  text: string,
): Promise<ArrayBuffer> {
  const url = `https://fonts.googleapis.com/css2?family=${family.replace(/ /g, "+")}:wght@${weight}&text=${encodeURIComponent(text)}`;
  const css = await (await fetch(url)).text();
  const src = css.match(
    /src:\s*url\((https:\/\/[^)]+)\)\s*format\('(?:opentype|truetype)'\)/,
  );
  if (!src) throw new Error(`${family} ${weight}: no ttf/otf face in CSS`);
  const res = await fetch(src[1]);
  if (!res.ok) throw new Error(`${family} ${weight}: font fetch ${res.status}`);
  return res.arrayBuffer();
}

export default async function Image() {
  const host = new URL(getSiteUrl()).host;
  const eyebrow = "ONE-TIME SECRET · AES-256-GCM";
  const tagline =
    "Encrypted in your browser before it leaves. The server only ever stores opaque bytes.";
  const tag = "END-TO-END ENCRYPTED";
  const text = `seal${eyebrow}Send secretsthat vanish.${tagline}${host}${tag}`;

  let fonts:
    | {
        name: string;
        data: ArrayBuffer;
        weight: 500 | 600;
        style: "normal";
      }[]
    | undefined;
  try {
    const [sans600, sans500, mono500] = await Promise.all([
      loadFont("Geist", 600, text),
      loadFont("Geist", 500, text),
      loadFont("Geist Mono", 500, text),
    ]);
    fonts = [
      { name: "Geist", data: sans600, weight: 600, style: "normal" },
      { name: "Geist", data: sans500, weight: 500, style: "normal" },
      { name: "Geist Mono", data: mono500, weight: 500, style: "normal" },
    ];
  } catch (err) {
    console.warn("[opengraph-image] font load failed, using fallback:", err);
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "70px 84px",
          background: BG,
          color: INK,
          fontFamily: "Geist",
          position: "relative",
          backgroundImage:
            "linear-gradient(rgba(20, 19, 16, 0.045) 1px, transparent 1px)",
          backgroundSize: "100% 64px",
        }}
      >
        <div
          style={{
            position: "absolute",
            top: -300,
            right: -240,
            width: 820,
            height: 820,
            background:
              "radial-gradient(circle at center, rgba(171, 71, 0, 0.13), rgba(171, 71, 0, 0) 70%)",
            display: "flex",
          }}
        />

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <img src={sealMarkSrc} width={56} height={56} alt="" />
            <div style={{ fontSize: 38, fontWeight: 600, letterSpacing: -1 }}>
              seal
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: 999,
                background: ACCENT,
                display: "flex",
              }}
            />
            <div
              style={{
                fontFamily: "Geist Mono",
                fontSize: 17,
                fontWeight: 500,
                letterSpacing: 2.5,
                color: INK_DIM,
              }}
            >
              {eyebrow}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div
              style={{
                display: "flex",
                fontSize: 86,
                fontWeight: 600,
                letterSpacing: -3,
                lineHeight: 1,
              }}
            >
              Send secrets
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 86,
                fontWeight: 600,
                letterSpacing: -3,
                lineHeight: 1,
              }}
            >
              <span style={{ marginRight: 22 }}>that</span>
              <span style={{ color: ACCENT }}>vanish.</span>
            </div>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: 30,
              fontWeight: 500,
              lineHeight: 1.3,
              color: INK_MUTED,
              marginTop: 28,
              maxWidth: 900,
            }}
          >
            {tagline}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: `1px solid ${BORDER}`,
            paddingTop: 26,
          }}
        >
          <div
            style={{
              fontFamily: "Geist Mono",
              fontSize: 25,
              fontWeight: 500,
              letterSpacing: -0.2,
              color: ACCENT,
            }}
          >
            {host}
          </div>
          <div
            style={{
              fontFamily: "Geist Mono",
              fontSize: 16,
              fontWeight: 500,
              letterSpacing: 1.5,
              color: INK_DIM,
            }}
          >
            {tag}
          </div>
        </div>
      </div>
    ),
    { ...size, ...(fonts ? { fonts } : {}) },
  );
}
