import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveSubcategoryPath } from "@/lib/categories";
import { CatalogPageBody, catalogMetadata, type CatalogFilterState } from "../../../catalog-page";

export const dynamic = "force-dynamic";

const MODES = ["sell", "buy", "profiles"];

type Params = { locale: string; mode: string; categorySlug: string; subcategorySlug: string };
type Search = Omit<CatalogFilterState, "mode" | "category" | "subcategories">;

// /sludinajumi/<mode>/<root-slug>/<sub-slug>: the catalog filtered to one
// subcategory at any depth (e.g. /lv/sludinajumi/sell/lopkopiba/vaislas-bulli).
async function resolve(categorySlug: string, subcategorySlug: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("id, slug, parent_id");
  return resolveSubcategoryPath(data ?? [], categorySlug, subcategorySlug);
}

function filtersFor(sp: Search, mode: string, match: { root: { id: string }; sub: { id: string } }): CatalogFilterState {
  const { subcategories: _s, category: _c, mode: _m, ...rest } = sp as CatalogFilterState;
  void _s;
  void _c;
  void _m;
  return { ...rest, mode, category: match.root.id, subcategories: match.sub.id };
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}): Promise<Metadata> {
  const { locale, mode, categorySlug, subcategorySlug } = await params;
  if (!MODES.includes(mode)) return {};
  const match = await resolve(categorySlug, subcategorySlug);
  if (!match) return {};
  return catalogMetadata(locale, filtersFor(await searchParams, mode, match));
}

export default async function CatalogSubcategoryPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}) {
  const { locale, mode, categorySlug, subcategorySlug } = await params;
  if (!MODES.includes(mode)) notFound();
  const match = await resolve(categorySlug, subcategorySlug);
  if (!match) notFound();
  return <CatalogPageBody locale={locale} filters={filtersFor(await searchParams, mode, match)} />;
}
