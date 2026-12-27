import { NextResponse, type NextRequest } from "next/server";
import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";
import { updateSession } from "./lib/supabase/middleware";

const handleI18nRouting = createMiddleware(routing);

// Pages that need a login. A logged-out visitor is sent to the login page
// with the page they asked for as `next`, so they land back on it after
// logging in (e.g. a "Pieteikties Pro" link in an email). The pages' own
// redirects stay as a fallback.
const LOGIN_REQUIRED = /^\/(lv|en)\/(dashboard|admin)(\/|$)/;

export default async function proxy(request: NextRequest) {
  const { response, user } = await updateSession(request, handleI18nRouting(request));

  const { pathname, search } = request.nextUrl;
  const match = pathname.match(LOGIN_REQUIRED);
  if (!user && match) {
    const login = new URL(`/${match[1]}/auth/login`, request.url);
    login.searchParams.set("next", pathname + search);
    const redirect = NextResponse.redirect(login);
    // Keep any cookie changes the session refresh made (e.g. clearing an expired session).
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  return response;
}

export const config = {
  matcher: ["/((?!api|trpc|_next|_vercel|.*\\..*).*)"],
};
