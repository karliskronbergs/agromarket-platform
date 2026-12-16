"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { Link } from "@/i18n/navigation";

// Leaflet loads only when the popup actually opens.
const HomeMapPreview = dynamic(() => import("@/components/home-map-preview").then((m) => m.HomeMapPreview), {
  ssr: false,
});

// The home page's sign-up banner as a popup for logged-out visitors who are
// about to leave (design: "Exit popup" canvas). Rendered only for logged-out
// visitors (SiteHeader).
// - Desktop: the mouse leaves through the top of the window (towards the
//   tabs / close button).
// - Phones: a quick scroll back up after scrolling some way down.
// Never in the first seconds on a page, never on the auth pages, and at
// most once a week per browser.

const STORAGE_KEY = "lauks24-exit-popup";
const COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;
const ARM_AFTER_MS = 6000;
// Phones: scrolled at least this far down first, then back up at least
// FLICK_PX within FLICK_MS of starting to go up.
const MIN_DEPTH_PX = 600;
const FLICK_PX = 150;
const FLICK_MS = 600;

function recentlyShown(): boolean {
  try {
    const at = Number(localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(at) && Date.now() - at < COOLDOWN_MS;
  } catch {
    return false;
  }
}
function markShown() {
  try {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
  } catch {
    // private mode etc.: it may show again, which is fine
  }
}

export function ExitIntentPopup({
  title,
  cta,
  yourFarm,
  closeLabel,
  points,
}: {
  title: string;
  cta: string;
  yourFarm: string;
  closeLabel: string;
  points: { lat: number; lng: number }[];
}) {
  const pathname = usePathname() ?? "";
  const onAuthPage = /\/auth(\/|$)/.test(pathname);
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<Element | null>(null);

  // Watch for the leave signal.
  useEffect(() => {
    if (onAuthPage || recentlyShown()) return;
    let armed = false;
    let fired = false;
    const armTimer = window.setTimeout(() => (armed = true), ARM_AFTER_MS);
    const fire = () => {
      if (!armed || fired || recentlyShown()) return;
      fired = true;
      markShown();
      lastFocus.current = document.activeElement;
      setOpen(true);
    };

    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (finePointer) {
      const onMouseOut = (e: MouseEvent) => {
        if (!e.relatedTarget && e.clientY <= 0) fire();
      };
      document.addEventListener("mouseout", onMouseOut);
      return () => {
        window.clearTimeout(armTimer);
        document.removeEventListener("mouseout", onMouseOut);
      };
    }

    // Each upward run is measured from where it started (its peak): far
    // enough up, fast enough, after having been some way down the page.
    let maxY = window.scrollY;
    let lastY = window.scrollY;
    let peak = { y: lastY, t: performance.now() };
    const onScroll = () => {
      const y = window.scrollY;
      const t = performance.now();
      maxY = Math.max(maxY, y);
      if (y >= lastY) peak = { y, t }; // going down (or still): the next run up starts here
      lastY = y;
      if (maxY >= MIN_DEPTH_PX && peak.y - y >= FLICK_PX && t - peak.t <= FLICK_MS && y > 80) fire();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(armTimer);
      window.removeEventListener("scroll", onScroll);
    };
  }, [onAuthPage]);

  // While open: Esc closes, the page behind doesn't scroll, focus starts on
  // the close button and returns where it was afterwards.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const previous = lastFocus.current;
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[4000] flex items-end justify-center sm:items-center sm:p-4">
      <div
        aria-hidden="true"
        onClick={() => setOpen(false)}
        className="exit-popup-backdrop absolute inset-0 bg-ink/55"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="exit-popup-title"
        className="exit-popup-panel relative w-full overflow-hidden rounded-t-[24px] bg-[#f6f7f8] shadow-[0_-12px_40px_rgba(0,0,0,0.3)] sm:grid sm:max-w-[780px] sm:grid-cols-2 sm:rounded-[24px] sm:border sm:border-line sm:shadow-[0_30px_80px_-20px_rgba(0,0,0,0.55),0_8px_24px_rgba(0,0,0,0.18)]"
      >
        <div className="flex justify-center pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-line-strong" />
        </div>
        <div className="flex flex-col gap-[18px] px-6 pb-6 pt-[18px] sm:justify-center sm:gap-[22px] sm:px-10 sm:py-11">
          <h2
            id="exit-popup-title"
            className="m-0 text-balance pr-9 text-[22px] font-semibold leading-[1.2] tracking-[-0.015em] text-ink sm:pr-0 sm:text-[28px] sm:leading-[1.15]"
          >
            {title}
          </h2>
          <div>
            <Link
              href="/auth/sign-up"
              onClick={() => setOpen(false)}
              className="btn-metal flex h-12 items-center justify-center rounded-md px-[22px] text-[15px] font-normal text-white/95 sm:inline-flex sm:h-[46px]"
            >
              {cta}
            </Link>
          </div>
        </div>
        <div className="relative isolate h-[220px] overflow-hidden bg-map-bg sm:h-auto sm:min-h-[300px]" aria-hidden="true">
          <HomeMapPreview points={points} wholeLatvia yourFarmLabel={yourFarm} />
        </div>
        <button
          ref={closeRef}
          type="button"
          aria-label={closeLabel}
          onClick={() => setOpen(false)}
          className="absolute right-4 top-5 z-[600] flex h-9 w-9 items-center justify-center rounded-full bg-white shadow-[0_2px_8px_rgba(29,35,41,0.2)] transition hover:bg-subtle sm:right-3.5 sm:top-3.5"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
            <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" className="text-ink" />
          </svg>
        </button>
      </div>
    </div>
  );
}
