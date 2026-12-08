import { readFile } from "node:fs/promises";
import { join } from "node:path";

// Shared 1200x630 share image (og:image) for listings and profiles: the
// photo on the left, the facts on a brand-blue panel on the right. Facebook
// usually hides a link's description line, so what matters (price, place,
// seller) is drawn into the picture itself. Rendered by next/og (Satori):
// inline styles only, every <div> with more than one child needs
// display:flex.

export const SHARE_SIZE = { width: 1200, height: 630 };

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

// A photo as a data: URL Satori can draw, or null. Only JPEG/PNG (Satori
// can't decode WebP), and only from our own Supabase storage.
export async function sharePhoto(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  try {
    const host = new URL(url).hostname;
    if (!host.endsWith(".supabase.co")) return null;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    const type = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!res.ok || !["image/jpeg", "image/png"].includes(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > 8_000_000) return null;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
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
  avatar?: string | null; // small round logo before the first line
  badge?: string | null; // big round logo above the title (profiles)
};

const CHIP: Record<"sell" | "buy" | "pro", { bg: string; fg: string }> = {
  sell: { bg: "#e6efe6", fg: "#2f5538" },
  buy: { bg: "#f5ecd9", fg: "#7a5516" },
  pro: { bg: "#ffffff", fg: "#3b5166" },
};

export function ShareCard(p: ShareCardProps) {
  const panelWidth = p.photo ? 560 : 1200;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", fontFamily: "Lexend", background: "#2f4254" }}>
      {p.photo && (
        // eslint-disable-next-line @next/next/no-img-element -- Satori needs a plain <img>
        <img src={p.photo} width={640} height={630} style={{ objectFit: "cover" }} alt="" />
      )}
      <div
        style={{
          width: panelWidth,
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "52px 56px",
          background: "linear-gradient(160deg, #3b5166 0%, #2c3e4d 60%, #212e38 100%)",
          color: "#ffffff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {p.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- Satori needs a plain <img>
            <img src={p.logoUrl} height={30} style={{ objectFit: "contain" }} alt="" />
          ) : (
            <div style={{ fontSize: 26, fontWeight: 600 }}>lauks24.lv</div>
          )}
          {p.chip && (
            <div
              style={{
                display: "flex",
                background: CHIP[p.chip.tone].bg,
                color: CHIP[p.chip.tone].fg,
                borderRadius: 999,
                padding: "6px 18px",
                fontSize: 22,
                fontWeight: 600,
              }}
            >
              {p.chip.text}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {p.badge && (
            // eslint-disable-next-line @next/next/no-img-element -- Satori needs a plain <img>
            <img
              src={p.badge}
              width={180}
              height={180}
              style={{
                borderRadius: 999,
                background: "#ffffff",
                objectFit: "contain",
                border: "4px solid #ffffff",
                marginBottom: 10,
                boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
              }}
              alt=""
            />
          )}
          {p.eyebrow && <div style={{ fontSize: 24, color: "#c7d1d9" }}>{clip(p.eyebrow, 40)}</div>}
          <div style={{ fontSize: p.title.length > 40 ? 44 : 54, fontWeight: 600, lineHeight: 1.12, letterSpacing: -1 }}>
            {clip(p.title, 80)}
          </div>
          {p.price && (
            <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginTop: 6 }}>
              <div style={{ fontSize: p.price.length > 10 ? 36 : 64, fontWeight: 600, letterSpacing: -1.5 }}>{p.price}</div>
              {p.priceNote && <div style={{ fontSize: 28, color: "#c7d1d9" }}>{p.priceNote}</div>}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {p.lines.filter(Boolean).map((line, i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 26, color: i === 0 ? "#ffffff" : "#c7d1d9" }}>
              {i === 0 && p.avatar && (
                // eslint-disable-next-line @next/next/no-img-element -- Satori needs a plain <img>
                <img
                  src={p.avatar}
                  width={44}
                  height={44}
                  style={{ borderRadius: 999, background: "#ffffff", objectFit: "contain", border: "2px solid #ffffff" }}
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
