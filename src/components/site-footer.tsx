import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";

export async function SiteFooter({ locale }: { locale: string }) {
  const t = await getTranslations("Footer");
  const tNav = await getTranslations("Nav");
  const supabase = await createClient();
  const [{ data: logoSetting }, { data: rootCategories }, { data: regionRows }] = await Promise.all([
    supabase.from("site_settings").select("value").eq("key", "logo_url").maybeSingle(),
    supabase.from("categories").select("id, slug, name_lv, name_en").is("parent_id", null).order("sort_order"),
    supabase.from("profiles").select("region_code, region_name").eq("status", "active").not("region_code", "is", null),
  ]);
  const logoUrl = logoSetting?.value ?? null;

  // Internal links for crawl discovery into the catalog page's filtered
  // views (see sitemap.ts for which combinations get indexed directly) --
  // most-common regions first, capped so the footer doesn't sprawl.
  const regionCounts = new Map<string, { name: string; count: number }>();
  for (const r of regionRows ?? []) {
    if (!r.region_code) continue;
    const entry = regionCounts.get(r.region_code) ?? { name: r.region_name ?? r.region_code, count: 0 };
    entry.count += 1;
    regionCounts.set(r.region_code, entry);
  }
  const topRegions = Array.from(regionCounts.entries())
    .map(([code, v]) => ({ code, ...v }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return (
    <footer className="bg-[#2f4254] text-[#d6dee6]">
      {/* Mobile: simplified -- links + copyright only */}
      <div className="flex flex-col gap-2.5 px-4 pb-7 pt-6 text-[13px] sm:hidden">
        <div className="flex flex-wrap gap-4">
          <Link href="/privacy" className="transition hover:text-white">
            {t("privacyPolicy")}
          </Link>
          <Link href="/terms" className="transition hover:text-white">
            {t("terms")}
          </Link>
        </div>
        <span>{t("rights", { year: new Date().getFullYear() })}</span>
      </div>

      {/* Desktop: full footer */}
      <div className="mx-auto hidden max-w-[1328px] flex-col gap-8 px-4 py-11 pb-7 sm:flex sm:px-6">
        <div className="flex flex-wrap justify-between gap-8">
          <div className="flex max-w-[340px] flex-col gap-3">
            {logoUrl ? (
              <Image src={logoUrl} alt="lauks24.lv" width={120} height={26} className="h-[26px] w-auto self-start" />
            ) : (
              <span className="font-sans text-base font-bold text-white">lauks24.lv</span>
            )}
            <p className="m-0 text-sm leading-relaxed">{t("tagline")}</p>
          </div>
          <div className="flex flex-wrap gap-14 text-sm">
            <div className="flex flex-col gap-2.5">
              <span className="font-semibold text-white">{t("platform")}</span>
              <Link href="/map" className="transition hover:text-white">
                {tNav("map")}
              </Link>
              <Link href="/sludinajumi" className="transition hover:text-white">
                {tNav("catalog")}
              </Link>
              <Link href="/auth/sign-up" className="transition hover:text-white">
                {tNav("createProfile")}
              </Link>
            </div>
            {(rootCategories ?? []).length > 0 && (
              <div className="flex flex-col gap-2.5">
                <span className="font-semibold text-white">{t("categories")}</span>
                {(rootCategories ?? []).map((c) => (
                  <Link
                    key={c.id}
                    href={{ pathname: "/sludinajumi", query: { category: c.id } }}
                    className="transition hover:text-white"
                  >
                    {locale === "lv" ? c.name_lv : c.name_en}
                  </Link>
                ))}
              </div>
            )}
            {topRegions.length > 0 && (
              <div className="flex flex-col gap-2.5">
                <span className="font-semibold text-white">{t("regions")}</span>
                {topRegions.map((r) => (
                  <Link
                    key={r.code}
                    href={{ pathname: "/sludinajumi", query: { mode: "profiles", region: r.code } }}
                    className="transition hover:text-white"
                  >
                    {r.name}
                  </Link>
                ))}
              </div>
            )}
            <div className="flex flex-col gap-2.5">
              <span className="font-semibold text-white">{t("information")}</span>
              <Link href="/privacy" className="transition hover:text-white">
                {t("privacyPolicy")}
              </Link>
              <Link href="/terms" className="transition hover:text-white">
                {t("terms")}
              </Link>
            </div>
          </div>
        </div>
        <div className="border-t border-white/12 pt-5 text-[13px] text-[#aebccb]">
          {t("rights", { year: new Date().getFullYear() })}
        </div>
      </div>
    </footer>
  );
}
