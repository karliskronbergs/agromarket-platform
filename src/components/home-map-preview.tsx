"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import { pinIcon } from "@/lib/map-pins";

const LATVIA_CENTER: [number, number] = [56.9, 24.6];
// Latvia's extent (south-west, north-east corners).
const LATVIA_BOUNDS: [[number, number], [number, number]] = [
  [55.67, 20.97],
  [58.09, 28.24],
];
// Where the sign-up banner pins "your farm": central Vidzeme.
const YOUR_FARM: [number, number] = [56.95, 25.6];

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function HomeMapPreview({
  points,
  wholeLatvia = false,
  yourFarmLabel,
}: {
  points: { lat: number; lng: number }[];
  // Frame the whole country instead of zooming to the pins.
  wholeLatvia?: boolean;
  // Sign-up banner: also pin "your farm" (selected) with a little name card above it.
  yourFarmLabel?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        zoomControl: false,
        dragging: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        touchZoom: false,
        attributionControl: false,
        keyboard: false,
        zoomSnap: 0.25,
      }).setView(LATVIA_CENTER, 7);
      mapRef.current = map;

      L.tileLayer("/api/tiles/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(map);

      // Same pin look as the big map; no clusters here (a static preview).
      const icon = pinIcon(L, { pro: false, selected: false });
      points.forEach((p) => {
        L.marker([p.lat, p.lng], { icon, interactive: false, keyboard: false }).addTo(map);
      });

      if (yourFarmLabel) {
        L.marker(YOUR_FARM, {
          icon: pinIcon(L, { pro: false, selected: true }),
          interactive: false,
          keyboard: false,
          zIndexOffset: 1000,
        }).addTo(map);
        const initials = yourFarmLabel
          .split(/\s+/)
          .slice(0, 2)
          .map((w) => w[0] ?? "")
          .join("")
          .toUpperCase();
        // The card is a marker too, anchored by its bottom-centre just above
        // the pin, so it stays on "your farm" at any banner size.
        L.marker(YOUR_FARM, {
          icon: L.divIcon({
            className: "",
            iconSize: [0, 0],
            html: `<div class="absolute bottom-[22px] left-0 flex -translate-x-1/2 items-center gap-2.5 whitespace-nowrap rounded-[14px] bg-white py-2.5 pl-2.5 pr-3.5 font-sans shadow-[0_10px_28px_rgba(29,35,41,0.16)]"><span class="flex h-9 w-9 items-center justify-center rounded-full bg-action-soft text-[13px] font-semibold text-action-ink">${escapeHtml(initials)}</span><span class="text-sm font-semibold text-ink">${escapeHtml(yourFarmLabel)}</span><span class="rounded-full bg-verified px-1.5 text-[10px] font-semibold leading-4 text-white">✓</span></div>`,
          }),
          interactive: false,
          keyboard: false,
          zIndexOffset: 1100,
        }).addTo(map);
      }

      if (wholeLatvia) {
        // Extra room at the top for the card.
        map.fitBounds(LATVIA_BOUNDS, { paddingTopLeft: [8, yourFarmLabel ? 40 : 8], paddingBottomRight: [8, 8] });
      } else if (points.length > 0) {
        const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
        map.fitBounds(bounds.pad(0.25), { maxZoom: 11 });
      }
    })();

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div ref={containerRef} className="map-muted absolute inset-0" />;
}
