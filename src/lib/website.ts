// A seller-entered website ("zalajuseklas.lv", "https://www.x.lv/") as a
// safe link plus a short label for display. Null for anything that isn't a
// plain http(s) address.
export function websiteLink(raw: string | null | undefined): { href: string; label: string } | null {
  const value = raw?.trim();
  if (!value) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || !url.hostname.includes(".")) return null;
    const label = (url.hostname.replace(/^www\./, "") + url.pathname.replace(/\/$/, "")).slice(0, 60);
    return { href: url.toString(), label };
  } catch {
    return null;
  }
}
