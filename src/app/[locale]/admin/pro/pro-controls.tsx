"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { setProUntil, type ProUntilState } from "./actions";

// A submit button that shows it's working (admin actions can take a moment:
// they also send email).
export function PendingButton({ className, children }: { className: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${className} disabled:opacity-60`}>
      {pending ? "…" : children}
    </button>
  );
}

// "Free until" date for one Pro profile: pick a date, save, see it saved.
export function ProUntilForm({
  locale,
  profileId,
  defaultDate,
  labels,
  buttonClassName,
}: {
  locale: string;
  profileId: string;
  defaultDate: string; // YYYY-MM-DD
  labels: { until: string; save: string; saved: string };
  buttonClassName: string;
}) {
  const [state, action, pending] = useActionState<ProUntilState, FormData>(
    setProUntil.bind(null, locale, profileId),
    { saved: false, error: null },
  );
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <label className="flex items-center gap-1.5 text-sm text-[#55503f]">
        {labels.until}
        <input
          type="date"
          name="until"
          required
          defaultValue={defaultDate}
          className="rounded-md border border-[#d9d3c7] bg-white px-2 py-1 text-sm text-[#2b2a24]"
        />
      </label>
      <button type="submit" disabled={pending} className={`${buttonClassName} disabled:opacity-60`}>
        {pending ? "…" : labels.save}
      </button>
      {state.saved && !pending && <span className="text-sm text-[#3f6b3f]">{labels.saved}</span>}
      {state.error && <span className="text-sm text-[#b3261e]">{state.error}</span>}
    </form>
  );
}
