"use client";

import { useState, useTransition } from "react";
import { revealProfileContact } from "@/lib/contact-reveal";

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
}: {
  profileId: string;
  labels: Labels;
  buttonClassName: string;
  revealedClassName: string;
  showEmail?: boolean;
  // Computed server-side (masked_profile_phone, no rate limit -- it's not
  // the real number) and passed in by the page, so it's visible before any
  // click, ss.lv style. Falls back to labels.reveal when there's no phone
  // to mask (e.g. the seller only listed an email).
  maskedPhone?: string | null;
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

  return (
    <button type="button" onClick={reveal} disabled={isPending} className={buttonClassName}>
      {isPending
        ? labels.revealing
        : status === "rate_limited"
          ? labels.rateLimited
          : status === "error"
            ? labels.error
            : (maskedPhone ?? labels.reveal)}
    </button>
  );
}
