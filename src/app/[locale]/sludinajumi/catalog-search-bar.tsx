"use client";

import { useRouter } from "@/i18n/navigation";
import { MapSearchBar } from "@/components/map-search-bar";

// Same component the map page uses for its search box -- onSearch here does
// a router.push with the other active filters preserved instead of the
// map's client-side refetch, but the look/behavior is identical.
export function CatalogSearchBar({
  value,
  placeholder,
  basePath,
  baseQuery,
}: {
  value?: string;
  placeholder: string;
  // Current catalog path (/sludinajumi or a clean category path).
  basePath: string;
  baseQuery: Record<string, string>;
}) {
  const router = useRouter();

  return (
    <MapSearchBar
      value={value}
      placeholder={placeholder}
      onSearch={(q) => {
        const query: Record<string, string> = { ...baseQuery };
        if (q) query.q = q;
        else delete query.q;
        router.push({ pathname: basePath, query });
      }}
    />
  );
}
