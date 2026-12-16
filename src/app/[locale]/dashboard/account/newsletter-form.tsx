"use client";

import { useActionState, useState } from "react";
import { setNewsletterConsent, type NewsletterState } from "./newsletter-actions";

// Konts page row: tick or untick "news by email", save, see it saved.
export function NewsletterForm({
  locale,
  initial,
  labels,
}: {
  locale: string;
  initial: boolean;
  labels: { title: string; checkbox: string; save: string; saved: string };
}) {
  const [checked, setChecked] = useState(initial);
  const [state, action, pending] = useActionState<NewsletterState, FormData>(
    setNewsletterConsent.bind(null, locale),
    { saved: false, error: null },
  );
  // Saved state shown only while the box still matches what was saved.
  const [savedValue, setSavedValue] = useState(initial);
  const [prevState, setPrevState] = useState(state);
  if (state !== prevState) {
    setPrevState(state);
    if (state.saved) setSavedValue(checked);
  }
  const dirty = checked !== savedValue;

  return (
    <form action={action} className="flex flex-wrap items-center justify-between gap-4 border-b border-line-soft p-5 sm:p-6">
      <div className="min-w-[220px] flex-1">
        <div className="mb-1.5 text-[15px] font-semibold text-ink">{labels.title}</div>
        <label className="flex cursor-pointer items-start gap-2.5 text-sm text-muted">
          <input
            type="checkbox"
            name="newsletter"
            value="yes"
            checked={checked}
            onChange={(e) => setChecked(e.target.checked)}
            className="mt-0.5 h-[18px] w-[18px] flex-shrink-0 cursor-pointer rounded accent-[var(--color-action)]"
          />
          <span>{labels.checkbox}</span>
        </label>
        {state.error && <p className="m-0 mt-2 text-sm text-red-600">{state.error}</p>}
      </div>
      {dirty ? (
        <button
          type="submit"
          disabled={pending}
          className="rounded-md border border-action px-3.5 py-2 text-sm font-medium text-action-ink transition hover:bg-action-soft disabled:opacity-60"
        >
          {pending ? "…" : labels.save}
        </button>
      ) : (
        state.saved && <span className="text-sm text-action-ink">{labels.saved}</span>
      )}
    </form>
  );
}
