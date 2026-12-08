import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";
import { IconCheckmark, IconShield } from "@/components/icons";

// A business logo, round. With `pro` it gets the coral metallic ring and a
// PRO pill in the corner -- used on the profile page header only. Lists, cards
// and the map pass pro={false} (plain logo) and put a flat ProPill next to
// the name instead.
// Styles:
// .pro-ring / .pro-pill in globals.css). Size it with `className` (h/w);
// `ring` is the ring width in px. `intro` plays the glint once on mount
// (profile page header only -- lists stay still).
export function ProAvatar({
  src,
  alt,
  fallback,
  sizes,
  pro,
  ring = 2,
  badge = false,
  intro = false,
  className = "",
  faceClassName = "",
  children,
}: {
  src: string | null;
  alt: string;
  fallback: ReactNode; // shown when there's no logo (initials)
  sizes: string;
  pro: boolean;
  ring?: number;
  badge?: boolean | "sm" | "md" | "lg";
  intro?: boolean;
  className?: string;
  faceClassName?: string; // e.g. the profile header's white border
  children?: ReactNode; // extra corner marks (verified/admin) for non-Pro
}) {
  const face = (
    <div
      className={`absolute overflow-hidden rounded-full ${src ? "bg-white" : "bg-avatar"} ${faceClassName}`}
      style={{ inset: pro ? ring : 0 }}
    >
      {src ? (
        <Image src={src} alt={alt} fill sizes={sizes} className="object-cover" />
      ) : (
        <div className="flex h-full w-full items-center justify-center font-semibold text-brand">{fallback}</div>
      )}
    </div>
  );
  if (!pro) {
    return (
      <div className={`relative flex-shrink-0 ${className}`}>
        {face}
        {children}
      </div>
    );
  }
  const pill = badge === true ? "md" : badge;
  return (
    <div
      className={`pro-avatar relative flex-shrink-0 rounded-full ${intro ? "pro-avatar--intro" : ""} ${className}`}
      style={{ "--pro-rw": `${ring}px` } as CSSProperties}
    >
      <div className="pro-ring absolute inset-0 rounded-full shadow-[0_2px_8px_rgba(178,62,47,0.22)]" />
      {face}
      {pill && (
        <span
          className={`pro-pill absolute overflow-hidden rounded-full border-white font-bold leading-none tracking-[0.06em] text-white ${
            pill === "lg"
              ? "-right-1 bottom-1 border-2 px-2 py-1 text-[12px]"
              : pill === "md"
                ? "-right-1.5 -bottom-0.5 border-[1.5px] px-[5px] py-[2px] text-[8px]"
                : "-right-1 -bottom-1 border px-[3px] py-[1px] text-[6.5px]"
          }`}
        >
          <span className="relative">PRO</span>
        </span>
      )}
    </div>
  );
}

// Verified / admin marks for text lines: same pill shape as ProPill, placed
// after the name (never on the logo). Verified is a lighter green than the
// action buttons on purpose. Pro profiles show only ProPill, not these.
export function VerifiedPill({ title, className = "" }: { title?: string; className?: string }) {
  return (
    <span
      title={title}
      className={`inline-flex h-[14px] flex-none items-center rounded-full bg-verified px-1.5 text-white ${className}`}
    >
      <IconCheckmark className="h-2.5 w-2.5" />
    </span>
  );
}
export function AdminPill({ title, className = "" }: { title?: string; className?: string }) {
  return (
    <span
      title={title}
      className={`inline-flex h-[14px] flex-none items-center rounded-full bg-danger-mark px-1.5 text-white ${className}`}
    >
      <IconShield className="h-2.5 w-2.5" />
    </span>
  );
}

// The coral PRO label for text lines (card seller line, map list name).
export function ProPill({ className = "" }: { className?: string }) {
  return (
    <span
      className={`pro-pill relative inline-flex flex-none items-center overflow-hidden rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tracking-[0.06em] text-white ${className}`}
    >
      <span className="relative">PRO</span>
    </span>
  );
}
