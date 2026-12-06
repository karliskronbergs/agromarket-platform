"use client";

import { useState, useTransition } from "react";
import { revealProfileContact } from "@/lib/contact-reveal";
import { IconPhone } from "@/components/icons";

type Labels = {
  reveal: string;
  // Shown next to the masked number (short, since the number already says
  // what's being revealed); `reveal` is used when there's no number to show.
  revealShort?: string;
  revealing: string;
  rateLimited: string;
  error: string;
};

// Phone/email never reach this component as props -- it only gets a
// profileId and fetches the real values on click, via a server action that
// rate-limits per IP server-side. That's what actually keeps them out of
// the page source for a scraper; the button is just the UI for it.
export function ContactReveal({
  profileId,
  labels,
  buttonClassName,
  revealedClassName,
  showEmail = true,
  maskedPhone,
  compact = false,
}: {
  profileId: string;
  labels: Labels;
  buttonClassName: string;
  revealedClassName: string;
  showEmail?: boolean;
  // Computed server-side (masked_profile_phone, e.g. "+371 28•• ••••") and
  // passed in by the page, so there's a visible hint of the number under
  // the frosted overlay before any click, ss.lv style.
  maskedPhone?: string | null;
  // Mobile action bar: no room for the number itself, just the chip.
  compact?: boolean;
}) {
  const [result, setResult] = useState<{ phone: string | null; email: string | null } | null>(null);
  const [status, setStatus] = useState<"idle" | "rate_limited" | "error">("idle");
  const [isPending, startTransition] = useTransition();

  function reveal() {
    startTransition(async () => {
      const res = await revealProfileContact(profileId);
      if (res.status === "ok") setResult({ phone: res.phone, email: res.email });
      else setStatus(res.status);
    });
  }

  if (result) {
    if (!result.phone && !result.email) return null;
    return (
      <div className={revealedClassName}>
        {result.phone && (
          <a href={`tel:${result.phone.replace(/\s/g, "")}`} className="whitespace-nowrap font-semibold">
            {result.phone}
          </a>
        )}
        {showEmail && result.email && <a href={`mailto:${result.email}`}>{result.email}</a>}
      </div>
    );
  }

  const label = isPending
    ? labels.revealing
    : status === "rate_limited"
      ? labels.rateLimited
      : status === "error"
        ? labels.error
        : maskedPhone && !compact
          ? (labels.revealShort ?? labels.reveal)
          : labels.reveal;

  return (
    <button type="button" onClick={reveal} disabled={isPending} aria-label={label} className={`group ${buttonClassName}`}>
      {maskedPhone && !compact ? (
        // "+371 28•• ••••  Rādīt" -- the masked number itself, then a light
        // hint that it's clickable.
        <span className="inline-flex items-baseline gap-2.5 whitespace-nowrap">
          <span aria-hidden="true" className="font-semibold tracking-[0.02em] text-[#1d2329]">
            {maskedPhone}
          </span>
          <span className="text-[14px] font-normal text-[#8a929a] transition group-hover:text-[#3f6e4a]">{label}</span>
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold text-[#2f5538]">
          <IconPhone className="h-4 w-4 flex-shrink-0" />
          {label}
        </span>
      )}
    </button>
  );
}
