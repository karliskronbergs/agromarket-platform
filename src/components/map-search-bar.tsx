"use client";

import { useState } from "react";
import { IconClose, IconSearch } from "@/components/icons";

export function MapSearchBar({
  value,
  placeholder,
  onSearch,
  onFocus,
  live = false,
  id,
  compact = false,
}: {
  value?: string;
  placeholder: string;
  onSearch: (query: string) => void;
  onFocus?: () => void;
  // live: report every keystroke (filtering a list already on the page)
  // instead of only on Enter (a new server search, as on the map).
  live?: boolean;
  id?: string;
  // compact: a slim outlined pill that sits quietly next to the category
  // chips (Pro profile shelves) instead of the map panel's big grey field.
  compact?: boolean;
}) {
  const [draft, setDraft] = useState(value ?? "");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSearch(draft.trim());
      }}
      className={
        compact
          ? "flex w-full items-center gap-2 rounded-full border border-line-strong bg-white py-0 pl-3.5 pr-1.5 transition focus-within:border-action sm:max-w-[420px]"
          : "flex w-full flex-1 items-center gap-2 rounded-[14px] bg-black/[0.06] py-0 pl-[14px] pr-1.5"
      }
    >
      <IconSearch className={`${compact ? "h-4 w-4" : "h-[18px] w-[18px]"} flex-shrink-0 text-muted`} />
      <input
        type="text"
        value={draft}
        id={id}
        aria-label={placeholder}
        onChange={(e) => {
          setDraft(e.target.value);
          if (live) onSearch(e.target.value);
        }}
        onFocus={onFocus}
        placeholder={placeholder}
        className={`min-w-0 flex-1 border-0 bg-transparent px-1 text-base leading-[20px] text-ink outline-none ${
          compact ? "py-[7px] sm:text-sm" : "py-3"
        }`}
      />
      {draft && (
        <button
          type="button"
          onClick={() => {
            setDraft("");
            onSearch("");
          }}
          className="flex-shrink-0 px-1.5 text-faint transition hover:text-ink"
          aria-label="Clear"
        >
          <IconClose className="h-4 w-4" />
        </button>
      )}
    </form>
  );
}
