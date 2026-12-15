import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { withSentryConfig } from "@sentry/nextjs/config";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: "15mb",
    },
  },
  images: {
    // 85 is for the home hero photo (fine grass texture turns blocky at 75).
    qualities: [75, 85],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "jvywesvogdsenqdwteww.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
};

// Source-map upload (readable stack traces in Sentry) only runs when
// SENTRY_AUTH_TOKEN is set, i.e. on Vercel -- local and CI builds skip it
// instead of failing.
export default withSentryConfig(withNextIntl(nextConfig), {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  sourcemaps: { disable: !process.env.SENTRY_AUTH_TOKEN },
  widenClientFileUpload: true,
  silent: !process.env.CI,
  telemetry: false,
});
