import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActiveRegions } from "@/lib/regions";

export async function SiteFooter({ locale }: { locale: string }) {
  const t = await getTranslations("Footer");
  const tNav = await getTranslations("Nav");
  const supabase = await createClient();
  const [{ data: logoSetting }, { data: rootCategories }, regions] = await Promise.all([
    supabase.from("site_settings").select("value").eq("key", "logo_url").maybeSingle(),
    supabase.from("categories").select("id, slug, name_lv, name_en").is("parent_id", null).order("sort_order"),
    getActiveRegions(supabase),
  ]);
  const logoUrl = logoSetting?.value ?? null;

  // Internal links for crawl discovery, pointing straight at the clean
  // landing pages (/map/profiles/<category>, /uznemumi/<region>) rather
  // than query URLs -- most-common regions first, capped so the footer
  // doesn't sprawl (every region page also links to all the others).
  const topRegions = regions.slice(0, 8);

  return (
    <footer className="bg-brand-dark text-on-brand-muted">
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
                    href={`/map/profiles/${c.slug}`}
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
                    href={`/uznemumi/${r.slug}`}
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
