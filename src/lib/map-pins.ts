import type * as Leaflet from "leaflet";

// Map pins are HTML (divIcon) so they can have a shadow, a hover lift and a
// 44px tap area around a 20px dot. Look: `.map-pin` / `.map-cluster` in
// globals.css. Pro businesses are coral; the selected pin is brand blue
// (Pro: a metallic coral bead).

const HIT = 44; // tap area, px

export function pinIcon(L: typeof Leaflet, { pro, selected }: { pro: boolean; selected: boolean }) {
  const cls = ["map-pin", pro && "map-pin--pro", selected && "map-pin--selected"].filter(Boolean).join(" ");
  return L.divIcon({
    className: "map-pin-hit",
    html: `<span class="${cls}"></span>`,
    iconSize: [HIT, HIT],
    iconAnchor: [HIT / 2, HIT / 2],
  });
}

// Numbered bubble for pins merged by leaflet.markercluster; grows with the
// count. Coral when every pin inside is a Pro business.
export function clusterSize(count: number): "sm" | "md" | "lg" {
  return count < 10 ? "sm" : count < 50 ? "md" : "lg";
}

// What the bubble says: the count up to 999, then "1k+", "2k+", ... so it
// always fits the largest (42px) bubble.
export function clusterLabel(count: number): string {
  return count < 1000 ? String(count) : `${Math.floor(count / 1000)}k+`;
}

export function clusterIcon(L: typeof Leaflet, count: number, pro: boolean) {
  const size = clusterSize(count);
  const cls = ["map-cluster", `map-cluster--${size}`, pro && "map-cluster--pro"].filter(Boolean).join(" ");
  const box = size === "lg" ? 56 : HIT + 4;
  return L.divIcon({
    className: "map-pin-hit",
    html: `<span class="${cls}" title="${count}">${clusterLabel(count)}</span>`,
    iconSize: [box, box],
    iconAnchor: [box / 2, box / 2],
  });
}
