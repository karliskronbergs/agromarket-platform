"use client";

import { useMemo, useRef, useState } from "react";
import {
  ProfileListingCard,
  type ProfileListingCardData,
  type ProfileListingCardLabels,
} from "@/components/profile-listing-card";

export type ShelfSection = { id: string; title: string; listings: ProfileListingCardData[] };

export type ProShelvesLabels = ProfileListingCardLabels & {
  all: string;
  seeAll: string; // "Visi {count} →" -- {count} replaced here
  search: string;
  backToAll: string;
  noResults: string;
};

const MOBILE_CAROUSEL_MAX = 12;

const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "");

// Pro profile listings: a sticky bar of category chips + search, then one
// shelf per category. Desktop shows each shelf's first row with "Visi N →"
// (opens the whole category as a grid); phones swipe through the shelf.
// Every listing is in the server HTML (rows only hide extra cards with
// CSS), so search engines still see them all.
export function ProListingShelves({ sections, labels }: { sections: ShelfSection[]; labels: ProShelvesLabels }) {
  const [active, setActive] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const topRef = useRef<HTMLDivElement>(null);
  const total = sections.reduce((n, s) => n + s.listings.length, 0);

  const results = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return null;
    return sections.flatMap((s) => s.listings).filter((l) => fold(l.title).includes(q));
  }, [query, sections]);

  function choose(id: string | null) {
    setActive(id);
    setQuery("");
    const top = topRef.current;
    if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const chip = (on: boolean) =>
    `flex-shrink-0 whitespace-nowrap rounded-full px-3 py-[7px] text-[13px] font-medium transition ${
      on ? "bg-action text-white" : "bg-black/[0.06] text-ink hover:bg-black/[0.1]"
    }`;
  const grid = "grid gap-3.5 [grid-template-columns:repeat(auto-fill,minmax(200px,1fr))]";
  const activeSection = sections.find((s) => s.id === active);

  return (
    <div ref={topRef} className="flex scroll-mt-[120px] flex-col gap-5">
      <div className="sticky top-[105px] z-[800] -mx-4 flex flex-col gap-2.5 bg-canvas/95 px-4 py-2.5 sm:-mx-1 sm:px-1 backdrop-blur sm:top-[115px] sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button type="button" onClick={() => choose(null)} className={chip(!active && !results)}>
            {labels.all} ({total})
          </button>
          {sections.map((s) => (
            <button key={s.id} type="button" onClick={() => choose(s.id)} className={chip(active === s.id && !results)}>
              {s.title} ({s.listings.length})
            </button>
          ))}
        </div>
        <input
          id="pro-shelves-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={labels.search}
          aria-label={labels.search}
          className="w-full rounded-full border border-line-strong bg-white px-4 py-2 text-sm text-ink placeholder:text-faint focus:border-action focus:outline-none sm:w-[240px]"
        />
      </div>

      {results ? (
        results.length > 0 ? (
          <div className={grid}>
            {results.map((l) => (
              <ProfileListingCard key={l.id} l={l} labels={labels} />
            ))}
          </div>
        ) : (
          <p className="m-0 text-sm text-muted">{labels.noResults}</p>
        )
      ) : activeSection ? (
        <section className="flex flex-col gap-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="m-0 text-xl font-semibold text-ink">{activeSection.title}</h3>
            <button type="button" onClick={() => choose(null)} className="text-sm font-semibold text-action hover:underline">
              {labels.backToAll}
            </button>
          </div>
          <div className={grid}>
            {activeSection.listings.map((l) => (
              <ProfileListingCard key={l.id} l={l} labels={labels} />
            ))}
          </div>
        </section>
      ) : (
        sections.map((s) => (
          <section key={s.id} className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="m-0 text-lg font-semibold text-ink sm:text-xl">
                {s.title} <span className="text-sm font-normal text-muted">({s.listings.length})</span>
              </h3>
              <button
                type="button"
                onClick={() => choose(s.id)}
                className="flex-shrink-0 text-sm font-semibold text-action hover:underline"
              >
                {labels.seeAll.replace("{count}", String(s.listings.length))}
              </button>
            </div>
            {/* Phone: a swipeable row. Desktop: a grid showing one row --
                2 / 3 / 4 cards as the column widens; the rest are hidden. */}
            <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 md:grid-cols-3 xl:grid-cols-4 [&::-webkit-scrollbar]:hidden">
              {s.listings.map((l, i) => (
                <ProfileListingCard
                  key={l.id}
                  l={l}
                  labels={labels}
                  className={`w-[72vw] max-w-[260px] flex-shrink-0 snap-start sm:w-auto sm:max-w-none ${
                    i >= MOBILE_CAROUSEL_MAX
                      ? "hidden"
                      : i === 2
                        ? "sm:hidden md:flex"
                        : i === 3
                          ? "sm:hidden xl:flex"
                          : i > 3
                            ? "sm:hidden"
                            : ""
                  }`}
                />
              ))}
              {s.listings.length > MOBILE_CAROUSEL_MAX && (
                <button
                  type="button"
                  onClick={() => choose(s.id)}
                  className="flex w-[40vw] max-w-[160px] flex-shrink-0 snap-start items-center justify-center rounded-2xl border border-line bg-white text-sm font-semibold text-action sm:hidden"
                >
                  {labels.seeAll.replace("{count}", String(s.listings.length))}
                </button>
              )}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
