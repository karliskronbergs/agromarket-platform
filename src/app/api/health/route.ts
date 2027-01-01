// Uptime check for Sentry's monitor (Insights -> Uptime). It used to load the
// home page once a minute -- ~190 ms of CPU each, over half of the Hobby
// plan's monthly CPU -- for requests that aren't visitors. This answers in
// about a millisecond: no database, no rendering, and proxy.ts skips /api so
// no session check either. It proves the deployment is up and serving
// functions; a Supabase outage won't show here (Sentry's error alerts catch
// that).
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { ok: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
