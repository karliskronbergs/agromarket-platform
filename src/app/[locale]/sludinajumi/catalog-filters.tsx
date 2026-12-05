"use client";

import { useRouter } from "@/i18n/navigation";
import { CategoryFilterBar } from "@/components/category-filter-bar";
import type { LocalizedCategoryRow } from "@/lib/categories";
import type { MapMode } from "@/components/map-view";

// Same chip-row + subcategory-dropdown component the map page uses (see
// MAP_PANEL_SPEC.md) -- the only difference here is onSelect does a plain
// router.push with query params instead of the map's extra "clean URL for
// root categories" special-casing, since this page has no [categorySlug]
// route of its own.
export function CatalogFilters({
  categories,
  mode,
  selectedCategory,
  selectedSubcategories,
  counts,
  locale,
  allLabel,
  region,
}: {
  categories: LocalizedCategoryRow[];
  mode: MapMode;
  selectedCategory?: string;
  selectedSubcategories: string[];
  counts: Record<string, number>;
  locale: string;
  allLabel: string;
  region?: string;
}) {
  const router = useRouter();

  function handleSelect(categoryId: string | null, subcategoryIds: string[]) {
    const query: Record<string, string> = { mode };
    if (categoryId) query.category = categoryId;
    if (subcategoryIds.length > 0) query.subcategories = subcategoryIds.join(",");
    if (region) query.region = region;
    router.push({ pathname: "/sludinajumi", query });
  }

  return (
    <CategoryFilterBar
      categories={categories}
      mode={mode}
      selectedCategory={selectedCategory}
      selectedSubcategories={selectedSubcategories}
      counts={counts}
      locale={locale}
      allLabel={allLabel}
      onSelect={handleSelect}
    />
  );
}
