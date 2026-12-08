// Facebook keeps a share image under its exact URL and won't download it
// again (not even on "Scrape Again"), so the og:image URL carries a short
// fingerprint of everything drawn in it: any change -> new URL -> fresh
// picture. Bump SHARE_DESIGN when src/lib/share-card.tsx changes.
const SHARE_DESIGN = 11;

export function shareVersion(parts: unknown[]): string {
  const text = JSON.stringify([SHARE_DESIGN, ...parts]);
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
