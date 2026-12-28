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
