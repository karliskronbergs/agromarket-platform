"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconChevronLeft } from "@/components/icons";

// A horizontally scrolling row of chips (MAP_PANEL_SPEC.md "2.4"): edges
// fade out on whichever side has more chips hidden, round arrow buttons
// (from 900px wide) step to the next partly-hidden chip, a vertical mouse
// wheel scrolls it sideways, and the active chip is kept in view. Used by
// the map/catalog category bar and the Pro profile shelves. Children mark
// each chip with data-chip="<key>"; activeKey is the selected one.
export function ChipScroller({
  activeKey,
  children,
  prevLabel = "Iepriekšējās kategorijas",
  nextLabel = "Vairāk kategoriju",
}: {
  activeKey: string;
  children: React.ReactNode;
  prevLabel?: string;
  nextLabel?: string;
}) {
  const rowRef = useRef<HTMLDivElement | null>(null);
  const [canScrollL, setCanScrollL] = useState(false);
  const [canScrollR, setCanScrollR] = useState(false);
  const firstRevealRef = useRef(true);

  const updateEdges = useCallback(() => {
    const el = rowRef.current;
    if (!el) return;
    setCanScrollL(el.scrollLeft > 4);
    setCanScrollR(el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  }, []);

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    updateEdges();
    el.addEventListener("scroll", updateEdges, { passive: true });
    const ro = new ResizeObserver(updateEdges);
    ro.observe(el);
    Array.from(el.children).forEach((child) => ro.observe(child));
    window.addEventListener("resize", updateEdges);
    return () => {
      el.removeEventListener("scroll", updateEdges);
      ro.disconnect();
      window.removeEventListener("resize", updateEdges);
    };
  }, [updateEdges, children]);

  // Keep the active chip in view -- instantly on first mount (e.g. selected
  // from the URL), smoothly after that.
  useLayoutEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const chip = el.querySelector<HTMLElement>(`[data-chip="${activeKey}"]`);
    if (!chip) return;
    chip.scrollIntoView({ behavior: firstRevealRef.current ? "auto" : "smooth", inline: "nearest", block: "nearest" });
    firstRevealRef.current = false;
  }, [activeKey]);

  // An arrow lands the first partly-hidden chip 40px from that edge.
  function step(dir: 1 | -1) {
    const el = rowRef.current;
    if (!el) return;
    const chips = Array.from(el.querySelectorAll<HTMLElement>("[data-chip]"));
    const vw = el.clientWidth;
    const sl = el.scrollLeft;
    let target: number;
    if (dir > 0) {
      const next = chips.find((c) => c.offsetLeft + c.offsetWidth > sl + vw - 40);
      target = next ? next.offsetLeft - 40 : el.scrollWidth;
    } else {
      const prev = [...chips].reverse().find((c) => c.offsetLeft < sl + 40);
      target = prev ? prev.offsetLeft + prev.offsetWidth + 40 - vw : 0;
    }
    el.scrollTo({ left: target, behavior: "smooth" });
  }

  const mask = `linear-gradient(to right,${canScrollL ? "transparent 0,transparent 8px,#000 56px" : "#000 0"},${
    canScrollR ? "#000 calc(100% - 56px),transparent calc(100% - 8px),transparent 100%" : "#000 100%"
  })`;
  const arrow =
    "absolute top-1/2 hidden h-[30px] w-[30px] -translate-y-1/2 items-center justify-center rounded-full bg-white/[0.92] text-ink shadow-[0_1px_2px_rgba(20,26,32,0.1),0_4px_12px_rgba(20,26,32,0.12)] backdrop-blur-[12px] transition active:scale-90 min-[900px]:flex";

  return (
    <div className="relative mx-[-16px]">
      <div
        ref={rowRef}
        onWheel={(e) => {
          // A portaled dropdown's events still bubble here through the React
          // tree (see category-filter-bar.tsx) -- let its own panel scroll.
          if ((e.target as HTMLElement).closest("[data-popover-panel]")) return;
          const el = rowRef.current;
          if (!el || el.scrollWidth <= el.clientWidth) return;
          if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
          e.preventDefault();
          el.scrollLeft += e.deltaY;
        }}
        style={{ WebkitMaskImage: mask, maskImage: mask }}
        className="flex gap-1.5 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>
      {canScrollL && (
        <button type="button" onClick={() => step(-1)} aria-label={prevLabel} className={`${arrow} left-2`}>
          <IconChevronLeft className="h-3 w-3" />
        </button>
      )}
      {canScrollR && (
        <button type="button" onClick={() => step(1)} aria-label={nextLabel} className={`${arrow} right-2`}>
          <IconChevronLeft className="h-3 w-3 rotate-180" />
        </button>
      )}
    </div>
  );
}
