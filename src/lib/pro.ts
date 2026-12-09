import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllByIds } from "@/lib/supabase/fetch-all";

// Which of these profiles are Pro (profiles.is_pro, admin-set). Its own
// query on purpose: if the column is ever missing, the caller's main query
// keeps working and nobody is marked Pro (see AGENTS.md). Looked up in
// chunks, so any number of ids works.
export async function getProProfileIds(supabase: SupabaseClient, ids: (string | null | undefined)[]): Promise<Set<string>> {
  const data = await fetchAllByIds(ids, (chunk, from, to) =>
    supabase.from("profiles").select("id, is_pro").in("id", chunk).eq("is_pro", true).order("id").range(from, to),
  );
  return new Set(data.filter((p) => p.is_pro).map((p) => p.id));
}
