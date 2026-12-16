"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { AnimatePresence, motion, useMotionValue, animate, type PanInfo } from "motion/react";
import { useRouter } from "@/i18n/navigation";
import type { Map as LeafletMap, Marker, MarkerCluster, MarkerClusterGroup } from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster/dist/MarkerCluster.css";
import { clusterIcon, pinIcon } from "@/lib/map-pins";
import { TILE_URL } from "@/lib/map-tiles";
import { IconClose, IconPlus, IconShield } from "@/components/icons";
import { CategoryFilterBar } from "@/components/category-filter-bar";
import type { LivestockFilters } from "@/components/livestock-filter-panel";
import type { EquipmentFilters } from "@/components/equipment-filter-panel";
import type { MachineryFilters } from "@/components/machinery-filter-panel";
import type { SeedsFilters } from "@/components/seeds-filter-panel";

// Only one of these four ever renders at a time (by category), and on the
// common first load (no category drilled into) none of them do -- loading
// them on demand keeps their code out of the map page's initial bundle.
const LivestockFilterPanel = dynamic(() =>
  import("@/components/livestock-filter-panel").then((m) => m.LivestockFilterPanel),
);
const EquipmentFilterPanel = dynamic(() =>
  import("@/components/equipment-filter-panel").then((m) => m.EquipmentFilterPanel),
);
const MachineryFilterPanel = dynamic(() =>
  import("@/components/machinery-filter-panel").then((m) => m.MachineryFilterPanel),
);
const SeedsFilterPanel = dynamic(() =>
  import("@/components/seeds-filter-panel").then((m) => m.SeedsFilterPanel),
);
import { SortMenu } from "@/components/sort-menu";
import { MapSearchBar } from "@/components/map-search-bar";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  springDefault,
  fadeTransition,
  usePrefersReducedMotion,
  useMediaQuery,
  rubberband,
  projectMomentum,
  nearestSnapPoint,
} from "@/lib/motion";
import { AttributeIconRow, type AttributeInfo } from "@/components/attribute-badges";
import { ProAvatar, ProPill, VerifiedPill } from "@/components/pro-avatar";
import { Spinner } from "@/components/spinner";
import type { LocalizedCategoryRow } from "@/lib/categories";
import { getAnimalGroupForCategory } from "@/lib/livestock";
import { getEquipmentCategoryIds } from "@/lib/equipment";
import { getMachineryCategoryIds } from "@/lib/machinery";
import { getSeedsCategoryIds } from "@/lib/seeds";
import { getFeedCategoryIds } from "@/lib/feed";

// Remembers the mobile sheet's last stop (full/half/peek) across a category
// switch, which navigates to a new URL and can remount this whole component
// -- without this, the sheet would otherwise snap back to "half" every time
// instead of staying where the user left it.
const SHEET_STOP_STORAGE_KEY = "mapSheetStop";

export type MapMode = "profiles" | "sell" | "buy";

export type MapPoint = {
  id: string;
  title: string;
  subtitle: string;
  price?: string;
  lat: number;
  lng: number;
  href: string;
  imageUrl?: string;
  badge?: string;
  listingCountText?: string; // profiles: "4 sludinājumi" (none when 0)
  verified?: boolean;
  adminBadge?: boolean;
  reservation?: boolean;
  attributes?: AttributeInfo[];
  // Set when this row stands for a seller's shelf of listings (see
  // catalog-units.ts): links to the shelf on their profile.
  groupCount?: number;
  pro?: boolean; // a Pro business (profiles mode): coral ring + PRO mark
};

type Category = LocalizedCategoryRow;

const LATVIA_CENTER: [number, number] = [56.9, 24.6];

// Most pins one address bubble fans out; more go to the side list instead.
const SPIDER_MAX = 15;

// All within ~50 m of each other: one farm or address, which no zoom level
// would pull apart.
function isOneSpot(map: import("leaflet").Map, latlngs: import("leaflet").LatLng[]) {
  const first = latlngs[0];
  return latlngs.every((ll) => map.distance(first, ll) < 50);
}

function initialsFor(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export function MapView({
  mode,
  points,
  seoH1,
  loggedOut,
  categories,
  selectedCategory,
  selectedSubcategories,
  subcategoryCounts,
  initialView,
  locale,
  labels,
  livestockFilters,
  equipmentFilters,
  machineryFilters,
  seedsFilters,
  sort,
  search,
}: {
  mode: MapMode;
  points: MapPoint[];
  seoH1: string;
  loggedOut: boolean;
  categories: Category[];
  selectedCategory?: string;
  selectedSubcategories: string[];
  subcategoryCounts: Record<string, number>;
  initialView?: { lat: number; lng: number; zoom: number };
  locale: string;
  sort?: string;
  search?: string;
  labels: {
    profiles: string;
    sell: string;
    buy: string;
    all: string;
    filtri: string;
    back: string;
    empty: string;
    filterBreed: string;
    anyBreed: string;
    filterAge: string;
    ageMinPlaceholder: string;
    ageMaxPlaceholder: string;
    filterQuantity: string;
    quantityMinPlaceholder: string;
    filterPrice: string;
    priceMinPlaceholder: string;
    priceMaxPlaceholder: string;
    apply: string;
    clearFilters: string;
    ageMonthsShort: string;
    filterCondition: string;
    anyCondition: string;
    filterManufacturer: string;
    manufacturerPlaceholder: string;
    filterModel: string;
    modelPlaceholder: string;
    filterTitle: string;
    titlePlaceholder: string;
    organicCertified: string;
    sortLabel: string;
    sortDefault: string;
    sortPriceAsc: string;
    sortPriceDesc: string;
    sortAgeAsc: string;
    sortAgeDesc: string;
    searchPlaceholderProfiles: string;
    searchPlaceholderListings: string;
    searchPlaceholderSell: string;
    searchPlaceholderBuy: string;
    resultLabel: string;
    noResultsTitle: string;
    noResultsBody: string;
    addListingCta: string;
    createProfileCta: string;
    verifiedShort: string;
    reservation: string;
    closePin: string;
    spotTitle: string; // "Šajā vietā: {count}"
    spotShowAll: string;
  };
  livestockFilters: LivestockFilters;
  equipmentFilters: EquipmentFilters;
  machineryFilters: MachineryFilters;
  seedsFilters: SeedsFilters;
}) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<LeafletMap | null>(null);
  const markersRef = useRef<Record<string, Marker>>({});
  const clusterRef = useRef<MarkerClusterGroup | null>(null);
  // A big bubble at one address (over SPIDER_MAX pins) narrows the side list
  // to its pins instead of fanning out. Tied to this point set, so a filter
  // change (new points) drops it without an effect.
  const [spot, setSpot] = useState<{ points: MapPoint[]; ids: Set<string> } | null>(null);
  const spotIds = spot && spot.points === points ? spot.ids : null;
  const listPoints = spotIds ? points.filter((p) => spotIds.has(p.id)) : points;
  const proPointIds = useMemo(() => new Set(points.filter((p) => p.pro).map((p) => p.id)), [points]);
  const cardRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const prevPointIdsRef = useRef<string>("");
  const selectedRef = useRef<string | null>(null);
  const skippedInitialFitRef = useRef(false);
  const programmaticMoveRef = useRef(false);
  const viewSyncTimeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // A single programmatic view change (fitBounds, setView, panBy) can fire
  // both "moveend" and "zoomend", and -- since these are animated -- only
  // once the animation settles, not synchronously. Clearing the flag after
  // a delay comfortably longer than Leaflet's default animation (instead of
  // the first handler call consuming it immediately) makes sure every event
  // from this one change sees it.
  function markProgrammaticMove() {
    programmaticMoveRef.current = true;
    setTimeout(() => {
      programmaticMoveRef.current = false;
    }, 600);
  }
  const listRef = useRef<HTMLDivElement | null>(null);
  // The desktop panel and mobile sheet are one element whose position/size
  // switches via the min-[900px]: CSS breakpoint (see the panel's className
  // below), not this flag -- that keeps positioning correct from first
  // paint regardless of hydration timing. isDesktop itself is still used to
  // gate the sheet's JS-driven inline transform/height, which must stay off
  // on desktop even after hydration (see the panel's style prop).
  const isDesktop = useMediaQuery("(min-width: 900px)");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [selected, setSelected] = useState<string | null>(null);
  const [popupPos, setPopupPos] = useState<{ x: number; y: number } | null>(null);
  const [containerWidth, setContainerWidth] = useState(390);
  const [viewportHeight, setViewportHeight] = useState(800);
  // Before we've measured the real viewport, the sheet renders with plain
  // dvh-based CSS (see className below) that already matches the "half"
  // stop pixel-for-pixel -- so flipping this to true and handing control
  // to `sheetY`/`sheetFullHeight` is a no-op repaint, not a visible jump.
  const [sheetReady, setSheetReady] = useState(false);
  const sheetInitializedRef = useRef(false);
  const reducedMotion = usePrefersReducedMotion();

  // Mobile 3-stop sheet (peek / half / full) -- design_handoff_v2/FLUID.md
  // "Map" section. `sheetY` is how far the sheet is pushed down from its
  // fully-open position; dragging/snapping only ever moves this value.
  const sheetY = useMotionValue(0);
  const sheetFullHeight = Math.max(320, viewportHeight - 72);
  const sheetStops = {
    full: 0,
    half: Math.max(0, sheetFullHeight - viewportHeight * 0.5),
    // MAP_PANEL_SPEC.md "6": peek leaves only the handle, heading and
    // search visible -- about 196px.
    peek: Math.max(0, sheetFullHeight - 196),
  };
  const sheetStopValues = [sheetStops.full, sheetStops.half, sheetStops.peek];
  const panStartY = useRef(0);

  function readRememberedSheetStop(): keyof typeof sheetStops {
    try {
      const saved = sessionStorage.getItem(SHEET_STOP_STORAGE_KEY);
      if (saved === "full" || saved === "half" || saved === "peek") return saved;
    } catch {
      // Private browsing / storage disabled -- fall through to the default.
    }
    return "half";
  }

  // How much of the map the results UI covers, in px: the floating panel on
  // the left (desktop) or the bottom sheet (phones). With the sheet fully
  // open the map isn't visible at all, so frame for the half stop -- what
  // the person sees when they pull it down.
  function coveredMapEdges(): { left: number; bottom: number } {
    // Same breakpoint as the panel/sheet switch (isDesktop, 900px).
    if (window.innerWidth >= 900) return { left: 16 + 400 + 24, bottom: 0 };
    const vh = window.innerHeight;
    const half = Math.round(vh * 0.5);
    let covered: number;
    if (sheetInitializedRef.current) {
      covered = vh - (72 + sheetY.get());
    } else {
      covered = readRememberedSheetStop() === "peek" ? 196 : half;
    }
    return { left: 0, bottom: Math.max(0, Math.min(covered, half)) };
  }

  function rememberSheetStop(stop: "full" | "half" | "peek") {
    try {
      sessionStorage.setItem(SHEET_STOP_STORAGE_KEY, stop);
    } catch {
      // Private browsing / storage disabled -- nothing to persist, fine.
    }
  }

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setSelected(null);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    function onResize() {
      const height = window.innerHeight;
      setViewportHeight(height);
      // Only set the sheet's stop on the first real measurement -- a later
      // resize (rotation, keyboard) shouldn't yank it away from wherever
      // the user has it. Restore whatever stop they last left it at (e.g.
      // before switching categories) rather than always defaulting to
      // "half".
      if (!sheetInitializedRef.current) {
        sheetInitializedRef.current = true;
        const fullHeight = Math.max(320, height - 72);
        const stops = {
          full: 0,
          half: Math.max(0, fullHeight - height * 0.5),
          peek: Math.max(0, fullHeight - 196),
        };
        sheetY.set(stops[readRememberedSheetStop()]);
        setSheetReady(true);
      }
    }
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // MAP_PANEL_SPEC.md "6": response ~.36s, critically damped, with a
  // little bounce only when a flick's momentum carries into the release.
  const sheetSpringDefault = { type: "spring" as const, bounce: 0, duration: 0.36 };
  const sheetSpringMomentum = { type: "spring" as const, bounce: 0.18, duration: 0.36 };

  function snapSheetTo(stop: "full" | "half" | "peek", velocity = 0) {
    const spring = Math.abs(velocity) > 300 ? sheetSpringMomentum : sheetSpringDefault;
    animate(sheetY, sheetStops[stop], { ...(reducedMotion ? fadeTransition : spring), velocity });
    rememberSheetStop(stop);
  }

  function handleSheetPanStart() {
    panStartY.current = sheetY.get();
  }

  function handleSheetPan(_: unknown, info: PanInfo) {
    let next = panStartY.current + info.offset.y;
    if (next < sheetStops.full) next = sheetStops.full - rubberband(sheetStops.full - next, sheetFullHeight);
    if (next > sheetStops.peek) next = sheetStops.peek + rubberband(next - sheetStops.peek, sheetFullHeight);
    sheetY.set(next);
  }

  function handleSheetPanEnd(_: unknown, info: PanInfo) {
    const projected = sheetY.get() + projectMomentum(info.velocity.y);
    const target = nearestSnapPoint(projected, sheetStopValues);
    const stop = (Object.keys(sheetStops) as (keyof typeof sheetStops)[]).find((k) => sheetStops[k] === target) ?? "half";
    snapSheetTo(stop, info.velocity.y);
  }

  // MAP_PANEL_SPEC.md "6": a tap on the handle cycles peek -> half -> full
  // -> half (not a straight loop back to peek -- only a drag goes there).
  function stepSheetUp() {
    const current = sheetY.get();
    if (current > sheetStops.half + 4) snapSheetTo("half");
    else if (current > sheetStops.full + 4) snapSheetTo("full");
    else snapSheetTo("half");
  }

  // design_handoff_v2/FLUID.md "3b": root categories get a clean URL
  // (/map/[mode]/[categorySlug]) instead of the query-param form -- the
  // server would redirect there anyway, but routing straight to it avoids
  // the extra hop. A single selected subcategory gets its own clean URL too
  // (/map/[mode]/[categorySlug]/[subcategorySlug]); "All categories" stays
  // on the query-param page.
  function navigate(query: Record<string, string>) {
    startTransition(() => {
      const targetMode = query.mode ?? mode;
      const rootCategory = query.category
        ? categories.find((c) => c.id === query.category && !c.parent_id)
        : undefined;

      if (rootCategory?.slug) {
        // Exactly one subcategory selected -> its own page
        // (/map/<mode>/<root>/<sub>); several -> the root page + query.
        const subIds = (query.subcategories ?? "").split(",").filter(Boolean);
        const subSlug = subIds.length === 1 ? categories.find((c) => c.id === subIds[0])?.slug : undefined;
        const rest: Record<string, string> = {};
        for (const [key, value] of Object.entries(query)) {
          if (key !== "mode" && key !== "category" && !(subSlug && key === "subcategories")) rest[key] = value;
        }
        const pathname = subSlug
          ? `/map/${targetMode}/${rootCategory.slug}/${subSlug}`
          : `/map/${targetMode}/${rootCategory.slug}`;
        router.push({ pathname, query: rest });
      } else {
        router.push({ pathname: "/map", query });
      }
    });
  }

  // A homogeneous top category (every branch is the same kind of thing,
  // e.g. all of Lauksaimniecības tehnika is machinery) can use its own root
  // id to pick the filter panel -- but Lopkopība bundles several different
  // groups under one root (Dzīvnieki -> animals, Fermu aprīkojums ->
  // equipment, Barība, Dravas aprīkojums, ...), so the root id alone never
  // matches any of them. Once the user has drilled into a specific
  // subcategory, that's the more specific signal and should win.
  const effectiveCategoryId = selectedSubcategories[0] ?? selectedCategory;

  const animalGroup = mode !== "profiles" ? getAnimalGroupForCategory(categories, effectiveCategoryId) : null;
  const isEquipment =
    mode !== "profiles" && !!effectiveCategoryId && getEquipmentCategoryIds(categories).has(effectiveCategoryId);
  const isMachinery =
    mode !== "profiles" && !!effectiveCategoryId && getMachineryCategoryIds(categories).has(effectiveCategoryId);
  const isSeeds =
    (mode !== "profiles" && !!effectiveCategoryId && getSeedsCategoryIds(categories).has(effectiveCategoryId)) ||
    (mode !== "profiles" && !!effectiveCategoryId && getFeedCategoryIds(categories).has(effectiveCategoryId));
  const hasSpecificFilters = !!animalGroup || isEquipment || isMachinery || isSeeds;

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !mapContainerRef.current) return;

      if (!leafletMapRef.current) {
        markProgrammaticMove();
        // Zoom control goes top-right, not Leaflet's default top-left -- the
        // desktop filter sidebar and the mobile sheet's handle both sit over
        // the map's top-left corner, so a top-left control would overlap them.
        leafletMapRef.current = L.map(mapContainerRef.current, { zoomControl: false }).setView(
          initialView ? [initialView.lat, initialView.lng] : LATVIA_CENTER,
          initialView ? initialView.zoom : 7,
        );
        L.tileLayer(TILE_URL, {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
          maxZoom: 19,
        }).addTo(leafletMapRef.current);
        L.control.zoom({ position: "topright" }).addTo(leafletMapRef.current);

        // Keep the mobile selected-marker popup anchored to its marker as the
        // map pans/zooms, instead of recomputing only on selection change.
        leafletMapRef.current.on("move zoom", () => {
          const m = leafletMapRef.current;
          const id = selectedRef.current;
          const marker = id ? markersRef.current[id] : null;
          if (!m || !marker) return;
          const shown = clusterRef.current?.getVisibleParent(marker) ?? marker;
          const pt = m.latLngToContainerPoint(shown.getLatLng());
          setPopupPos({ x: pt.x, y: pt.y });
          if (mapContainerRef.current) setContainerWidth(mapContainerRef.current.clientWidth);
        });

        // design_handoff_v2/FLUID.md "Back navigation": keep the map center
        // and zoom in the URL (via replaceState, so panning never triggers a
        // server round-trip) so the browser's Back button restores the exact
        // view. Programmatic moves (fitBounds, the initial setView, the
        // marker-click pan) set programmaticMoveRef first and are excluded --
        // only moves the user actually drove get written back.
        leafletMapRef.current.on("moveend zoomend", () => {
          if (programmaticMoveRef.current) return;
          clearTimeout(viewSyncTimeoutRef.current);
          viewSyncTimeoutRef.current = setTimeout(() => {
            const m = leafletMapRef.current;
            if (!m) return;
            const center = m.getCenter();
            const params = new URLSearchParams(window.location.search);
            params.set("lat", center.lat.toFixed(5));
            params.set("lng", center.lng.toFixed(5));
            params.set("zoom", String(m.getZoom()));
            window.history.replaceState(null, "", `${window.location.pathname}?${params.toString()}`);
          }, 400);
        });

        // Tapping empty map closes the pin card, per FLUID.md's pin card
        // spec (marker clicks have bubblingMouseEvents:false, so they don't
        // reach this handler and immediately re-close what they just opened).
        leafletMapRef.current.on("click", () => setSelected(null));
      }

      const map = leafletMapRef.current;

      // Pins at the same address, or close together at this zoom, merge into
      // one numbered bubble (leaflet.markercluster). Tapping it zooms in, or
      // fans the pins out when they share one spot (one farm, many shelves).
      // The plugin attaches itself to the global L.
      (window as unknown as { L: typeof L }).L = L;
      await import("leaflet.markercluster");
      if (cancelled) return;

      clusterRef.current?.remove();
      markersRef.current = {};
      const proIds = new Set(points.filter((p) => p.pro).map((p) => p.id));
      const pointIdOf = new Map<Marker, string>();
      const cluster = L.markerClusterGroup({
        showCoverageOnHover: false,
        // Tap handling is ours (clusterclick below)
        zoomToBoundsOnClick: false,
        spiderfyOnMaxZoom: false,
        maxClusterRadius: 40,
        spiderfyDistanceMultiplier: 1.4,
        spiderLegPolylineOptions: { weight: 1.5, color: "#5d6670", opacity: 0.5 },
        iconCreateFunction: (c) => {
          const children = c.getAllChildMarkers();
          const allPro = children.every((m) => proIds.has(pointIdOf.get(m) ?? ""));
          return clusterIcon(L, c.getChildCount(), allPro);
        },
      });
      clusterRef.current = cluster;
      // Tap a bubble: pins spread over an area -> zoom in to them; pins at
      // one address -> fan them out, or, past SPIDER_MAX, show them in the
      // side list (a spiral of hundreds of pins is useless).
      cluster.on("clusterclick", (e) => {
        const c = (e as unknown as { layer: MarkerCluster }).layer;
        const children = c.getAllChildMarkers();
        if (!isOneSpot(map, children.map((m) => m.getLatLng()))) {
          markProgrammaticMove();
          c.zoomToBounds({ padding: [48, 48] });
        } else if (children.length <= SPIDER_MAX) {
          c.spiderfy();
        } else {
          setSpot({ points, ids: new Set(children.map((m) => pointIdOf.get(m) ?? "")) });
          setSelected(null);
          if (window.innerWidth < 640) snapSheetTo("half");
          else listRef.current?.scrollTo({ top: 0, behavior: "smooth" });
        }
      });

      points.forEach((point) => {
        const coord = point;
        const marker = L.marker([point.lat, point.lng], {
          icon: pinIcon(L, { pro: !!point.pro, selected: false }),
          // Pro pins drawn on top of their neighbours
          zIndexOffset: point.pro ? 500 : 0,
          // Markers bubble mouse events to the map by default, which would
          // fire the map's own "click closes the pin card" handler right
          // after this marker's click opened it.
          bubblingMouseEvents: false,
          keyboard: false,
        });
        pointIdOf.set(marker, point.id);
        cluster.addLayer(marker);
        marker.on("click", () => {
          setSelected(point.id);
          cardRefs.current[point.id]?.scrollIntoView({ behavior: "smooth", block: "nearest" });
          // Desktop: the floating panel sits over the map's left ~430px --
          // pan so a newly selected pin isn't hidden under it. Mobile: drop
          // the sheet to peek so the map (and the pin's popup) is visible.
          if (window.innerWidth >= 900) {
            const panelRight = 16 + 400 + 24;
            const pt = map.latLngToContainerPoint([coord.lat, coord.lng]);
            if (pt.x < panelRight) {
              markProgrammaticMove();
              map.panBy([-(panelRight - pt.x), 0], { animate: true });
            }
          } else {
            snapSheetTo("peek");
          }
        });
        markersRef.current[point.id] = marker;
      });

      const ids = points
        .map((p) => p.id)
        .sort()
        .join(",");
      if (ids !== prevPointIdsRef.current) {
        // A restored view from the URL wins once, on the very first point
        // set -- after that (the user changed a filter), fit the new
        // results as usual.
        if (initialView && !skippedInitialFitRef.current) {
          skippedInitialFitRef.current = true;
        } else {
          markProgrammaticMove();
          // Frame the results in the part of the map that is actually
          // visible: on phones the results sheet covers the bottom, on
          // desktop the floating panel covers the left.
          const { left, bottom } = coveredMapEdges();
          if (points.length > 1) {
            const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number]));
            // Capped lower than the "fits nicely" zoom would otherwise go:
            // a tight, data-specific zoom/bbox is a tile combination almost
            // nobody else requests, so it's cold at the tile server's own
            // cache, unlike a zoomed-out view that overlaps what countless
            // other map consumers already requested.
            map.fitBounds(bounds.pad(0.2), {
              maxZoom: 10,
              paddingTopLeft: [left + 16, 16],
              paddingBottomRight: [16, bottom + 16],
              animate: false,
            });
          } else if (points.length === 1) {
            // One move to the centre that puts the pin in the middle of the
            // visible area.
            const zoom = 10;
            const pinPx = map.project([points[0].lat, points[0].lng], zoom);
            map.setView(map.unproject(pinPx.add([-left / 2, bottom / 2]), zoom), zoom, { animate: false });
          } else {
            map.setView(LATVIA_CENTER, 7, { animate: false });
          }
        }
        prevPointIdsRef.current = ids;
      }
      // Pins go on after the map is in place: added before an immediate
      // view change, the cluster layer can miss its redraw and show nothing
      // until the next zoom (seen on phones).
      cluster.addTo(map);
    })();

    return () => {
      cancelled = true;
    };
    // snapSheetTo intentionally omitted -- this effect should only
    // re-create markers when the point set changes, not on every sheet
    // layout change (viewport resize, reduced-motion toggle).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points]);

  // design_handoff_v2/FLUID.md "Back navigation": remember this as the
  // list page a listing/profile's back bar should return to.
  useEffect(() => {
    try {
      sessionStorage.setItem("lastListHref", `${window.location.pathname}${window.location.search}`);
    } catch {}
  });

  // design_handoff_v2/FLUID.md "Back navigation": restore the results
  // list's scroll position when returning to this exact filtered view.
  // A fresh MapView instance mounts on every navigation (the server
  // component re-renders), so this has to be sessionStorage, keyed by the
  // full URL, rather than state that would just survive on its own.
  useEffect(() => {
    const key = `mapScroll:${window.location.pathname}${window.location.search}`;
    const saved = Number(sessionStorage.getItem(key) ?? "");
    const el = listRef.current;
    if (!el) return;
    if (!Number.isNaN(saved)) el.scrollTop = saved;
    function onScroll(e: Event) {
      sessionStorage.setItem(key, String((e.currentTarget as HTMLDivElement).scrollTop));
    }
    el.addEventListener("scroll", onScroll);
    return () => el.removeEventListener("scroll", onScroll);
    // Runs once per mount (a fresh instance per navigation) -- re-running
    // on every point/selection change would thrash the saved value.
  }, []);

  // Re-style pins when selection changes, without re-fitting bounds. Only
  // the previously and newly selected pins change, so this stays cheap.
  const prevSelectedRef = useRef<string | null>(null);
  useEffect(() => {
    selectedRef.current = selected;
    (async () => {
      const L = (await import("leaflet")).default;
      for (const id of [prevSelectedRef.current, selected]) {
        const marker = id ? markersRef.current[id] : null;
        if (!marker) continue;
        const isSel = id === selected;
        marker.setIcon(pinIcon(L, { pro: proPointIds.has(id!), selected: isSel }));
        marker.setZIndexOffset(isSel ? 1000 : proPointIds.has(id!) ? 500 : 0);
      }
      prevSelectedRef.current = selected;
    })();

    const map = leafletMapRef.current;
    const marker = selected ? markersRef.current[selected] : null;
    if (map && marker) {
      // A pin hidden inside a cluster bubble: point the card at the bubble.
      const shown = clusterRef.current?.getVisibleParent(marker) ?? marker;
      const pt = map.latLngToContainerPoint(shown.getLatLng());
      setPopupPos({ x: pt.x, y: pt.y });
      if (mapContainerRef.current) setContainerWidth(mapContainerRef.current.clientWidth);
    } else {
      setPopupPos(null);
    }
  }, [selected, proPointIds]);

  useEffect(() => {
    return () => {
      leafletMapRef.current?.remove();
      leafletMapRef.current = null;
    };
  }, []);

  const selectedPoint = points.find((p) => p.id === selected) ?? null;
  const resultLabel = labels.resultLabel;

  function categoryQuery(): Record<string, string> {
    const query: Record<string, string> = {};
    if (selectedCategory) query.category = selectedCategory;
    if (selectedSubcategories.length > 0) query.subcategories = selectedSubcategories.join(",");
    return query;
  }

  // Full reset: used by the empty state ("Notīrīt filtrus" there clears the
  // whole search, including category/subcategory, matching the prototype).
  function clearAllFilters() {
    navigate({ mode });
  }

  // Clears just the current category's specific fields (breed/condition/...),
  // keeping mode/category/subcategory/sort -- used by each filter panel's
  // own "Notīrīt filtrus" and by the Filtri button.
  function clearSpecificFilters() {
    const query: Record<string, string> = { mode, ...categoryQuery() };
    if (sort) query.sort = sort;
    navigate(query);
  }

  function applyFilterQuery(extra: Record<string, string>) {
    const query: Record<string, string> = { mode, ...categoryQuery(), ...extra };
    if (sort) query.sort = sort;
    navigate(query);
  }

  // MAP_PANEL_SPEC.md "4": the last child inside the scrolling list, sticky
  // to its bottom -- a compact glossy pill, not a full-width flat button.
  // Shown for Pārdod/Pērk always; for Uzņēmumi only to logged-out users
  // (registering is how you'd get a profile to show up here).
  const showStickyCta = mode !== "profiles" || loggedOut;
  const addListingHref =
    loggedOut
      ? `/${locale}/auth/login?next=${encodeURIComponent(`/${locale}/dashboard/listings/new`)}`
      : `/${locale}/dashboard/listings/new`;
  const stickyCta = showStickyCta && (
    <div className="sticky -bottom-4 z-[3] mt-[6px] -mx-2 -mb-4 flex justify-center bg-gradient-to-b from-transparent to-white/[0.96] px-3 pb-[14px] pt-3">
      <Link
        href={mode === "profiles" ? `/${locale}/auth/sign-up` : addListingHref}
        className="btn-metal inline-flex h-[30px] items-center gap-[6px] rounded-md pl-[10px] pr-[13px] text-[12px] font-normal tracking-[0.01em] text-white/90 active:scale-[0.96]"
      >
        <IconPlus className="h-[11px] w-[11px] flex-shrink-0" />
        {mode === "profiles" ? labels.createProfileCta : labels.addListingCta}
      </Link>
    </div>
  );

  const resultList =
    points.length === 0 ? (
      <EmptyState
        title={labels.noResultsTitle}
        body={labels.noResultsBody}
        clearLabel={labels.clearFilters}
        onClear={clearAllFilters}
      />
    ) : (
      <>
        {spotIds && (
          <div className="mx-[10px] mb-1 flex items-center justify-between gap-3 rounded-[12px] bg-subtle px-3.5 py-2.5 text-[14px]">
            <span className="font-medium text-ink">{labels.spotTitle.replace("{count}", String(listPoints.length))}</span>
            <button
              type="button"
              onClick={() => setSpot(null)}
              className="flex flex-shrink-0 items-center gap-1 font-medium text-action hover:text-action-hover"
            >
              {labels.spotShowAll}
              <IconClose className="h-3 w-3" />
            </button>
          </div>
        )}
        {listPoints.map((p) => (
          <ResultCard
            key={p.id}
            p={p}
            mode={mode}
            selected={selected}
            onHover={setSelected}
            locale={locale}
            verifiedLabel={labels.verifiedShort}
            reservationLabel={labels.reservation}
            cardRef={(el) => {
              cardRefs.current[p.id] = el;
            }}
          />
        ))}
        {stickyCta}
      </>
    );

  const filterContent = (
    <div className="flex flex-col gap-[10px]">
      {(!hasSpecificFilters || mode !== "profiles") && (
        <div className="flex items-center gap-2">
          {!hasSpecificFilters && (
            <MapSearchBar
              value={search}
              placeholder={
                mode === "profiles"
                  ? labels.searchPlaceholderProfiles
                  : mode === "sell"
                    ? labels.searchPlaceholderSell
                    : labels.searchPlaceholderBuy
              }
              onFocus={() => snapSheetTo("full")}
              onSearch={(q) => {
                const query: Record<string, string> = { mode, ...categoryQuery() };
                if (q) query.q = q;
                navigate(query);
              }}
            />
          )}

          {mode !== "profiles" && (
            <SortMenu
              value={sort}
              showAgeSort={!!animalGroup}
              labels={labels}
              onChange={(newSort) => {
                const query: Record<string, string> = { mode, ...categoryQuery() };
                if (animalGroup) {
                  if (livestockFilters.breed) query.breed = livestockFilters.breed;
                  if (livestockFilters.ageMin) query.ageMin = livestockFilters.ageMin;
                  if (livestockFilters.ageMax) query.ageMax = livestockFilters.ageMax;
                  if (livestockFilters.quantityMin) query.quantityMin = livestockFilters.quantityMin;
                  if (livestockFilters.priceMin) query.priceMin = livestockFilters.priceMin;
                  if (livestockFilters.priceMax) query.priceMax = livestockFilters.priceMax;
                  if (livestockFilters.organic) query.organic = livestockFilters.organic;
                } else if (isEquipment) {
                  if (equipmentFilters.condition) query.condition = equipmentFilters.condition;
                  if (equipmentFilters.priceMin) query.priceMin = equipmentFilters.priceMin;
                  if (equipmentFilters.priceMax) query.priceMax = equipmentFilters.priceMax;
                } else if (isMachinery) {
                  if (machineryFilters.manufacturer) query.manufacturer = machineryFilters.manufacturer;
                  if (machineryFilters.model) query.model = machineryFilters.model;
                  if (machineryFilters.condition) query.condition = machineryFilters.condition;
                  if (machineryFilters.priceMin) query.priceMin = machineryFilters.priceMin;
                  if (machineryFilters.priceMax) query.priceMax = machineryFilters.priceMax;
                } else if (isSeeds) {
                  if (seedsFilters.title) query.title = seedsFilters.title;
                  if (seedsFilters.priceMin) query.priceMin = seedsFilters.priceMin;
                  if (seedsFilters.priceMax) query.priceMax = seedsFilters.priceMax;
                  if (seedsFilters.organic) query.organic = seedsFilters.organic;
                }
                if (newSort) query.sort = newSort;
                navigate(query);
              }}
            />
          )}
        </div>
      )}

      <SegmentedControl
        className="w-full"
        fill
        items={(["profiles", "sell", "buy"] as MapMode[]).map((m) => ({ value: m, label: labels[m] }))}
        value={mode}
        onChange={(m) => navigate({ mode: m, ...categoryQuery() })}
      />

      <CategoryFilterBar
        categories={categories}
        mode={mode}
        selectedCategory={selectedCategory}
        selectedSubcategories={selectedSubcategories}
        counts={subcategoryCounts}
        locale={locale}
        allLabel={labels.all}
        onSelect={(categoryId, subcategoryIds) => {
          const query: Record<string, string> = { mode };
          if (categoryId) query.category = categoryId;
          if (subcategoryIds.length > 0) query.subcategories = subcategoryIds.join(",");
          navigate(query);
        }}
      />

      {animalGroup && (
        <LivestockFilterPanel
          key={effectiveCategoryId}
          animalGroup={animalGroup}
          locale={locale}
          filters={livestockFilters}
          labels={labels}
          onApply={(f) =>
            applyFilterQuery({
              ...(f.breed ? { breed: f.breed } : {}),
              ...(f.ageMin ? { ageMin: f.ageMin } : {}),
              ...(f.ageMax ? { ageMax: f.ageMax } : {}),
              ...(f.quantityMin ? { quantityMin: f.quantityMin } : {}),
              ...(f.priceMin ? { priceMin: f.priceMin } : {}),
              ...(f.priceMax ? { priceMax: f.priceMax } : {}),
              ...(f.organic ? { organic: f.organic } : {}),
            })
          }
          onClear={clearSpecificFilters}
        />
      )}
      {isEquipment && (
        <EquipmentFilterPanel
          key={effectiveCategoryId}
          locale={locale}
          filters={equipmentFilters}
          labels={labels}
          onApply={(f) =>
            applyFilterQuery({
              ...(f.condition ? { condition: f.condition } : {}),
              ...(f.priceMin ? { priceMin: f.priceMin } : {}),
              ...(f.priceMax ? { priceMax: f.priceMax } : {}),
            })
          }
          onClear={clearSpecificFilters}
        />
      )}
      {isMachinery && (
        <MachineryFilterPanel
          key={effectiveCategoryId}
          locale={locale}
          filters={machineryFilters}
          labels={labels}
          onApply={(f) =>
            applyFilterQuery({
              ...(f.manufacturer ? { manufacturer: f.manufacturer } : {}),
              ...(f.model ? { model: f.model } : {}),
              ...(f.condition ? { condition: f.condition } : {}),
              ...(f.priceMin ? { priceMin: f.priceMin } : {}),
              ...(f.priceMax ? { priceMax: f.priceMax } : {}),
            })
          }
          onClear={clearSpecificFilters}
        />
      )}
      {isSeeds && (
        <SeedsFilterPanel
          key={effectiveCategoryId}
          filters={seedsFilters}
          labels={labels}
          onApply={(f) =>
            applyFilterQuery({
              ...(f.title ? { title: f.title } : {}),
              ...(f.priceMin ? { priceMin: f.priceMin } : {}),
              ...(f.priceMax ? { priceMax: f.priceMax } : {}),
              ...(f.organic ? { organic: f.organic } : {}),
            })
          }
          onClear={clearSpecificFilters}
        />
      )}
    </div>
  );

  return (
    <div className="relative h-[calc(100dvh-56px)] overflow-hidden sm:h-[calc(100dvh-44px)]">
      {/* Map pane -- always full-bleed, under the floating panel/sheet */}
      <div className="absolute inset-0 bg-map-bg">
        <div ref={mapContainerRef} className="map-muted absolute inset-0" />

          {/* Selected-marker card, shown on click at any screen size */}
          <AnimatePresence>
            {selectedPoint && popupPos && (
              <motion.div
                key={selectedPoint.id}
                style={{
                  left: Math.min(Math.max(popupPos.x, 138), containerWidth - 138),
                  top: Math.max(popupPos.y - 18, 8),
                  transformOrigin: "bottom center",
                  filter: "drop-shadow(0 14px 30px rgba(20,26,32,0.22))",
                }}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                transition={reducedMotion ? fadeTransition : springDefault}
                className="absolute z-[600] w-[276px] -translate-x-1/2 -translate-y-full"
              >
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label={labels.closePin}
                  className="absolute -right-2 -top-2 z-10 flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[#eef0ee] text-muted transition active:scale-90"
                >
                  <IconClose className="h-3 w-3" />
                </button>
                <Link href={selectedPoint.href} className="flex items-center gap-2.5 rounded-2xl bg-white p-2.5">
                  {mode === "profiles" && selectedPoint.pro ? (
                    <ProAvatar
                      src={selectedPoint.imageUrl ?? null}
                      alt={selectedPoint.title}
                      fallback={<span className="text-sm">{initialsFor(selectedPoint.title)}</span>}
                      sizes="44px"
                      pro={false}
                      className="h-11 w-11"
                    />
                  ) : (
                  <div
                    style={{
                      backgroundImage:
                        !selectedPoint.imageUrl && mode !== "profiles"
                          ? "repeating-linear-gradient(135deg, #eceee9 0px, #eceee9 8px, #e4e7e1 8px, #e4e7e1 16px)"
                          : undefined,
                    }}
                    className={`relative h-11 w-11 flex-shrink-0 overflow-hidden ${
                      mode === "profiles"
                        ? selectedPoint.imageUrl
                          ? "rounded-full bg-white"
                          : "rounded-full bg-avatar"
                        : "rounded-md"
                    }`}
                  >
                    {selectedPoint.imageUrl ? (
                      <Image src={selectedPoint.imageUrl} alt={selectedPoint.title} fill sizes="44px" className="object-cover" />
                    ) : mode === "profiles" ? (
                      <div className="flex h-full w-full items-center justify-center text-sm font-semibold text-brand">
                        {initialsFor(selectedPoint.title)}
                      </div>
                    ) : null}
                  </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-semibold leading-[1.25] text-ink">
                        {selectedPoint.title}
                      </span>
                      {mode === "profiles" &&
                        (selectedPoint.pro ? (
                          <ProPill className="text-[9px]" />
                        ) : (
                          <>
                            {selectedPoint.verified && <VerifiedPill title={labels.verifiedShort} />}
                          </>
                        ))}
                      {selectedPoint.reservation && (
                        <span className="flex-shrink-0 rounded-full bg-accent px-[7px] py-[1px] text-[10px] font-semibold text-white">
                          {labels.reservation}
                        </span>
                      )}
                    </div>
                    {mode !== "profiles" && selectedPoint.price ? (
                      <div className="truncate text-[13px] font-semibold text-ink">{selectedPoint.price}</div>
                    ) : (
                      <div className="truncate text-[11px] text-muted">{selectedPoint.subtitle}</div>
                    )}
                  </div>
                  <span className="flex-shrink-0 text-base text-action">→</span>
                </Link>
                {/* Caret -- the card has no text tooltip, just this pointer
                    back to the pin it belongs to (FLUID.md "Pin card"). */}
                <span className="absolute -bottom-[6px] left-1/2 h-3.5 w-3.5 -translate-x-1/2 rotate-45 rounded-[2px] bg-white" />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Desktop: a frosted results panel floating over the full-bleed map.
            Mobile: a draggable 3-stop sheet (peek / half / full) over the same
            map. A single element whose position/size switches entirely via
            the min-[900px]: CSS breakpoint below (never isDesktop/JS) -- the
            previous JS-swap version visibly stayed in mobile-sheet position
            for 4+ seconds on a throttled desktop load, since isDesktop only
            resolves once hydration completes. The style prop (sheetY/
            sheetFullHeight) and the drag handle are still mobile-only, but
            gated so they're inert on desktop rather than racing hydration:
            the handle is CSS-hidden (so it can never receive the pointer
            events that would animate sheetY), and the inline transform/
            height only ever gets applied once isDesktop has also resolved,
            never before. One deliberate deviation from MAP_PANEL_SPEC.md
            "2.1": the spec has mobile's heading live inside the drag-handle
            area, above a separate bordered header -- here it's one header
            block (heading + filters together, like desktop's) so there's
            only one <h1> and one header subtree to restyle per breakpoint,
            not two to keep duplicating. */}
        <motion.div
          data-panel-root
          style={!isDesktop && sheetReady ? { y: sheetY, height: sheetFullHeight } : undefined}
          className={
            "fixed inset-x-0 bottom-0 z-[600] flex flex-col overflow-hidden rounded-t-[22px] bg-white/[0.94] shadow-[inset_0_1px_0_rgba(255,255,255,0.75),0_12px_40px_rgba(20,26,32,0.18)] backdrop-blur-[24px] backdrop-saturate-[1.2]" +
            (sheetReady ? "" : " h-[calc(100dvh_-_72px)] translate-y-[calc(50dvh_-_72px)]") +
            " min-[900px]:absolute min-[900px]:inset-x-auto min-[900px]:inset-y-4 min-[900px]:left-4 min-[900px]:h-auto min-[900px]:w-[min(400px,calc(100%-32px))] min-[900px]:translate-y-0 min-[900px]:rounded-[22px]"
          }
        >
          <motion.div
            onPanStart={handleSheetPanStart}
            onPan={handleSheetPan}
            onPanEnd={handleSheetPanEnd}
            onClick={stepSheetUp}
            className="flex flex-shrink-0 touch-none select-none flex-col gap-2 px-4 pt-2 [cursor:grab] min-[900px]:touch-auto min-[900px]:cursor-auto min-[900px]:select-text min-[900px]:pt-4"
          >
            {/* The drag handle used to be just this dot -- too small a
                target on mobile (user report). Dragging/tapping anywhere in
                this block (handle + heading + count) now cycles the sheet,
                not just the dot itself. */}
            <span className="mx-auto h-[5px] w-[38px] flex-shrink-0 rounded-full bg-black/[0.18] min-[900px]:hidden" />
            {/* MAP_PANEL_SPEC.md "2.1": the only <h1> on the page,
                server-rendered, above search. */}
            <div className="flex flex-col gap-[3px] min-[900px]:px-1 min-[900px]:py-0.5">
              <h1 className="m-0 text-[18px] font-semibold leading-[1.2] tracking-[-0.02em] text-ink [text-wrap:balance] min-[900px]:text-[22px] min-[900px]:leading-[1.18] min-[900px]:tracking-[-0.025em]">
                {seoH1}
              </h1>
              <span className="flex items-center gap-2 text-[13px] font-semibold text-action-ink [font-variant-numeric:tabular-nums] min-[900px]:text-sm">
                {resultLabel}
                {/* Loading a new mode/filter: next to the count it updates */}
                <Spinner
                  className={`h-3.5 w-3.5 text-action transition-opacity ${isPending ? "opacity-100" : "opacity-0"}`}
                />
              </span>
            </div>
          </motion.div>
          <div className="flex flex-shrink-0 flex-col gap-[10px] border-b border-black/[0.06] px-4 pb-3 pt-[10px] min-[900px]:pt-0">
            {filterContent}
          </div>
          <div ref={listRef} className="flex flex-1 flex-col gap-[2px] overflow-y-auto overscroll-contain p-2 pb-4">
            {resultList}
          </div>
        </motion.div>
      </div>
  );
}

function EmptyState({
  title,
  body,
  clearLabel,
  onClear,
}: {
  title: string;
  body: string;
  clearLabel: string;
  onClear: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-[10px] px-4 py-9 text-center text-muted">
      <div className="text-base font-semibold text-ink">{title}</div>
      <div className="text-sm">{body}</div>
      <button
        type="button"
        onClick={onClear}
        className="rounded-full bg-white px-4 py-2.5 text-sm text-ink shadow-[inset_0_0_0_1px_#d9dee2]"
      >
        {clearLabel}
      </button>
    </div>
  );
}

function ResultCard({
  p,
  mode,
  selected,
  onHover,
  locale,
  verifiedLabel,
  reservationLabel,
  cardRef,
}: {
  p: MapPoint;
  mode: MapMode;
  selected: string | null;
  onHover: (id: string) => void;
  locale: string;
  verifiedLabel: string;
  reservationLabel: string;
  cardRef: (el: HTMLAnchorElement | null) => void;
}) {
  const isSel = p.id === selected;
  // MAP_PANEL_SPEC.md "3": flat rows on the glass, no card borders or
  // shadows -- selection/hover is a background tint, not a border swap.
  const rowBg = isSel ? "rgba(29,35,41,0.06)" : "transparent";
  return (
    <Link
      ref={cardRef}
      href={p.href}
      onMouseEnter={() => onHover(p.id)}
      className={`flex gap-3 rounded-[14px] transition-[background,transform] duration-150 active:scale-[0.98] ${
        mode === "profiles" ? "items-center p-[10px]" : "p-[10px]"
      }`}
      style={{ background: rowBg }}
    >
      {mode === "profiles" ? (
        <ProAvatar
          src={p.imageUrl ?? null}
          alt={p.title}
          fallback={<span className="text-sm">{initialsFor(p.title)}</span>}
          sizes="46px"
          pro={false}
          className="h-[46px] w-[46px]"
        >
          {!p.pro && p.adminBadge && (
            <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-[#dc2626]">
              <IconShield className="h-2.5 w-2.5 text-white" />
            </span>
          )}
        </ProAvatar>
      ) : (
        <div className="relative isolate h-[84px] w-[84px] flex-shrink-0">
          {/* A group: two sheets peeking out below say "several". */}
          {p.groupCount && (
            <>
              <div aria-hidden className="absolute inset-x-3 -bottom-[7px] top-3 -z-10 rounded-xl border border-line bg-white" />
              <div aria-hidden className="absolute inset-x-1.5 -bottom-1 top-1.5 -z-10 rounded-xl border border-line bg-white" />
            </>
          )}
          <div
            style={{
              backgroundImage: p.imageUrl
                ? undefined
                : "repeating-linear-gradient(135deg, #eceee9 0px, #eceee9 8px, #e4e7e1 8px, #e4e7e1 16px)",
            }}
            className="relative h-full w-full overflow-hidden rounded-xl"
          >
            {p.imageUrl && <Image src={p.imageUrl} alt={p.title} fill sizes="84px" className="object-cover" />}
            {p.groupCount && (
              <span className="absolute bottom-1 right-1 rounded-md bg-ink/70 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                +{p.groupCount - 1}
              </span>
            )}
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
        {mode === "profiles" ? (
          <>
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[15px] font-semibold tracking-[-0.005em] text-ink">{p.title}</span>
              {p.pro ? (
                <ProPill />
              ) : (
                <>
                  {p.verified && <VerifiedPill title={verifiedLabel} />}
                </>
              )}
            </div>
            {(p.badge || p.listingCountText) && (
              <span className="truncate text-[13px]">
                {p.badge && <span className="font-medium text-action-ink">{p.badge}</span>}
                {p.badge && p.listingCountText && <span className="text-muted"> · </span>}
                {p.listingCountText && <span className="text-muted">{p.listingCountText}</span>}
              </span>
            )}
            {p.subtitle && <div className="truncate text-[13px] text-muted">{p.subtitle}</div>}
          </>
        ) : (
          <>
            <div className={`flex items-center gap-1.5 text-xs ${p.groupCount ? "font-semibold text-action-ink" : "text-muted"}`}>
              <span className="truncate">{p.badge ?? ""}</span>
              {p.reservation && (
                <span className="flex-shrink-0 rounded-full bg-accent px-2 py-[2px] text-[11px] font-semibold text-white">
                  {reservationLabel}
                </span>
              )}
            </div>
            <div className="line-clamp-2 text-[15px] font-medium leading-[1.3] text-ink">{p.title}</div>
            {p.price && (
              <div className="text-base font-semibold tracking-[-0.01em] text-ink">{p.price}</div>
            )}
            <div className="mt-auto truncate text-xs text-muted">{p.subtitle}</div>
          </>
        )}
        {p.attributes && p.attributes.length > 0 && (
          <div className="mt-0.5">
            <AttributeIconRow attributes={p.attributes} locale={locale} />
          </div>
        )}
      </div>
    </Link>
  );
}
