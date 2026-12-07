"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { IconChevronDown, IconCheckmark } from "@/components/icons";

export function optionClass(active: boolean) {
  return `rounded-lg px-3 py-2 text-left text-sm transition ${
    active ? "bg-action-soft font-medium text-ink" : "text-muted hover:bg-canvas"
  }`;
}

export function CheckboxPill({
  label,
  checked,
  onToggle,
}: {
  label: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={checked}
      className={`flex flex-shrink-0 snap-start items-center gap-2.5 rounded-full border px-3.5 py-2 text-sm font-medium shadow-sm transition-all ${
        checked
          ? "border-action bg-action-soft text-action-ink"
          : "border-line bg-white text-muted hover:border-action/50 hover:bg-canvas"
      }`}
    >
      <span
        className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-all ${
          checked
            ? "border-action bg-action shadow-[0_1px_3px_rgba(63,110,74,0.5)]"
            : "border-line-strong bg-white"
        }`}
      >
        <IconCheckmark
          className={`h-3.5 w-3.5 text-white transition-all duration-200 ${
            checked ? "scale-100 opacity-100" : "scale-0 opacity-0"
          }`}
        />
      </span>
      {label}
    </button>
  );
}

export const filterFieldClass =
  "w-full rounded-lg border border-transparent bg-canvas px-3 py-2 text-base sm:text-sm text-ink outline-none transition focus:border-action focus:bg-white focus:shadow-[0_0_0_4px_rgba(63,110,74,0.12)]";

export function FilterPill({
  label,
  active,
  panelWidth = 240,
  icon,
  children,
}: {
  label: string;
  active: boolean;
  panelWidth?: number;
  icon?: React.ReactNode;
  children: (close: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number; maxHeight: number } | null>(
    null,
  );
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  function close() {
    setOpen(false);
  }

  function toggle() {
    if (open) {
      close();
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      const top = rect.bottom + 8;
      setPosition({
        top,
        left: Math.max(8, Math.min(rect.left, window.innerWidth - panelWidth - 8)),
        maxHeight: Math.max(160, window.innerHeight - top - 16),
      });
    }
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;

    function onClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (buttonRef.current?.contains(target) || panelRef.current?.contains(target)) return;
      if (target instanceof Element && target.closest("[data-popover-panel]")) return;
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

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-label={icon ? label : undefined}
        title={icon ? label : undefined}
        className={
          icon
            ? `relative flex h-9 w-9 flex-shrink-0 snap-start items-center justify-center rounded-full border transition ${
                active
                  ? "border-action bg-action-soft text-action"
                  : "border-line bg-white text-muted hover:border-action/50 hover:text-action"
              }`
            : `flex flex-shrink-0 snap-start items-center gap-1 rounded-full border px-3.5 py-2 text-sm font-medium shadow-sm transition ${
                active
                  ? "border-action bg-action-soft text-ink"
                  : "border-line bg-white text-muted hover:border-action"
              }`
        }
      >
        {icon ? (
          <>
            {icon}
            {active && (
              <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-action" />
            )}
          </>
        ) : (
          <>
            <span className="max-w-32 truncate">{label}</span>
            <IconChevronDown className="h-3.5 w-3.5 flex-shrink-0 opacity-60" />
          </>
        )}
      </button>
      {open &&
        position &&
        createPortal(
          <div
            ref={panelRef}
            style={{
              position: "fixed",
              top: position.top,
              left: position.left,
              width: panelWidth,
              maxHeight: position.maxHeight,
              zIndex: 1100,
            }}
            data-popover-panel
            className="overflow-y-auto overscroll-contain rounded-xl border border-line bg-white p-3 shadow-lg"
          >
            {children(close)}
          </div>,
          document.body,
        )}
    </>
  );
}
