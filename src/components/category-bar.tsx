"use client";

import { useEffect, useRef, useState } from "react";
import { Link, usePathname } from "@/i18n/navigation";

// Desktop category bar under the site header (sm and up; mobile keeps its
// own menu). Hovering a top category opens a panel: its subcategories on the
// left, the hovered one's subcategories in one column on the right. Every
// link goes to the listings catalog. Hidden on the map, which has its own
// category filter. Lives inside the sticky header, so it sticks with it;
// globals.css sets --cat-bar while it's on the page so other sticky bars
// sit below it.

export type CategoryBarNode = { id: string; name: string; href: string; children: CategoryBarNode[] };

const OPEN_DELAY = 120; // ms: skimming across the bar shouldn't flash panels
const CLOSE_DELAY = 180;

export function CategoryBar({
  roots,
  labels,
}: {
  roots: CategoryBarNode[];
  labels: { nav: string; all: string };
}) {
  const pathname = usePathname();
  // The panel remembers the page it was opened on, so navigating closes it.
  const [opened, setOpened] = useState<{ id: string; path: string } | null>(null);
  const open = opened?.path === pathname ? opened.id : null;
  const setOpen = (id: string | null) => setOpened(id ? { id, path: pathname } : null);
  const [sel, setSel] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pointerType = useRef<string>("mouse");

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const openNow = (id: string | null) => {
    clear();
    setOpen(id);
    setSel(0);
  };
  const openSoon = (id: string) => {
    clear();
    timer.current = setTimeout(() => openNow(id), open ? 0 : OPEN_DELAY);
  };
  const closeSoon = () => {
    clear();
    timer.current = setTimeout(() => setOpen(null), CLOSE_DELAY);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpened(null);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);
  useEffect(() => clear, []);

  if (pathname === "/map" || pathname.startsWith("/map/")) return null;
  if (roots.length === 0) return null;

  const openRoot = roots.find((r) => r.id === open && r.children.length > 0) ?? null;
  const current = openRoot?.children[sel] ?? null;
  const activeRootHref = roots.find((r) => pathname === r.href || pathname.startsWith(r.href + "/"))?.href;

  return (
    <div data-cat-bar className="relative hidden border-t border-white/10 bg-white sm:block" onMouseLeave={closeSoon} onMouseEnter={clear}>
      <nav
        aria-label={labels.nav}
        className="mx-auto flex h-12 max-w-[1328px] items-stretch overflow-x-auto px-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {roots.map((r) => {
          const isOpen = openRoot?.id === r.id;
          const isActive = isOpen || activeRootHref === r.href;
          return (
            <Link
              key={r.id}
              href={r.href}
              aria-expanded={r.children.length > 0 ? isOpen : undefined}
              onPointerDown={(e) => (pointerType.current = e.pointerType)}
              onMouseEnter={() => (r.children.length > 0 ? openSoon(r.id) : closeSoon())}
              onFocus={() => r.children.length > 0 && openNow(r.id)}
              onClick={(e) => {
                // Touch (tablets): the first tap opens the panel, the second follows the link.
                if (pointerType.current !== "mouse" && r.children.length > 0 && !isOpen) {
                  e.preventDefault();
                  openNow(r.id);
                }
              }}
              className={`flex flex-shrink-0 items-center whitespace-nowrap px-3 text-[15px] transition-colors hover:text-action-ink ${
                isActive ? "font-semibold text-action-ink shadow-[inset_0_-2px_0_var(--color-action)]" : "font-medium text-ink-soft"
              }`}
            >
              {r.name}
            </Link>
          );
        })}
      </nav>

      {openRoot && (
        <>
          {/* Dims the page under the panel; clicks pass through to close it via mouseleave. */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-full h-screen bg-ink/35" />
          <div className="absolute inset-x-0 top-full border-t border-line bg-white shadow-[0_16px_32px_rgba(29,35,41,0.12)]">
            <div className="mx-auto flex max-h-[calc(100vh-140px)] max-w-[1328px] gap-8 overflow-y-auto px-6 py-6">
              <ul className="m-0 flex w-[320px] flex-shrink-0 list-none flex-col border-r border-line p-0 pr-6">
                <li>
                  <Link
                    href={openRoot.href}
                    className="flex min-h-11 items-center gap-3 rounded-[10px] px-3 py-2 text-[15px] text-ink hover:bg-canvas"
                  >
                    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5 flex-shrink-0 text-action" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round">
                      <rect x="4" y="4" width="7" height="7" rx="2" />
                      <rect x="13" y="4" width="7" height="7" rx="2" />
                      <rect x="4" y="13" width="7" height="7" rx="2" />
                      <rect x="13" y="13" width="7" height="7" rx="2" />
                    </svg>
                    {labels.all.replace("{name}", openRoot.name)}
                  </Link>
                </li>
                {openRoot.children.map((s, i) => (
                  <li key={s.id}>
                    <Link
                      href={s.href}
                      onMouseEnter={() => setSel(i)}
                      onFocus={() => setSel(i)}
                      className={`flex min-h-11 items-center gap-3 rounded-[10px] px-3 py-2 text-[15px] text-ink ${
                        i === sel ? "bg-action-soft font-semibold" : "hover:bg-canvas"
                      }`}
                    >
                      <span className="min-w-0 flex-1">{s.name}</span>
                      {s.children.length > 0 && (
                        <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 flex-shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="m9 6 6 6-6 6" />
                        </svg>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
              {current && (
                <ul className="m-0 flex w-[360px] flex-shrink-0 list-none flex-col p-0">
                  <li>
                    <Link href={current.href} className="flex min-h-11 items-center py-2 text-[15px] font-semibold text-ink hover:text-action-ink">
                      {labels.all.replace("{name}", current.name)}
                    </Link>
                  </li>
                  {current.children.map((x) => (
                    <li key={x.id}>
                      <Link href={x.href} className="flex min-h-11 items-center py-2 text-[15px] text-ink/85 hover:text-action-ink hover:underline">
                        {x.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
