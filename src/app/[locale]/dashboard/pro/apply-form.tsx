"use client";

import { useActionState } from "react";
import { applyForPro, type ProApplyState } from "./actions";

export function ProApplyForm({
  locale,
  labels,
}: {
  locale: string;
  labels: { title: string; shopUrl: string; note: string; cta: string; applying: string };
}) {
  const [state, action, pending] = useActionState<ProApplyState, FormData>(applyForPro.bind(null, locale), {
    error: null,
  });

  return (
    <form action={action} className="flex flex-col gap-4 rounded-2xl border border-line bg-white p-5 sm:p-6">
      <h2 className="m-0 text-lg font-semibold text-ink">{labels.title}</h2>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">{labels.shopUrl}</span>
        <input
          type="url"
          name="shopUrl"
          inputMode="url"
          placeholder="https://"
          className="rounded-md border border-line-strong bg-white px-3.5 py-3 text-base text-ink outline-none transition focus:border-action focus:shadow-[0_0_0_4px_rgba(59,81,102,0.12)]"
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-ink">{labels.note}</span>
        <textarea
          name="note"
          rows={3}
          maxLength={1000}
          className="rounded-md border border-line-strong bg-white px-3.5 py-3 text-base text-ink outline-none transition focus:border-action focus:shadow-[0_0_0_4px_rgba(59,81,102,0.12)]"
        />
      </label>
      {state.error && (
        <p role="alert" className="m-0 rounded-md bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="btn-metal w-fit rounded-md px-5 py-3 text-[15px] font-normal text-white/95 disabled:opacity-70"
      >
        {pending ? labels.applying : labels.cta}
      </button>
    </form>
  );
}
