import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactElement } from "react";
import { ImageResponse } from "next/og";
import sharp from "sharp";

// Shared share image (og:image) for listings and profiles: the photo on the
// left, the facts on a brand-blue panel on the right. Facebook usually hides
// a link's description line, so what matters (price, place, seller) is drawn
// into the picture itself. Rendered by next/og (Satori): inline styles only,
// every <div> with more than one child needs display:flex.
//
// Drawn at 2x (2400x1260) and sent as a high-quality JPEG: Facebook and
// phone screens show it larger than 1200px wide and recompress it, which
// made a 1x picture look grainy. Photos and logos are resized with sharp
// first (Satori's own scaling is rough).

const S = 2; // drawing scale
export const SHARE_SIZE = { width: 1200 * S, height: 630 * S };
const PHOTO_W = 640 * S;
const BADGE = 180 * S;
const SMALL_AVATAR = 44 * S;

export async function shareFonts() {
  const [regular, semibold] = await Promise.all([
    readFile(join(process.cwd(), "assets/fonts/Lexend-400.ttf")),
    readFile(join(process.cwd(), "assets/fonts/Lexend-600.ttf")),
  ]);
  return [
    { name: "Lexend", data: regular, weight: 400 as const, style: "normal" as const },
    { name: "Lexend", data: semibold, weight: 600 as const, style: "normal" as const },
  ];
}

async function fetchStorageImage(url: string | null | undefined): Promise<Buffer | null> {
  if (!url) return null;
  try {
    if (!new URL(url).hostname.endsWith(".supabase.co")) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    return buf.length > 15_000_000 ? null : buf;
  } catch {
    return null;
  }
}

const dataUrl = (buf: Buffer, type: string) => `data:${type};base64,${buf.toString("base64")}`;

// The left-hand photo, cropped to exactly the size it's drawn at.
export async function sharePhoto(url: string | null | undefined): Promise<string | null> {
  const buf = await fetchStorageImage(url);
  if (!buf) return null;
  try {
    const out = await sharp(buf).rotate().resize(PHOTO_W, SHARE_SIZE.height, { fit: "cover" }).jpeg({ quality: 88 }).toBuffer();
    return dataUrl(out, "image/jpeg");
  } catch {
    return null;
  }
}

// A business logo as a square filling its circle: centre-cropped like the
// site's own round avatars (older uploads aren't square), on white.
export async function shareAvatar(url: string | null | undefined, big: boolean): Promise<string | null> {
  const buf = await fetchStorageImage(url);
  if (!buf) return null;
  const px = big ? BADGE : SMALL_AVATAR;
  try {
    const out = await sharp(buf)
      .rotate()
      .resize(px, px, { fit: "cover" })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 92 })
      .toBuffer();
    return dataUrl(out, "image/jpeg");
  } catch {
    return null;
  }
}

// Renders the card and returns it as a JPEG response.
export async function shareImageResponse(card: ReactElement): Promise<Response> {
  const png = Buffer.from(await new ImageResponse(card, { ...SHARE_SIZE, fonts: await shareFonts() }).arrayBuffer());
  // Baseline (not progressive) JPEG: Facebook would read the tags but show
  // no picture for the progressive one.
  const jpg = await sharp(png).jpeg({ quality: 88, progressive: false, chromaSubsampling: "4:4:4" }).toBuffer();
  return new Response(new Uint8Array(jpg), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=600, s-maxage=600" },
  });
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export type ShareCardProps = {
  photo: string | null;
  logoUrl: string | null;
  chip?: { text: string; tone: "sell" | "buy" | "pro" } | null;
  eyebrow?: string | null; // category
  title: string;
  price?: string | null; // "€2800", big
  priceNote?: string | null; // "/kg +PVN", small next to it
  lines: string[]; // location, seller, counts
  avatar?: string | null; // small round logo before the first line (shareAvatar(url, false))
  badge?: string | null; // big round logo above the title (shareAvatar(url, true))
};

const CHIP: Record<"sell" | "buy" | "pro", { bg: string; fg: string }> = {
  sell: { bg: "#e6efe6", fg: "#2f5538" },
  buy: { bg: "#f5ecd9", fg: "#7a5516" },
  pro: { bg: "#ffffff", fg: "#3b5166" },
};

export function ShareCard(p: ShareCardProps) {
  const panelWidth = p.photo ? SHARE_SIZE.width - PHOTO_W : SHARE_SIZE.width;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", fontFamily: "Lexend", background: "#2f4254" }}>
      {p.photo && (
        // eslint-disable-next-line @next/next/no-img-element -- Satori needs a plain <img>
        <img src={p.photo} width={PHOTO_W} height={SHARE_SIZE.height} alt="" />
      )}
      <div
        style={{
          width: panelWidth,
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: `${52 * S}px ${56 * S}px`,
          // Flat, not a gradient: Facebook recompresses previews hard, and a
          // gradient turns blotchy and smears the text edges with it.
          background: "#2f4254",
          color: "#ffffff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {p.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- Satori needs a plain <img>
            <img src={p.logoUrl} height={30 * S} style={{ objectFit: "contain" }} alt="" />
          ) : (
            <div style={{ fontSize: 26 * S, fontWeight: 600 }}>lauks24.lv</div>
          )}
          {p.chip && (
            <div
              style={{
                display: "flex",
                background: CHIP[p.chip.tone].bg,
                color: CHIP[p.chip.tone].fg,
                borderRadius: 999,
                padding: `${6 * S}px ${18 * S}px`,
                fontSize: 22 * S,
                fontWeight: 600,
              }}
            >
              {p.chip.text}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 * S }}>
          {p.badge && (
            // eslint-disable-next-line @next/next/no-img-element -- Satori needs a plain <img>
            <img
              src={p.badge}
              width={BADGE}
              height={BADGE}
              style={{
                borderRadius: 999,
                border: `${4 * S}px solid #ffffff`,
                marginBottom: 10 * S,
                boxShadow: `0 ${8 * S}px ${24 * S}px rgba(0,0,0,0.25)`,
              }}
              alt=""
            />
          )}
          {p.eyebrow && <div style={{ fontSize: 24 * S, color: "#c7d1d9" }}>{clip(p.eyebrow, 40)}</div>}
          <div
            style={{
              fontSize: (p.title.length > 40 ? 44 : 54) * S,
              fontWeight: 600,
              lineHeight: 1.12,
              letterSpacing: -1 * S,
            }}
          >
            {clip(p.title, 80)}
          </div>
          {p.price && (
            <div style={{ display: "flex", alignItems: "baseline", gap: 12 * S, marginTop: 6 * S }}>
              <div style={{ fontSize: (p.price.length > 10 ? 36 : 64) * S, fontWeight: 600, letterSpacing: -1.5 * S }}>
                {p.price}
              </div>
              {p.priceNote && <div style={{ fontSize: 28 * S, color: "#c7d1d9" }}>{p.priceNote}</div>}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 * S }}>
          {p.lines.filter(Boolean).map((line, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 14 * S,
                fontSize: 26 * S,
                color: i === 0 ? "#ffffff" : "#c7d1d9",
              }}
            >
              {i === 0 && p.avatar && (
                // eslint-disable-next-line @next/next/no-img-element -- Satori needs a plain <img>
                <img
                  src={p.avatar}
                  width={SMALL_AVATAR}
                  height={SMALL_AVATAR}
                  style={{ borderRadius: 999, border: `${2 * S}px solid #ffffff` }}
                  alt=""
                />
              )}
              <div style={{ display: "flex" }}>{clip(line, 42)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
