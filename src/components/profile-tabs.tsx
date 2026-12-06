"use client";

import { useId, useState } from "react";

type TabKey = "listings" | "about";

// Both panels are always in the HTML; the inactive one only gets the
// `hidden` attribute. Rendering just the active panel meant the business
// description ("Par saimniecību") never reached the server HTML at all, so
// search engines couldn't see it. Each panel opens with a visually hidden
// <h2> so the page has a real heading outline under its <h1>; the tab
// buttons themselves stay plain role="tab" buttons (a heading can't also
// be a tab).
export function ProfileTabs({
  listingsLabel,
  aboutLabel,
  listingsContent,
  aboutContent,
}: {
  listingsLabel: string;
  aboutLabel: string;
  listingsContent: React.ReactNode;
  aboutContent: React.ReactNode;
}) {
  const [tab, setTab] = useState<TabKey>("listings");
  const id = useId();
  const tabs: { key: TabKey; label: string; content: React.ReactNode }[] = [
    { key: "listings", label: listingsLabel, content: listingsContent },
    { key: "about", label: aboutLabel, content: aboutContent },
  ];

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const next: TabKey = tab === "listings" ? "about" : "listings";
    setTab(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-4">
      <div role="tablist" onKeyDown={onKeyDown} className="grid grid-cols-2 border-b border-[#e3e6e8] sm:flex sm:gap-1">
        {tabs.map((t) => (
          <button
            key={t.key}
            id={`${id}-tab-${t.key}`}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            aria-controls={`${id}-panel-${t.key}`}
            tabIndex={tab === t.key ? 0 : -1}
            onClick={() => setTab(t.key)}
            className="-mb-px border-b-2 py-3 text-center text-[15px] font-medium sm:px-4 sm:py-3 sm:text-left"
            style={{
              borderColor: tab === t.key ? "#3f6e4a" : "transparent",
              color: tab === t.key ? "#1d2329" : "#5d6670",
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tabs.map((t) => (
        <section
          key={t.key}
          id={`${id}-panel-${t.key}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${t.key}`}
          hidden={tab !== t.key}
        >
          <h2 className="sr-only">{t.label}</h2>
          {t.content}
        </section>
      ))}
    </div>
  );
}
