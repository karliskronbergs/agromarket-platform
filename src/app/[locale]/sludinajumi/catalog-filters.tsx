"use client";

import { useRouter } from "@/i18n/navigation";
import { CategoryFilterBar } from "@/components/category-filter-bar";
import { catalogHref, type LocalizedCategoryRow } from "@/lib/categories";
import type { MapMode } from "@/components/map-view";

// Same chip-row + subcategory-dropdown component the map page uses (see
// MAP_PANEL_SPEC.md); a selected category navigates to its clean
// /sludinajumi/<mode>/<root>[/<sub>] URL via catalogHref.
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
    router.push(catalogHref(categories, query));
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
