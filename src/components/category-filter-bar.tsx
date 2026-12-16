"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import {
  buildCategoryTree,
  flattenCategoryTree,
  sumTopmostCheckedCounts,
  type CategoryNode,
  type LocalizedCategoryRow,
} from "@/lib/categories";
import { CATEGORY_ICONS, IconChevronDown, IconCheckmark } from "@/components/icons";
import { ChipScroller } from "@/components/chip-scroller";
import { usePrefersReducedMotion, fadeTransition } from "@/lib/motion";
import type { MapMode } from "@/components/map-view";

// Category chips (map panel, catalog, Pro shelves): light outlined pills.
// The selected one gets a pale blue tint and blue text, not a solid fill
// (one quiet accent; icons use currentColor so they follow suit).
export const chipClass = (active: boolean, hasIcon: boolean) =>
  `flex flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border text-[13px] transition active:scale-95 ${
    hasIcon ? "py-[6px] pl-[10px] pr-3" : "px-3 py-[6px]"
  } ${
    active
      ? "border-action-soft-strong bg-action-soft font-semibold text-action-ink"
      : "border-line-strong bg-white font-medium text-ink-soft hover:border-muted/50"
  }`;

// MAP_PANEL_SPEC.md "2.5": a round checkbox for "Visas apakškategorijas",
// a rounded-square one for every real subcategory row underneath it.
function Checkbox({ checked, square }: { checked: boolean; square?: boolean }) {
  return (
    <span
      className={`flex h-5 w-5 flex-shrink-0 items-center justify-center transition-all ${
        square ? "rounded-[6px]" : "rounded-full"
      } ${checked ? "bg-action" : "bg-transparent shadow-[inset_0_0_0_1.5px_#c3c9ce]"}`}
    >
      <IconCheckmark className={`h-3.5 w-3.5 text-white ${checked ? "opacity-100" : "opacity-0"}`} />
    </span>
  );
}

function RootChip({
  root,
  mode,
  selectedCategory,
  selectedSubcategories,
  counts,
  locale,
  onSelect,
}: {
  root: CategoryNode<LocalizedCategoryRow>;
  mode: MapMode;
  selectedCategory?: string;
  selectedSubcategories: string[];
  counts: Record<string, number>;
  locale: string;
  onSelect: (category: string | null, subcategoryIds: string[]) => void;
}) {
  const t = useTranslations("Map");
  const reducedMotion = usePrefersReducedMotion();
  const label = (c: LocalizedCategoryRow) => c.name;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Set<string>>(new Set());
  const [position, setPosition] = useState<{ top: number; left: number; width: number; maxHeight: number; originX: number } | null>(
    null,
  );
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const isActive = selectedCategory === root.id;
  const CategoryIcon = CATEGORY_ICONS[root.slug ?? ""];
  // createPortal needs to run unconditionally (not just while `open`) so
  // AnimatePresence can mount the exit animation -- but `document` doesn't
  // exist during SSR, so gate the portal on having mounted client-side.
  // false on the server and during hydration, true on the client after.
  const mounted = useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );

  function close() {
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (buttonRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      close();
    }
    function onScroll(e: Event) {
      if (panelRef.current?.contains(e.target as Node)) return;
      close();
    }
    document.addEventListener("mousedown", onClickOutside);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onScroll);
    };
  }, [open]);

  if (root.children.length === 0) {
    return (
      <button data-chip={root.id} type="button" onClick={() => onSelect(root.id, [])} className={chipClass(isActive, !!CategoryIcon)}>
        {CategoryIcon && <CategoryIcon className="h-4 w-4 flex-shrink-0" />}
        {label(root)}
      </button>
    );
  }

  function toggle() {
    if (open) {
      close();
      return;
    }
    setDraft(new Set(isActive ? selectedSubcategories : []));
    const rect = buttonRef.current?.getBoundingClientRect();
    // MAP_PANEL_SPEC.md "2.5": the popover is roughly the panel's own width
    // minus 24px, not a fixed size -- the panel is this chip's nearest
    // [data-panel-root] ancestor (the desktop floating card or the mobile
    // sheet), so measure that instead of hardcoding a width.
    const panelRoot = buttonRef.current?.closest<HTMLElement>("[data-panel-root]");
    const panelWidth = panelRoot ? panelRoot.clientWidth - 24 : 300;
    if (rect) {
      const top = rect.bottom + 8;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - panelWidth - 8));
      setPosition({
        top,
        left,
        width: panelWidth,
        maxHeight: Math.max(200, window.innerHeight - top - 16),
        originX: rect.left + rect.width / 2 - left,
      });
    }
    setOpen(true);
    // Selecting the top category (if not already selected) as soon as the
    // dropdown opens -- not only once "Rādīt N rezultātus" is pressed --
    // is what makes the server compute and send down this category's
    // per-child counts in time for the dropdown to show them.
    if (!isActive) onSelect(root.id, selectedSubcategories);
  }

  // The dropdown lists every descendant at every depth (the real tree goes
  // 3-4 levels deep), not just direct children -- see sumTopmostCheckedCounts
  // for why a checked parent + checked child can't just be added together.
  const flatDescendants = flattenCategoryTree(root.children);
  const descendantById = new Map(flatDescendants.map((entry) => [entry.node.id, entry.node]));

  const previewCount =
    draft.size > 0
      ? sumTopmostCheckedCounts(draft, descendantById, root.id, counts)
      : root.children.reduce((sum, c) => sum + (counts[c.id] ?? 0), 0);

  const showResultsText = t(mode === "profiles" ? "showSubcategoryResultsProfiles" : "showSubcategoryResultsListings", {
    count: previewCount,
  });

  const chipLabel =
    isActive && selectedSubcategories.length > 0 ? `${label(root)} · ${selectedSubcategories.length}` : label(root);

  return (
    <>
      <button data-chip={root.id} ref={buttonRef} type="button" onClick={toggle} className={chipClass(isActive, !!CategoryIcon)}>
        {CategoryIcon && <CategoryIcon className="h-4 w-4 flex-shrink-0" />}
        {chipLabel}
        <IconChevronDown
          className={`h-2.5 w-2.5 flex-shrink-0 opacity-60 transition-transform duration-300 ease-[cubic-bezier(.32,.72,0,1)] ${open ? "rotate-180" : ""}`}
        />
      </button>
      {mounted &&
        createPortal(
        <AnimatePresence>
          {open && position && (
            <motion.div
              ref={panelRef}
              data-popover-panel
              style={{
                position: "fixed",
                top: position.top,
                left: position.left,
                width: position.width,
                maxHeight: position.maxHeight,
                zIndex: 1100,
                transformOrigin: `${position.originX}px top`,
              }}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92 }}
              transition={reducedMotion ? fadeTransition : { type: "spring", bounce: 0, duration: 0.3 }}
              className="flex flex-col overflow-hidden rounded-[18px] bg-white/[0.94] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_0_0_1px_rgba(20,26,32,0.06),0_18px_48px_rgba(20,26,32,0.22)] backdrop-blur-[24px] backdrop-saturate-[1.8]"
            >
              <div className="flex flex-shrink-0 items-center gap-2 px-3 pb-2 pt-3">
                {CategoryIcon && <CategoryIcon className="h-[22px] w-[22px] flex-shrink-0 text-ink" />}
                <span className="flex-1 truncate text-[15px] font-semibold text-ink">{label(root)}</span>
                {draft.size > 0 && (
                  <button type="button" onClick={() => setDraft(new Set())} className="text-[13px] font-medium text-action">
                    {t("clearFilters")}
                  </button>
                )}
              </div>
              <div className="flex-1 overflow-y-auto overscroll-contain px-2 pb-1.5">
                <button
                  type="button"
                  onClick={() => setDraft(new Set())}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-[10px] py-[11px] text-left text-[15px] transition ${
                    draft.size === 0 ? "bg-action-soft font-medium text-ink" : "text-ink hover:bg-black/[0.03]"
                  }`}
                >
                  <span>{t("allSubcategories")}</span>
                  <Checkbox checked={draft.size === 0} />
                </button>
                <div className="my-1 h-px bg-line-soft" />
                {flatDescendants.map(({ node: child, depth }) => {
                  const checked = draft.has(child.id);
                  const count = counts[child.id] ?? 0;
                  return (
                    <button
                      key={child.id}
                      type="button"
                      style={{ paddingLeft: 10 + depth * 16 }}
                      onClick={() =>
                        setDraft((prev) => {
                          const next = new Set(prev);
                          if (next.has(child.id)) next.delete(child.id);
                          else next.add(child.id);
                          return next;
                        })
                      }
                      className={`flex w-full items-center justify-between gap-2 rounded-xl py-[11px] pr-[10px] text-left text-[15px] transition ${
                        checked ? "bg-action-soft font-medium text-ink" : "text-ink hover:bg-black/[0.03]"
                      }`}
                    >
                      <span className="truncate">{label(child)}</span>
                      <span className="flex flex-shrink-0 items-center gap-2">
                        <span className="text-[13px] [font-variant-numeric:tabular-nums] text-faint">{count}</span>
                        <Checkbox checked={checked} square />
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="flex-shrink-0 p-2">
                <button
                  type="button"
                  onClick={() => {
                    onSelect(root.id, Array.from(draft));
                    close();
                  }}
                  className="w-full rounded-md bg-action px-4 py-3 text-[15px] font-semibold text-white transition hover:bg-action-hover"
                >
                  {showResultsText}
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

export function CategoryFilterBar({
  categories,
  mode,
  selectedCategory,
  selectedSubcategories,
  counts,
  locale,
  allLabel,
  onSelect,
}: {
  categories: LocalizedCategoryRow[];
  mode: MapMode;
  selectedCategory?: string;
  selectedSubcategories: string[];
  counts: Record<string, number>;
  locale: string;
  allLabel: string;
  onSelect: (category: string | null, subcategoryIds: string[]) => void;
}) {
  const tree = buildCategoryTree(categories);
  return (
    <ChipScroller activeKey={selectedCategory ?? "all"}>
      <button data-chip="all" type="button" onClick={() => onSelect(null, [])} className={chipClass(!selectedCategory, false)}>
        {allLabel}
      </button>
      {tree.map((root) => (
        <div key={root.id} className="flex flex-shrink-0">
          <RootChip
            root={root}
            mode={mode}
            selectedCategory={selectedCategory}
            selectedSubcategories={selectedCategory === root.id ? selectedSubcategories : []}
            counts={selectedCategory === root.id ? counts : {}}
            locale={locale}
            onSelect={onSelect}
          />
        </div>
      ))}
    </ChipScroller>
  );
}
