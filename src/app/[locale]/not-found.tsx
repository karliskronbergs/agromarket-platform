"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

// A real 404 only. This used to reload itself once: it was hiding a proxy.ts
// bug where a session-cookie refresh threw away next-intl's redirect, so "/"
// (or "/map") 404'd for visitors with an old login cookie. Fixed at the
// source in src/lib/supabase/middleware.ts.
export default function NotFound() {
  const t = useTranslations("NotFound");

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 px-6 py-20 text-center">
      <p className="text-sm font-semibold uppercase tracking-wide text-faint">404</p>
      <h1 className="text-2xl font-semibold text-ink">{t("title")}</h1>
      <p className="text-[15px] text-muted">{t("body")}</p>
      <Link
        href="/"
        className="mt-2 rounded-md bg-action px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#345a3d]"
      >
        {t("cta")}
      </Link>
    </div>
  );
}
