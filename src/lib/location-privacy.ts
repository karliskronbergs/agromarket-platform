import type { SupabaseClient } from "@supabase/supabase-js";

// "Atrašanās vieta kartē" on the profile form (migration 0056).
export type LocationMode = "exact" | "approx" | "hidden";
export const LOCATION_MODES: LocationMode[] = ["exact", "approx", "hidden"];

export function parseLocationMode(value: unknown): LocationMode {
  return value === "approx" || value === "hidden" ? value : "exact";
}

// Approximate location: the centre of a ~5.5 x 5 km grid cell, so everyone in
// the same cell gets the same point and the exact spot can't be worked back.
const LAT_STEP = 0.05;
const LNG_STEP = 0.08;
export function blurCoords(lat: number, lng: number): { lat: number; lng: number } {
  const cell = (v: number, step: number) => Math.floor(v / step) * step + step / 2;
  return { lat: Number(cell(lat, LAT_STEP).toFixed(4)), lng: Number(cell(lng, LNG_STEP).toFixed(4)) };
}

// Each profile's mode, in its own query: before migration 0056 the column
// doesn't exist and asking for it would fail the page's main query. Missing
// column or row -> "exact" (how every profile behaved before).
export async function getLocationModes(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: SupabaseClient<any, any, any>,
  profileIds: string[],
): Promise<Map<string, LocationMode>> {
  const out = new Map<string, LocationMode>();
  if (profileIds.length === 0) return out;
  const { data, error } = await supabase.from("profiles").select("id, location_mode").in("id", profileIds);
  if (error || !data) return out;
  for (const row of data as { id: string; location_mode: string | null }[]) {
    out.set(row.id, parseLocationMode(row.location_mode));
  }
  return out;
}

type Point = { lat: number; lng: number };
type Geo = Point & { regionName: string | null; regionCode: string | null };

// What a profile save stores for its location (profile actions.ts). The
// address is looked up only when the point has to come from it: the address
// changed, there's no point yet (the last lookup found nothing or
// OpenStreetMap didn't answer -- so a resave retries), or the profile moves to
// exact/approx from a mode that kept no exact point. Otherwise the stored point
// is reused, so an approx profile isn't knocked off the map by OpenStreetMap
// being down while the business only edits its description.
// "unchanged" = the lookup this needed failed while the profile is on the map
// with the same address: the caller should save nothing and say so.
export async function resolveLocation(o: {
  addressChanged: boolean;
  previousMode: LocationMode;
  mode: LocationMode;
  stored: Point | null;
  storedRegion: { name: string | null; code: string | null };
  lookup: () => Promise<Geo | null>;
}): Promise<"unchanged" | { point: Point | null; regionName: string | null; regionCode: string | null }> {
  const { addressChanged, previousMode, mode, stored } = o;
  const storedExact = stored && previousMode === "exact" ? stored : null;
  const keepStored = !addressChanged && stored != null && mode === previousMode;
  const needsLookup =
    addressChanged || (mode === "hidden" ? o.storedRegion.name == null : !keepStored && !storedExact);
  const geo = needsLookup ? await o.lookup() : null;

  if (needsLookup && !addressChanged && !geo && stored && mode !== "hidden") return "unchanged";

  const regionName = geo?.regionName ?? (addressChanged ? null : o.storedRegion.name);
  const regionCode = geo?.regionCode ?? (addressChanged ? null : o.storedRegion.code);
  const exact = geo ? { lat: geo.lat, lng: geo.lng } : addressChanged ? null : storedExact;
  const point =
    mode === "hidden"
      ? null
      : keepStored
        ? stored // already the right kind of point (exact, or already blurred)
        : !exact
          ? null
          : mode === "approx"
            ? blurCoords(exact.lat, exact.lng)
            : exact;
  return { point, regionName, regionCode };
}
