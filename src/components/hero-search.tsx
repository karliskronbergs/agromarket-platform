"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { SegmentedControl } from "@/components/ui/segmented-control";

type HeroMode = "profiles" | "sell" | "buy";

export function HeroSearch({
  labels,
}: {
  labels: {
    tabProfiles: string;
    tabSell: string;
    tabBuy: string;
    placeholderProfiles: string;
    placeholderListings: string;
    searchCta: string;
  };
}) {
  const router = useRouter();
  const [mode, setMode] = useState<HeroMode>("profiles");
  const [query, setQuery] = useState("");

  const tabs: { value: HeroMode; label: string }[] = [
    { value: "profiles", label: labels.tabProfiles },
    { value: "sell", label: labels.tabSell },
    { value: "buy", label: labels.tabBuy },
  ];

  function submit() {
    const q = query.trim();
    const search: Record<string, string> = { mode };
    if (q) search.q = q;
    router.push({ pathname: "/map", query: search });
  }

  return (
    <div className="flex max-w-[600px] flex-col gap-1.5 rounded-xl sm:rounded-[14px] border border-line-strong bg-white p-1.5 shadow-[0_6px_18px_rgba(29,35,41,0.06)] sm:gap-2 sm:p-2 sm:shadow-[0_8px_24px_rgba(29,35,41,0.06)]">
      <SegmentedControl items={tabs} value={mode} onChange={setMode} />
      {/* One row at every size: on phones the input shrinks and Meklēt sits
          beside it instead of a full-width button underneath. */}
      <div className="flex gap-1.5 sm:flex-wrap sm:gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") submit();
          }}
          placeholder={mode === "profiles" ? labels.placeholderProfiles : labels.placeholderListings}
          className="min-w-0 flex-1 text-ellipsis rounded-md border border-transparent bg-canvas px-3.5 py-3 text-base text-ink outline-none transition placeholder:text-[15px] focus:border-action focus:bg-white focus:shadow-[0_0_0_4px_rgba(59,81,102,0.12)] sm:min-w-60 sm:px-4 sm:py-3.5 sm:placeholder:text-base"
        />
        <button
          type="button"
          onClick={submit}
          className="btn-metal flex-shrink-0 rounded-md px-4 py-3 text-[15px] font-normal text-white/95 sm:px-6 sm:py-3.5 sm:text-base"
        >
          {labels.searchCta}
        </button>
      </div>
    </div>
  );
}
