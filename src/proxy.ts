import { NextResponse, type NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";
import { refreshSession } from "./lib/supabase/middleware";

const handleI18nRouting = createMiddleware(routing);

// Pages that need a login. A logged-out visitor is sent to the login page
// with the page they asked for as `next`, so they land back on it after
// logging in (e.g. a "Pieteikties Pro" link in an email). The pages' own
// redirects stay as a fallback.
const LOGIN_REQUIRED = /^\/(lv|en)\/(dashboard|admin)(\/|$)/;

export default async function proxy(request: NextRequest) {
  // Session first, then routing: next-intl's response (e.g. the 307 from "/"
  // to "/lv") is then kept as is, with any refreshed auth cookies added --
  // see refreshSession for the 404 this order fixes.
  const { user, applyCookies } = await refreshSession(request);
  const response = applyCookies(handleI18nRouting(request));

  const { pathname, search } = request.nextUrl;
  const match = pathname.match(LOGIN_REQUIRED);
  if (!user && match) {
    const login = new URL(`/${match[1]}/auth/login`, request.url);
    login.searchParams.set("next", pathname + search);
    // Keep any cookie changes the session refresh made (e.g. clearing an expired session).
    return applyCookies(NextResponse.redirect(login));
  }
  return response;
}

export const config = {
  matcher: ["/((?!api|trpc|_next|_vercel|.*\\..*).*)"],
};
