import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

// Logs the test account in without the login form, for when Supabase's
// captcha protection is on (a headless test can't solve Turnstile). The
// admin API mints a one-time magic-link token -- no email is sent -- and
// @supabase/ssr turns it into session cookies in exactly the format the
// app reads, so nothing here hand-builds Supabase's cookie encoding.
export async function adminSessionCookies(email: string, baseURL: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties) throw new Error(`generateLink failed: ${error?.message ?? "no token"}`);

  const jar = new Map<string, string>();
  const ssr = createServerClient(url, anonKey, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (cookies) =>
        cookies.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { error: verifyError } = await ssr.auth.verifyOtp({ token_hash: data.properties.hashed_token, type: "magiclink" });
  if (verifyError) throw new Error(`verifyOtp failed: ${verifyError.message}`);

  // The cookie write can land a tick after verifyOtp resolves.
  for (let i = 0; i < 20 && jar.size === 0; i++) await new Promise((r) => setTimeout(r, 100));
  if (jar.size === 0) throw new Error("No session cookies were written");

  const { hostname } = new URL(baseURL);
  return [...jar].map(([name, value]) => ({ name, value, domain: hostname, path: "/" }));
}
