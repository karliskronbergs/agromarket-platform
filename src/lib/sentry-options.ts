// Shared by the browser, Node and edge Sentry inits. Off unless a DSN is
// configured, so local dev and CI builds don't report anything.
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

export const sentryOptions = {
  dsn,
  enabled: !!dsn,
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV ?? "development",
  // A tenth of requests is plenty to see slow pages at this traffic level
  // and keeps well inside the free tier.
  tracesSampleRate: 0.1,
  // No IPs, cookies or request bodies -- contact details are deliberately
  // kept out of reach elsewhere (see 0047_contact_reveal.sql), so they
  // shouldn't end up in error reports either.
  sendDefaultPii: false,
};
