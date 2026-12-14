import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// Anonymous, cookie-free Supabase client for PUBLIC reads only (what a
// logged-out visitor may see anyway; RLS applies as for any anon request).
// Unlike src/lib/supabase/server.ts it doesn't touch cookies(), so code using
// it can be cached (unstable_cache, cached image routes). Never use it for
// anything that depends on who is logged in.
export function createPublicClient() {
  return createSupabaseClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
