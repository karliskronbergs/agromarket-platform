"use client";

import { useTranslations } from "next-intl";
import { reactivateListing } from "./actions";

export function ReactivateButton({ locale, listingId }: { locale: string; listingId: string }) {
  const t = useTranslations("Listing");
  const boundReactivate = reactivateListing.bind(null, locale, listingId);

  return (
    <form action={boundReactivate}>
      <button
        type="submit"
        className="rounded-[9px] border border-line-strong bg-white px-3.5 py-2 text-sm font-medium text-ink transition hover:border-action"
      >
        {t("reactivate")}
      </button>
    </form>
  );
}
