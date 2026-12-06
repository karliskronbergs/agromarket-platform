import * as Sentry from "@sentry/nextjs";

export async function register() {
  // Separate files per runtime so the edge bundle (map tiles route) never
  // pulls in Node-only Sentry code.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }
  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

// Server-side errors in pages, layouts, route handlers and server actions.
export const onRequestError = Sentry.captureRequestError;
