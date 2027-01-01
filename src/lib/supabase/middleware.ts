import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { NextRequest, NextResponse } from "next/server";

// See src/lib/supabase/client.ts for why this is conditional.
const cookieDomain = process.env.NEXT_PUBLIC_COOKIE_DOMAIN;

// Refreshes the visitor's Supabase session. Run it BEFORE building the
// response (next-intl's routing in proxy.ts), then pass that response to
// applyCookies().
//
// It used to be handed next-intl's response and, whenever Supabase wrote a
// cookie (an expired token refreshed, a stale session cleared), replace it
// with NextResponse.next() -- throwing away next-intl's redirect. "/" then
// fell through to the root 404 page instead of 307-ing to /lv, for anyone
// with an old login cookie (and the 404 page's old reload-once hack hid it
// after a flash). Now the response is never replaced: refreshed cookies go
// onto the request (next-intl forwards its headers, so pages rendered on this
// request see the new session) and onto whatever response proxy.ts returns.
export async function refreshSession(request: NextRequest) {
  const cookies: { name: string; value: string; options: CookieOptions }[] = [];
  const headers: Record<string, string> = {};

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: cookieDomain ? { domain: cookieDomain } : undefined,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, cacheHeaders) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          cookies.push(...cookiesToSet);
          // No-cache headers Supabase sends with auth cookies, so a CDN never
          // serves one visitor's session cookie to another.
          Object.assign(headers, cacheHeaders);
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  function applyCookies<T extends NextResponse>(response: T): T {
    cookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
    Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
    return response;
  }

  return { user, applyCookies };
}
