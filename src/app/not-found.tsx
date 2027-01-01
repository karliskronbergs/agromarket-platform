"use client";

import Link from "next/link";

// Fallback for 404s outside the [locale] segment (e.g. a route that doesn't
// match any locale at all). No reload-once hack any more: see
// src/app/[locale]/not-found.tsx.
export default function NotFound() {
  return (
    <html lang="lv">
      <body className="flex min-h-screen items-center justify-center bg-white px-6 text-center font-sans">
        <div className="flex flex-col items-center gap-4">
          <p className="text-sm font-semibold uppercase tracking-wide text-faint">404</p>
          <h1 className="text-2xl font-semibold text-ink">Lapa nav atrasta / Page not found</h1>
          <Link
            href="/"
            className="mt-2 rounded-md bg-action px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#345a3d]"
          >
            Uz sākumu / Back to home
          </Link>
        </div>
      </body>
    </html>
  );
}
