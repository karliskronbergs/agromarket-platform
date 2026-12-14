import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getActiveRegionsCached, getCategoriesCached } from "@/lib/cached-data";

export async function SiteFooter({ locale }: { locale: string }) {
  const t = await getTranslations("Footer");
  const tNav = await getTranslations("Nav");
  // Cached across requests (cached-data.ts): the footer is on every page.
  const [allCategories, regions] = await Promise.all([
    getCategoriesCached(),
    getActiveRegionsCached(),
  ]);
  const rootCategories = allCategories.filter((c) => !c.parent_id);

  // Internal links for crawl discovery, pointing straight at the clean
  // landing pages (/map/profiles/<category>, /uznemumi/<region>) rather
  // than query URLs -- most-common regions first, capped so the footer
  // doesn't sprawl (every region page also links to all the others).
  const topRegions = regions.slice(0, 8);

  return (
    <footer className="border-t border-line bg-white text-muted">
      {/* Mobile: simplified -- links + copyright only */}
      <div className="flex flex-col gap-2.5 px-4 pb-7 pt-6 text-[13px] sm:hidden">
        <div className="flex flex-wrap gap-4">
          <Link href="/privacy" className="transition hover:text-ink">
            {t("privacyPolicy")}
          </Link>
          <Link href="/terms" className="transition hover:text-ink">
            {t("terms")}
          </Link>
        </div>
        <span>{t("rights", { year: new Date().getFullYear() })}</span>
      </div>

      {/* Desktop: full footer */}
      <div className="mx-auto hidden max-w-[1328px] flex-col gap-8 px-4 py-11 pb-7 sm:flex sm:px-6">
        <div className="flex flex-wrap justify-between gap-8">
          <div className="flex max-w-[340px] flex-col gap-3">
            <span className="font-sans text-lg font-bold tracking-[-0.01em] text-muted">Lauks24.lv</span>
            <p className="m-0 text-sm leading-relaxed">{t("tagline")}</p>
          </div>
          <div className="flex flex-wrap gap-14 text-sm">
            <div className="flex flex-col gap-2.5">
              <span className="mb-1 text-base font-semibold text-muted">{t("platform")}</span>
              <Link href="/map" className="transition hover:text-ink">
                {tNav("map")}
              </Link>
              <Link href="/sludinajumi" className="transition hover:text-ink">
                {tNav("catalog")}
              </Link>
              <Link href="/auth/sign-up" className="transition hover:text-ink">
                {tNav("createProfile")}
              </Link>
            </div>
            {(rootCategories ?? []).length > 0 && (
              <div className="flex flex-col gap-2.5">
                <span className="mb-1 text-base font-semibold text-muted">{t("categories")}</span>
                {(rootCategories ?? []).map((c) => (
                  <Link
                    key={c.id}
                    href={`/map/profiles/${c.slug}`}
                    className="transition hover:text-ink"
                  >
                    {locale === "lv" ? c.name_lv : c.name_en}
                  </Link>
                ))}
              </div>
            )}
            {topRegions.length > 0 && (
              <div className="flex flex-col gap-2.5">
                <span className="mb-1 text-base font-semibold text-muted">{t("regions")}</span>
                {topRegions.map((r) => (
                  <Link
                    key={r.code}
                    href={`/uznemumi/${r.slug}`}
                    className="transition hover:text-ink"
                  >
                    {r.name}
                  </Link>
                ))}
              </div>
            )}
            <div className="flex flex-col gap-2.5">
              <span className="mb-1 text-base font-semibold text-muted">{t("information")}</span>
              <Link href="/privacy" className="transition hover:text-ink">
                {t("privacyPolicy")}
              </Link>
              <Link href="/terms" className="transition hover:text-ink">
                {t("terms")}
              </Link>
            </div>
          </div>
        </div>
        <div className="border-t border-line pt-5 text-[13px] text-muted">
          {t("rights", { year: new Date().getFullYear() })}
        </div>
      </div>
    </footer>
  );
}
