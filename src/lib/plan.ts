import type { SupabaseClient } from "@supabase/supabase-js";

// Free vs Pro. The database enforces the same cap (migration 0055,
// enforce_free_listing_cap): keep the two numbers in sync.
export const FREE_LISTING_CAP = 4;
// Pro is free for its first months; pro_until records when that ends (it
// does not switch Pro off by itself).
export const PRO_FREE_MONTHS = 6;

// Listings that count against the cap: pending approval, or active and not
// expired (an expired or hidden listing doesn't count).
export async function liveListingCount(supabase: SupabaseClient, profileId: string): Promise<number> {
  const nowIso = new Date().toISOString();
  const [{ count: pending }, { count: active }] = await Promise.all([
    supabase
      .from("listings")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", profileId)
      .eq("status", "pending"),
    supabase
      .from("listings")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", profileId)
      .eq("status", "active")
      .gt("expires_at", nowIso),
  ]);
  return (pending ?? 0) + (active ?? 0);
}

// Whether this profile may make one more listing live.
export async function canAddLiveListing(
  supabase: SupabaseClient,
  profile: { id: string; is_pro?: boolean | null },
): Promise<boolean> {
  if (profile.is_pro) return true;
  return (await liveListingCount(supabase, profile.id)) < FREE_LISTING_CAP;
}

export type ProStatus = {
  isPro: boolean;
  requestedAt: string | null;
  since: string | null;
  until: string | null;
};

// A profile's Pro state. The request/date columns come from migration 0055
// and are read in their own query, so a database without them still works
// (they just read as empty).
export async function getProStatus(supabase: SupabaseClient, profileId: string): Promise<ProStatus> {
  const [{ data: base }, { data: extra }] = await Promise.all([
    supabase.from("profiles").select("is_pro").eq("id", profileId).maybeSingle(),
    supabase.from("profiles").select("pro_requested_at, pro_since, pro_until").eq("id", profileId).maybeSingle(),
  ]);
  return {
    isPro: !!base?.is_pro,
    requestedAt: extra?.pro_requested_at ?? null,
    since: extra?.pro_since ?? null,
    until: extra?.pro_until ?? null,
  };
}

// dd.mm.yyyy (lv) / 15 June 2027 (en).
export function formatPlanDate(iso: string, locale: string): string {
  const d = new Date(iso);
  if (locale === "lv") {
    return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
  }
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

// The database's refusal when the cap is hit.
export function isListingLimitError(error: { message?: string } | null | undefined): boolean {
  return !!error?.message?.includes("listing_limit_reached");
}
