"use client";

import { useMemo, useRef, useState } from "react";
import { ChipScroller } from "@/components/chip-scroller";
import { MapSearchBar } from "@/components/map-search-bar";
import { chipClass } from "@/components/category-filter-bar";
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
// Shelves this small show every card and no "Visi N →" link.
const SMALL_SHELF = 4;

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
export function ProListingShelves({
  sections,
  labels,
  initialActive = null,
}: {
  sections: ShelfSection[];
  labels: ProShelvesLabels;
  initialActive?: string | null;
}) {
  const [active, setActive] = useState<string | null>(initialActive);
  const [query, setQuery] = useState("");
  // Remounts the search box (it keeps its own text) when a chip clears the search.
  const [searchKey, setSearchKey] = useState(0);
  const topRef = useRef<HTMLDivElement>(null);
  const total = sections.reduce((n, s) => n + s.listings.length, 0);

  const results = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return null;
    return sections.flatMap((s) => s.listings).filter((l) => fold(l.title).includes(q));
  }, [query, sections]);

  function choose(id: string | null) {
    setActive(id);
    if (query) {
      setQuery("");
      setSearchKey((k) => k + 1);
    }
    const top = topRef.current;
    if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  const grid = "grid gap-3.5 [grid-template-columns:repeat(auto-fill,minmax(200px,1fr))]";
  const activeSection = sections.find((s) => s.id === active);

  return (
    <div ref={topRef} className="flex scroll-mt-[calc(120px_+_var(--cat-bar))] flex-col gap-5">
      {/* Same search box and chip row as the map panel (MAP_PANEL_SPEC.md),
          stuck under the back bar while the shelves scroll. */}
      <div className="sticky top-[105px] z-[800] -mx-4 flex flex-col gap-2.5 bg-white/95 px-4 py-2.5 backdrop-blur sm:top-[calc(115px_+_var(--cat-bar))]">
        <MapSearchBar key={searchKey} id="pro-shelves-search" value={query} placeholder={labels.search} onSearch={setQuery} live compact />
        <ChipScroller activeKey={results ? "" : (active ?? "all")}>
          <button data-chip="all" type="button" onClick={() => choose(null)} className={chipClass(!active && !results, false)}>
            {labels.all} ({total})
          </button>
          {sections.map((s) => (
            <button
              key={s.id}
              data-chip={s.id}
              type="button"
              onClick={() => choose(s.id)}
              className={chipClass(active === s.id && !results, false)}
            >
              {s.title} ({s.listings.length})
            </button>
          ))}
        </ChipScroller>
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
              {s.listings.length > SMALL_SHELF && (
                <button
                  type="button"
                  onClick={() => choose(s.id)}
                  className="flex-shrink-0 text-sm font-semibold text-action hover:underline"
                >
                  {labels.seeAll.replace("{count}", String(s.listings.length))}
                </button>
              )}
            </div>
            {/* Phone: a swipeable row. Desktop: a grid showing one row --
                2 / 3 / 4 cards as the column widens; the rest are hidden
                behind "Visi N". A small shelf (no "Visi") shows every
                card and wraps to a second row where needed. */}
            <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:overflow-visible sm:px-0 sm:pb-0 md:grid-cols-3 xl:grid-cols-4 [&::-webkit-scrollbar]:hidden">
              {s.listings.map((l, i) => (
                <ProfileListingCard
                  key={l.id}
                  l={l}
                  labels={labels}
                  className={`w-[72vw] max-w-[260px] flex-shrink-0 snap-start sm:w-auto sm:max-w-none ${
                    i >= MOBILE_CAROUSEL_MAX
                      ? "hidden"
                      : s.listings.length <= SMALL_SHELF
                        ? ""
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
