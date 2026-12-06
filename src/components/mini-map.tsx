"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";

export function MiniMap({
  lat,
  lng,
  color = "#3f6e4a",
}: {
  lat: number;
  lng: number;
  color?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);

  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;

    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        zoomControl: false,
        dragging: false,
        scrollWheelZoom: false,
        doubleClickZoom: false,
        attributionControl: false,
      }).setView([lat, lng], 13);
      mapRef.current = map;

      L.tileLayer("/api/tiles/{z}/{x}/{y}.png", {
        maxZoom: 19,
      }).addTo(map);

      const icon = L.divIcon({
        className: "",
        html: `<span style="display:block;width:16px;height:16px;border-radius:50%;background:${color};border:2px solid white;box-shadow:0 1px 3px rgba(0,0,0,0.4)"></span>`,
        iconSize: [16, 16],
        iconAnchor: [8, 8],
      });
      L.marker([lat, lng], { icon }).addTo(map);

      // The map can mount inside a hidden container (e.g. the profile's
      // inactive "Par saimniecību" tab panel) with zero size, which leaves
      // grey untiled areas and an off-centre pin once it's shown. Re-measure
      // and re-centre whenever the container's size changes.
      resizeObserver = new ResizeObserver(() => {
        const el = containerRef.current;
        if (!mapRef.current || !el || el.clientWidth === 0) return;
        mapRef.current.invalidateSize();
        mapRef.current.setView([lat, lng], 13, { animate: false });
      });
      resizeObserver.observe(containerRef.current);
    })();

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [lat, lng, color]);

  return <div ref={containerRef} className="h-full w-full" />;
}
