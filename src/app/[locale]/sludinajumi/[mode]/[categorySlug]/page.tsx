import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { catalogHref } from "@/lib/categories";
import { CatalogPageBody, catalogMetadata, type CatalogFilterState } from "../../catalog-page";

export const dynamic = "force-dynamic";

const MODES = ["sell", "buy", "profiles"];

type Params = { locale: string; mode: string; categorySlug: string };
type Search = Omit<CatalogFilterState, "mode" | "category">;

// /sludinajumi/<mode>/<root-slug>: the catalog filtered to a root category.
async function resolveRoot(categorySlug: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("id, slug, parent_id");
  const root = (data ?? []).find((c) => c.slug === categorySlug && !c.parent_id);
  return root ? { root, categories: data ?? [] } : null;
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}): Promise<Metadata> {
  const { locale, mode, categorySlug } = await params;
  if (!MODES.includes(mode)) return {};
  const match = await resolveRoot(categorySlug);
  if (!match) return {};
  return catalogMetadata(locale, { ...(await searchParams), mode, category: match.root.id });
}

export default async function CatalogCategoryPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}) {
  const { locale, mode, categorySlug } = await params;
  if (!MODES.includes(mode)) notFound();
  const match = await resolveRoot(categorySlug);
  if (!match) notFound();
  const sp = await searchParams;

  // One subcategory in the query has its own path -- go there.
  const target = catalogHref(match.categories, { ...sp, mode, category: match.root.id });
  if (target.pathname !== `/sludinajumi/${mode}/${categorySlug}`) {
    const qs = new URLSearchParams(target.query).toString();
    permanentRedirect(`/${locale}${target.pathname}${qs ? `?${qs}` : ""}`);
  }

  return <CatalogPageBody locale={locale} filters={{ ...sp, mode, category: match.root.id }} />;
}
