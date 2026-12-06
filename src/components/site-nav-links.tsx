"use client";

import { Link, usePathname } from "@/i18n/navigation";

// design_handoff_v2/Lauks24 Fluid.dc.html "navItems": the current page gets
// a persistent background highlight (rgba(255,255,255,.16)), not just the
// transient hover tint -- this needs the live pathname, so it has to be a
// client component even though the rest of the header is server-only.
const baseClass =
  "rounded-full px-3 py-2 text-[15px] font-medium text-white transition hover:bg-white/[0.12] active:scale-[0.96]";

// Shared by the desktop nav and the mobile menu.
export function useMapNavActive() {
  const pathname = usePathname();

  return {
    isMapActive: pathname === "/map" || pathname.startsWith("/map/"),
  };
}

export function SiteNavLinks({ mapLabel, catalogLabel }: { mapLabel: string; catalogLabel: string }) {
  const pathname = usePathname();
  const isMapActive = pathname === "/map" || pathname.startsWith("/map/");
  const isCatalogActive = pathname === "/sludinajumi" || pathname.startsWith("/sludinajumi/");

  return (
    <>
      <Link href="/map" className={`${baseClass} ${isMapActive ? "bg-white/[0.16]" : ""}`}>
        {mapLabel}
      </Link>
      <Link href="/sludinajumi" className={`${baseClass} ${isCatalogActive ? "bg-white/[0.16]" : ""}`}>
        {catalogLabel}
      </Link>
    </>
  );
}
