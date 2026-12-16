"use client";

import { useEffect, useRef } from "react";
import type { Map as LeafletMap } from "leaflet";
import "leaflet/dist/leaflet.css";
import { TILE_URL } from "@/lib/map-tiles";

export function MiniMap({
  lat,
  lng,
  color = "#3b5166",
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

      // Zoom buttons, double-click/pinch zoom, and dragging with a mouse.
      // On touch screens one-finger drag stays off so the small map can't
      // trap the page's scrolling -- pinch (two fingers) still pans/zooms.
      // Wheel zoom stays off for the same reason on desktop.
      const map = L.map(containerRef.current, {
        zoomControl: true,
        dragging: !L.Browser.mobile,
        touchZoom: true,
        scrollWheelZoom: false,
        doubleClickZoom: true,
      }).setView([lat, lng], 13);
      mapRef.current = map;
      // OSM's tile policy: their credit must show on the map.
      map.attributionControl.setPrefix(false);

      L.tileLayer(TILE_URL, {
        maxZoom: 19,
        attribution: "© OpenStreetMap",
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

  // isolate: keeps Leaflet's z-index:1000 controls from floating over the
  // sticky site header when the page scrolls.
  return <div ref={containerRef} className="isolate h-full w-full" />;
}
