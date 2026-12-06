import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveSubcategoryPath } from "@/lib/categories";
import type { MapMode } from "@/components/map-view";
import { MapPageBody, buildMapMetadata, type MapFilters } from "../../../shared";

export const dynamic = "force-dynamic";

const VALID_MODES: MapMode[] = ["sell", "buy", "profiles"];

// /map/<mode>/<root-slug>/<sub-slug>: a subcategory at any depth gets its
// own crawlable page (e.g. /lv/map/sell/lopkopiba/vaislas-bulli). It shows
// exactly what the root page filtered to that one subcategory shows; the
// old ?subcategories=<id> form of a single subcategory redirects here.
type Params = { locale: string; mode: string; categorySlug: string; subcategorySlug: string };
type Search = Omit<MapFilters, "mode" | "category" | "subcategories">;

async function resolve(categorySlug: string, subcategorySlug: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("categories").select("id, slug, parent_id");
  return resolveSubcategoryPath(data ?? [], categorySlug, subcategorySlug);
}

function queryStringOf(searchParams: Record<string, string | undefined>): string {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (value && key !== "subcategories" && key !== "category" && key !== "mode") qs.set(key, value);
  }
  return qs.toString();
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}): Promise<Metadata> {
  const { locale, mode, categorySlug, subcategorySlug } = await params;
  if (!VALID_MODES.includes(mode as MapMode)) return {};
  const match = await resolve(categorySlug, subcategorySlug);
  if (!match) return {};
  const qs = queryStringOf(await searchParams);
  return buildMapMetadata(
    locale,
    mode as MapMode,
    match.sub.id,
    `/map/${mode}/${categorySlug}/${subcategorySlug}${qs ? `?${qs}` : ""}`,
  );
}

export default async function MapSubcategoryPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}) {
  const { locale, mode, categorySlug, subcategorySlug } = await params;
  if (!VALID_MODES.includes(mode as MapMode)) notFound();
  const match = await resolve(categorySlug, subcategorySlug);
  if (!match) notFound();

  const sp = await searchParams;
  return (
    <MapPageBody
      locale={locale}
      filters={{ ...sp, mode, category: match.root.id, subcategories: match.sub.id }}
    />
  );
}
