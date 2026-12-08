import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { getActiveRegions } from "@/lib/regions";
import { ProfileCard } from "@/components/profile-card";
import { getProProfileIds } from "@/lib/pro";
import { pageMetadata } from "@/lib/metadata";
import { buildBreadcrumbJsonLd, buildItemListJsonLd, safeJsonLd } from "@/lib/structured-data";

// One crawlable landing page per region (/lv/uznemumi/dobeles-novads):
// the businesses there, plus links to every other region. The catalog's
// ?mode=profiles&region=... view of the same list points its canonical
// here, so the two don't compete in search.
export const dynamic = "force-dynamic";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lauks24.lv";

async function loadRegion(regionSlug: string) {
  const supabase = await createClient();
  const regions = await getActiveRegions(supabase);
  return { supabase, regions, region: regions.find((r) => r.slug === regionSlug) };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; regionSlug: string }>;
}): Promise<Metadata> {
  const { locale, regionSlug } = await params;
  const { region } = await loadRegion(regionSlug);
  if (!region) return {};
  const t = await getTranslations({ locale, namespace: "Catalog" });
  return pageMetadata({
    locale,
    pathAndQuery: `/uznemumi/${region.slug}`,
    title: t("regionTitle", { region: region.name }),
    description: t("regionDescription", { region: region.name, count: region.count }),
  });
}

export default async function RegionPage({ params }: { params: Promise<{ locale: string; regionSlug: string }> }) {
  const { locale, regionSlug } = await params;
  const { supabase, regions, region } = await loadRegion(regionSlug);
  if (!region) notFound();

  const t = await getTranslations("Catalog");
  const tNav = await getTranslations("Nav");

  const { data: profiles } = await supabase
    .from("profiles")
    .select("id, business_name, slug, address, avatar_url, verified, admin_badge, view_count, listing_view_count")
    .eq("status", "active")
    .eq("region_code", region.code);

  // Same order as the map's business list: admin first, then most viewed.
  const sorted = (profiles ?? []).sort(
    (a, b) =>
      Number(b.admin_badge) - Number(a.admin_badge) ||
      (b.view_count ?? 0) + (b.listing_view_count ?? 0) - ((a.view_count ?? 0) + (a.listing_view_count ?? 0)),
  );

  const proIds = await getProProfileIds(supabase, sorted.map((p) => p.id));

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: tNav("tabHome"), url: `${SITE_URL}/${locale}` },
    { name: region.name, url: `${SITE_URL}/${locale}/uznemumi/${region.slug}` },
  ]);
  const itemListJsonLd = buildItemListJsonLd(sorted.map((p) => `${SITE_URL}/${locale}/profiles/${p.slug}`));
  const otherRegions = regions.filter((r) => r.code !== region.code);

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbJsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(itemListJsonLd) }} />
      <main className="mx-auto flex w-full max-w-[1328px] flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-col gap-2">
          <h1 className="m-0 text-balance text-[26px] font-semibold leading-[1.15] tracking-[-0.02em] text-ink sm:text-[32px]">
            {t("regionTitle", { region: region.name })}
          </h1>
          <p className="m-0 max-w-[65ch] text-[15px] text-muted">
            {t("regionDescription", { region: region.name, count: region.count })}
          </p>
        </div>

        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(240px,1fr))]">
          {sorted.map((p) => (
            <ProfileCard
              key={p.id}
              p={{
                id: p.id,
                href: `/profiles/${p.slug}`,
                title: p.business_name,
                subtitle: p.address,
                imageUrl: p.avatar_url,
                verified: !!p.verified,
                adminBadge: !!p.admin_badge,
                pro: proIds.has(p.id),
              }}
            />
          ))}
        </div>

        {otherRegions.length > 0 && (
          <nav aria-labelledby="other-regions" className="flex flex-col gap-3 border-t border-line pt-6">
            <h2 id="other-regions" className="m-0 text-base font-semibold text-ink">
              {t("otherRegions")}
            </h2>
            <div className="flex flex-wrap gap-2">
              {otherRegions.map((r) => (
                <Link
                  key={r.code}
                  href={`/uznemumi/${r.slug}`}
                  className="rounded-full border border-line bg-white px-3 py-1.5 text-sm text-ink transition hover:border-action"
                >
                  {r.name} <span className="text-faint">({r.count})</span>
                </Link>
              ))}
            </div>
          </nav>
        )}
      </main>
    </>
  );
}
