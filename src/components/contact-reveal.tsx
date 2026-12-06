"use client";

import { useState, useTransition } from "react";
import { revealProfileContact } from "@/lib/contact-reveal";
import { IconEye, IconPhone } from "@/components/icons";

type Labels = {
  reveal: string;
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
          <a href={`tel:${result.phone.replace(/\s/g, "")}`} className="font-semibold">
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
        : labels.reveal;

  // "+371 28•• ••••" -> visible "+371 28", hidden "•• ••••".
  const maskStart = maskedPhone && !compact ? maskedPhone.indexOf("•") : -1;
  const visible = maskedPhone && maskStart > 0 ? maskedPhone.slice(0, maskStart).trimEnd() : null;
  const hidden = maskedPhone && maskStart >= 0 ? maskedPhone.slice(maskStart) : null;
  const ChipIcon = compact ? IconPhone : IconEye;

  return (
    <button
      type="button"
      onClick={reveal}
      disabled={isPending}
      aria-label={label}
      className={`group relative overflow-hidden ${buttonClassName}`}
    >
      <span className="inline-flex items-center whitespace-nowrap font-semibold tracking-[0.02em] text-[#1d2329]">
        {visible && <span aria-hidden="true">{visible}</span>}
        {/* The hidden digits and the frosted chip share one grid cell, so
            the chip sits exactly over the part that's hidden and the
            button grows to fit whichever is wider. */}
        <span className={`inline-grid place-items-center ${visible ? "ml-1" : ""}`}>
          {hidden && (
            <span aria-hidden="true" className="select-none text-[#1d2329]/50 blur-[2px] [grid-area:1/1]">
              {hidden}
            </span>
          )}
          <span className="flex items-center gap-1 rounded-full bg-white/60 px-2.5 py-1 text-[13px] font-semibold tracking-normal text-[#2f5538] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.8),0_1px_3px_rgba(20,26,32,0.14)] backdrop-blur-md backdrop-saturate-150 transition [grid-area:1/1] group-hover:bg-white/75">
            <ChipIcon className="h-3.5 w-3.5 flex-shrink-0" />
            {label}
          </span>
        </span>
      </span>
    </button>
  );
}
