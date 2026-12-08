import type { SupabaseClient } from "@supabase/supabase-js";

// Which of these profiles are Pro (profiles.is_pro, admin-set). Its own
// query on purpose: if the column is ever missing, the caller's main query
// keeps working and nobody is marked Pro (see AGENTS.md).
export async function getProProfileIds(supabase: SupabaseClient, ids: (string | null | undefined)[]): Promise<Set<string>> {
  const unique = [...new Set(ids.filter((id): id is string => !!id))];
  if (unique.length === 0) return new Set();
  const { data } = await supabase.from("profiles").select("id, is_pro").in("id", unique);
  return new Set((data ?? []).filter((p) => p.is_pro).map((p) => p.id));
}
