import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactElement } from "react";
import { ImageResponse } from "next/og";
import sharp from "sharp";

// Shared share image (og:image) for listings and profiles: the photo on the
// left, the facts on a brand-blue panel on the right, and the business on a
// white stripe across the panel (its logo uncropped + name in brand blue).
// Facebook usually hides a link's description line, so what matters (price,
// place, seller) is drawn into the picture itself. Rendered by next/og
// (Satori): inline styles only, every <div> with more than one child needs
// display:flex.
//
// Sent as an exactly 1200x630 PNG (sRGB, lightly sharpened after
// rendering so edges survive Facebook's shrink): Facebook read the tags but
// showed no picture for a 2400x1260 JPEG (progressive or baseline), and a
// bigger PNG (1800x945) only made it downscale more. Photos and logos are resized with sharp first
// (Satori's own scaling is rough), which keeps them clean.
// Facebook shows every link picture as a 500x261 JPEG (quality 75), so
// nothing here may be smaller than ~30px at 1200 wide (~13px after that
// shrink) or it turns to mush; the type sizes below are set for that.
// Bump SHARE_DESIGN in share-version.ts when the look changes.

const S = 1; // drawing scale; layout sizes below are in 1200x630 units
const px = (n: number) => Math.round(n * S);
// Drawing a share image costs ~2 s of server CPU and every link preview /
// crawler fetches it, so Vercel's CDN keeps each one for a day and serves the
// old copy for up to a week while a fresh one is drawn in the background.
// (Next.js itself won't cache these routes: image routes with URL params
// always render on request.)
export const SHARE_IMAGE_CACHE = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

export const SHARE_SIZE = { width: px(1200), height: px(630) };
const PHOTO_W = px(640);
const PAD_X = 56;

const BRAND = "#3b5166";
const PANEL = "#2f4254";
const MUTED_ON_PANEL = "#c7d1d9";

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
    const out = await sharp(buf).rotate().resize(PHOTO_W, SHARE_SIZE.height, { fit: "cover" }).jpeg({ quality: 90 }).toBuffer();
    return dataUrl(out, "image/jpeg");
  } catch {
    return null;
  }
}

export type ShareLogo = { src: string; width: number; height: number };

// A business logo for the white stripe: whole (not cropped), with any plain
// margin around it trimmed off (older uploads are e.g. a logo on a white
// A4-shaped page), fitted into a box of maxW x maxH (1x units).
export async function shareLogo(url: string | null | undefined, maxW: number, maxH: number): Promise<ShareLogo | null> {
  const buf = await fetchStorageImage(url);
  if (!buf) return null;
  try {
    const base = sharp(buf).rotate().flatten({ background: "#ffffff" });
    let trimmed: Buffer;
    try {
      trimmed = await base.clone().trim({ threshold: 20 }).toBuffer();
    } catch {
      trimmed = await base.clone().toBuffer();
    }
    const { data, info } = await sharp(trimmed)
      .resize(px(maxW), px(maxH), { fit: "inside", withoutEnlargement: false })
      .png()
      .toBuffer({ resolveWithObject: true });
    return { src: dataUrl(data, "image/png"), width: info.width, height: info.height };
  } catch {
    return null;
  }
}

// Renders the card, sharpens it lightly and returns it as an sRGB PNG.
export async function shareImageResponse(card: ReactElement): Promise<Response> {
  const png = Buffer.from(await new ImageResponse(card, { ...SHARE_SIZE, fonts: await shareFonts() }).arrayBuffer());
  const out = await sharp(png)
    .sharpen({ sigma: 0.6, m1: 0.5, m2: 1.5 })
    .withIccProfile("srgb")
    .png({ compressionLevel: 9 })
    .toBuffer();
  return new Response(new Uint8Array(out), {
    headers: { "Content-Type": "image/png", "Cache-Control": SHARE_IMAGE_CACHE },
  });
}

const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

export type ShareCardProps = {
  photo: string | null;
  siteLogoUrl: string | null;
  chip?: { text: string; tone: "sell" | "buy" | "pro" } | null;
  eyebrow?: string | null; // category, above the title
  title?: string | null; // the listing's title (profiles put their name in the stripe)
  price?: string | null; // "€2800", big
  priceNote?: string | null; // "/kg +PVN", small next to it
  // The business: a white stripe with its logo and name in brand blue.
  // "large" is the profile's centrepiece; "small" sits at the bottom of a
  // listing.
  stripe: { logo: ShareLogo | null; name: string; sub?: string | null; size: "large" | "small" };
  lines?: string[]; // under the stripe (profiles: region, listing count)
};

const CHIP: Record<"sell" | "buy" | "pro", { bg: string; fg: string }> = {
  sell: { bg: "#e9eef3", fg: "#2f4254" },
  buy: { bg: "#f5ecd9", fg: "#7a5516" },
  pro: { bg: "#e8604f", fg: "#ffffff" }, // coral, the Pro mark colour (--color-pro)
};

function Stripe({ stripe }: { stripe: ShareCardProps["stripe"] }) {
  const large = stripe.size === "large";
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: px(22),
        background: "#ffffff",
        // full panel width: bleeds over the panel's side padding
        marginLeft: px(-PAD_X),
        marginRight: px(-PAD_X),
        // the small (listing) stripe sits flush on the bottom edge
        marginBottom: large ? 0 : px(-52),
        padding: large ? `${px(22)}px ${px(PAD_X)}px` : `${px(20)}px ${px(PAD_X)}px ${px(30)}px`,
      }}
    >
      {stripe.logo && (
        // eslint-disable-next-line @next/next/no-img-element -- Satori needs a plain <img>
        <img src={stripe.logo.src} width={stripe.logo.width} height={stripe.logo.height} alt="" />
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: px(4), flexShrink: 1 }}>
        <div
          style={{
            fontSize: px(large ? (stripe.name.length > 22 ? 42 : 50) : 38),
            fontWeight: 600,
            lineHeight: 1.1,
            letterSpacing: px(large ? -1 : -0.5),
            color: BRAND,
          }}
        >
          {clip(stripe.name, large ? 40 : 24)}
        </div>
        {stripe.sub && <div style={{ fontSize: px(30), color: "#5d6670" }}>{clip(stripe.sub, 26)}</div>}
      </div>
    </div>
  );
}

export function ShareCard(p: ShareCardProps) {
  const panelWidth = p.photo ? SHARE_SIZE.width - PHOTO_W : SHARE_SIZE.width;
  const large = p.stripe.size === "large";
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", fontFamily: "Lexend", background: PANEL }}>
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
          padding: `${px(52)}px ${px(PAD_X)}px`,
          // Flat, not a gradient: Facebook recompresses previews hard, and a
          // gradient turns blotchy and smears the text edges with it.
          background: PANEL,
          color: "#ffffff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {p.siteLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- Satori needs a plain <img>
            <img src={p.siteLogoUrl} height={px(42)} style={{ objectFit: "contain" }} alt="" />
          ) : (
            <div style={{ fontSize: px(36), fontWeight: 600 }}>lauks24.lv</div>
          )}
          {p.chip && (
            <div
              style={{
                display: "flex",
                background: CHIP[p.chip.tone].bg,
                color: CHIP[p.chip.tone].fg,
                borderRadius: 999,
                padding: `${px(8)}px ${px(24)}px`,
                fontSize: px(32),
                fontWeight: 600,
              }}
            >
              {p.chip.text}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: px(14) }}>
          {p.eyebrow && <div style={{ fontSize: px(32), color: MUTED_ON_PANEL }}>{clip(p.eyebrow, 30)}</div>}
          {p.title && (
            <div
              style={{
                fontSize: px(p.title.length > 40 ? 44 : 54),
                fontWeight: 600,
                lineHeight: 1.12,
                letterSpacing: px(-1),
              }}
            >
              {clip(p.title, 80)}
            </div>
          )}
          {p.price && (
            <div style={{ display: "flex", alignItems: "baseline", gap: px(12), marginTop: px(6) }}>
              <div style={{ fontSize: px(p.price.length > 10 ? 40 : 72), fontWeight: 600, letterSpacing: px(-1.5) }}>
                {p.price}
              </div>
              {p.priceNote && <div style={{ fontSize: px(36), color: MUTED_ON_PANEL }}>{p.priceNote}</div>}
            </div>
          )}
          {large && <Stripe stripe={p.stripe} />}
        </div>

        {large ? (
          <div style={{ display: "flex", flexDirection: "column", gap: px(10) }}>
            {(p.lines ?? []).filter(Boolean).map((line, i) => (
              <div key={i} style={{ display: "flex", fontSize: px(36), fontWeight: 600, color: i === 0 ? "#ffffff" : MUTED_ON_PANEL }}>
                {clip(line, 26)}
              </div>
            ))}
          </div>
        ) : (
          <Stripe stripe={p.stripe} />
        )}
      </div>
    </div>
  );
}
