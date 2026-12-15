"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";

type HeroMode = "profiles" | "sell" | "buy";

// Home hero search, sitting on the hero photo (design: "Hero search options"
// canvas, B + C): the three modes as white text tabs on the photo, and under
// them one rounded white pill with the input and a round metal search button.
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
    <div className="flex max-w-[560px] flex-col gap-2.5">
      <div className="flex gap-5 pl-1 sm:gap-6">
        {tabs.map((tab) => {
          const active = tab.value === mode;
          return (
            <button
              key={tab.value}
              type="button"
              aria-pressed={active}
              onClick={() => setMode(tab.value)}
              className={`border-b-2 pb-1.5 text-[15px] [text-shadow:0_1px_2px_rgb(0_0_0/0.35)] transition-colors ${
                active
                  ? "border-white font-semibold text-white"
                  : "border-transparent font-normal text-white/80 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        className="flex h-[58px] items-center gap-1 rounded-full bg-white py-1.5 pl-5 pr-1.5 shadow-[0_24px_60px_-16px_rgb(0_0_0/0.55),0_6px_16px_rgb(0_0_0/0.18)] focus-within:ring-4 focus-within:ring-white/40 sm:h-[62px]"
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={labels.searchCta}
          placeholder={mode === "profiles" ? labels.placeholderProfiles : labels.placeholderListings}
          className="h-full min-w-0 flex-1 text-ellipsis bg-transparent text-base text-ink outline-none placeholder:text-[15px] placeholder:text-muted sm:placeholder:text-base"
        />
        <button
          type="submit"
          aria-label={labels.searchCta}
          title={labels.searchCta}
          className="btn-metal flex size-[46px] flex-shrink-0 items-center justify-center rounded-full sm:size-[50px]"
        >
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
            <circle cx="9" cy="9" r="5.5" stroke="white" strokeWidth="2" />
            <path d="m13.2 13.2 3.3 3.3" stroke="white" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </form>
    </div>
  );
}
