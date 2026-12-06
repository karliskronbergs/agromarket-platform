import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { catalogHref } from "@/lib/categories";
import { CatalogPageBody, catalogMetadata, type CatalogFilterState } from "./catalog-page";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<CatalogFilterState>;
}): Promise<Metadata> {
  const { locale } = await params;
  return catalogMetadata(locale, await searchParams);
}

// "Visi sludinājumi" without a category. A category in the query (old
// links: ?category=<id>[&subcategories=...]) permanently redirects to its
// clean /sludinajumi/<mode>/<root>[/<sub>] URL, keeping the other filters.
export default async function CatalogPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<CatalogFilterState>;
}) {
  const { locale } = await params;
  const filters = await searchParams;

  if (filters.category || filters.subcategories) {
    const supabase = await createClient();
    const { data: categories } = await supabase.from("categories").select("id, slug, parent_id");
    const { pathname, query } = catalogHref(categories ?? [], { ...filters });
    if (pathname !== "/sludinajumi") {
      const qs = new URLSearchParams(query).toString();
      permanentRedirect(`/${locale}${pathname}${qs ? `?${qs}` : ""}`);
    }
  }

  return <CatalogPageBody locale={locale} filters={filters} />;
}
