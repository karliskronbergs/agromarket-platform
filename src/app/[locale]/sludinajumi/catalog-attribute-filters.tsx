"use client";

import { useRouter } from "@/i18n/navigation";
import { LivestockFilterPanel, type LivestockFilters } from "@/components/livestock-filter-panel";
import { EquipmentFilterPanel, type EquipmentFilters } from "@/components/equipment-filter-panel";
import { MachineryFilterPanel, type MachineryFilters } from "@/components/machinery-filter-panel";
import { SeedsFilterPanel, type SeedsFilters } from "@/components/seeds-filter-panel";
import type { AnimalGroup } from "@/lib/livestock";

// Mirrors map-view.tsx's applyFilterQuery/clearSpecificFilters: each panel's
// onApply/onClear only ever touches its own fields, everything else in
// baseQuery (mode/category/subcategories/region/q) passes through untouched.
type Kind = "livestock" | "equipment" | "machinery" | "seeds" | null;

const ATTRIBUTE_KEYS = [
  "breed",
  "ageMin",
  "ageMax",
  "quantityMin",
  "priceMin",
  "priceMax",
  "condition",
  "manufacturer",
  "model",
  "title",
  "organic",
] as const;

export function CatalogAttributeFilters({
  kind,
  animalGroup,
  locale,
  basePath,
  baseQuery,
  livestockFilters,
  equipmentFilters,
  machineryFilters,
  seedsFilters,
  labels,
}: {
  kind: Kind;
  animalGroup: AnimalGroup | null;
  locale: string;
  // Current catalog path (/sludinajumi or a clean category path).
  basePath: string;
  baseQuery: Record<string, string>;
  livestockFilters: LivestockFilters;
  equipmentFilters: EquipmentFilters;
  machineryFilters: MachineryFilters;
  seedsFilters: SeedsFilters;
  labels: {
    filterBreed: string;
    anyBreed: string;
    filterAge: string;
    ageMinPlaceholder: string;
    ageMaxPlaceholder: string;
    filterQuantity: string;
    quantityMinPlaceholder: string;
    filterPrice: string;
    priceMinPlaceholder: string;
    priceMaxPlaceholder: string;
    apply: string;
    clearFilters: string;
    ageMonthsShort: string;
    organicCertified: string;
    filterCondition: string;
    anyCondition: string;
    filterManufacturer: string;
    manufacturerPlaceholder: string;
    filterModel: string;
    modelPlaceholder: string;
    filterTitle: string;
    titlePlaceholder: string;
  };
}) {
  const router = useRouter();

  function navigate(extra: Record<string, string | undefined>) {
    const query: Record<string, string> = { ...baseQuery };
    for (const [key, value] of Object.entries(extra)) {
      if (value) query[key] = value;
      else delete query[key];
    }
    router.push({ pathname: basePath, query });
  }

  function clear() {
    const query: Record<string, string> = { ...baseQuery };
    for (const key of ATTRIBUTE_KEYS) delete query[key];
    router.push({ pathname: basePath, query });
  }

  if (kind === "livestock" && animalGroup) {
    return (
      <LivestockFilterPanel
        animalGroup={animalGroup}
        locale={locale}
        filters={livestockFilters}
        labels={labels}
        onApply={navigate}
        onClear={clear}
      />
    );
  }
  if (kind === "equipment") {
    return <EquipmentFilterPanel locale={locale} filters={equipmentFilters} labels={labels} onApply={navigate} onClear={clear} />;
  }
  if (kind === "machinery") {
    return <MachineryFilterPanel locale={locale} filters={machineryFilters} labels={labels} onApply={navigate} onClear={clear} />;
  }
  if (kind === "seeds") {
    return <SeedsFilterPanel filters={seedsFilters} labels={labels} onApply={navigate} onClear={clear} />;
  }
  return null;
}
