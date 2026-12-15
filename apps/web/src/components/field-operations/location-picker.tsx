"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  Map as MlMap,
  Marker,
  NavigationControl,
  LngLatBounds,
} from "maplibre-gl";
import MapboxDraw from "@mapbox/mapbox-gl-draw";
import "@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css";
import "maplibre-gl/dist/maplibre-gl.css";
import "./location-picker.css";
import "@/lib/maplibre-worker";

import { apiClient } from "@/lib/api-client";
import { useGeocodingSearch } from "./use-geocoding-search";
import type {
  GeoJSONMultiPolygon,
  GeoJSONPoint,
  LocationValue,
} from "./map-types";

type Mode = "none" | "point" | "area" | "ward";

type PickerWard = {
  id: string;
  name: string;
  code?: string;
};

type Props = {
  campaignId: string;
  wards: PickerWard[];
  initialWardId?: string;
  initialValue?: LocationValue | null;
  onConfirm: (value: LocationValue | null) => void;
  onCancel: () => void;
};

const KENYA_BOUNDS: [[number, number], [number, number]] = [
  [33.9, -4.9],
  [42.0, 5.5],
];

const BASEMAP_STYLE = {
  version: 8 as const,
  sources: {
    osm: {
      type: "raster" as const,
      tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors",
    },
  },
  layers: [{ id: "osm", type: "raster" as const, source: "osm" }],
};

const DRAW_CREATE = "draw.create" as any;
const DRAW_UPDATE = "draw.update" as any;
const DRAW_DELETE = "draw.delete" as any;

const PIN_DEDUPE_PRECISION = 5;

function coordsKey(pt: GeoJSONPoint): string {
  const [lng, lat] = pt.coordinates;
  return `${lng.toFixed(PIN_DEDUPE_PRECISION)}:${lat.toFixed(
    PIN_DEDUPE_PRECISION,
  )}`;
}

function extendBounds(bounds: LngLatBounds, coords: unknown): void {
  if (!Array.isArray(coords)) return;
  if (
    coords.length >= 2 &&
    typeof coords[0] === "number" &&
    typeof coords[1] === "number"
  ) {
    bounds.extend([coords[0], coords[1]]);
    return;
  }
  for (const c of coords) extendBounds(bounds, c);
}

function readInitialPoints(
  initialValue: LocationValue | null | undefined,
): GeoJSONPoint[] {
  if (!initialValue) return [];
  const anyV = initialValue as unknown as {
    point?: GeoJSONPoint | null;
    points?: GeoJSONPoint[] | null;
  };
  if (Array.isArray(anyV.points) && anyV.points.length > 0) {
    return anyV.points;
  }
  if (anyV.point) return [anyV.point];
  return [];
}

function preferReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function isPolygonOrMulti(
  geom: unknown,
): geom is GeoJSONMultiPolygon | { type: "Polygon"; coordinates: number[][][] } {
  if (!geom || typeof geom !== "object") return false;
  const t = (geom as { type?: string }).type;
  return t === "Polygon" || t === "MultiPolygon";
}

/**
 * Normalize a Polygon or MultiPolygon geometry to a MultiPolygon geometry
 * so the draw control and the API payload agree on shape.
 */
function toMultiPolygon(
  geom: GeoJSONMultiPolygon | { type: "Polygon"; coordinates: number[][][] },
): GeoJSONMultiPolygon {
  if (geom.type === "MultiPolygon") return geom;
  return { type: "MultiPolygon", coordinates: [geom.coordinates] };
}

export function LocationPicker({
  campaignId,
  wards,
  initialWardId,
  initialValue,
  onConfirm,
  onCancel,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const drawRef = useRef<MapboxDraw | null>(null);
  // Whether the draw control currently holds a feature we placed there
  // (via `draw.set` or via user drawing). Used to decide when we need to
  // call `draw.set` vs `draw.deleteAll` and to avoid resetting the mode.
  const drawHasFeatureRef = useRef(false);

  const initialPoints = useMemo(
    () => readInitialPoints(initialValue),
    [initialValue],
  );

  const [mode, setMode] = useState<Mode>(() => {
    if (initialValue?.area) return "area";
    if (initialPoints.length > 0) return "point";
    if (initialWardId) return "ward";
    return "none";
  });

  const modeRef = useRef<Mode>(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const [wardId, setWardId] = useState(initialWardId ?? "");
  const [points, setPoints] = useState<GeoJSONPoint[]>(initialPoints);
  const [area, setArea] = useState<GeoJSONMultiPolygon | null>(() => {
    if (!initialValue?.area) return null;
    return isPolygonOrMulti(initialValue.area)
      ? toMultiPolygon(initialValue.area as any)
      : (initialValue.area as GeoJSONMultiPolygon);
  });

  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState("");
  const [mounted, setMounted] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hoveredPointIndex, setHoveredPointIndex] = useState<number | null>(
    null,
  );
  const [liveMessage, setLiveMessage] = useState("");

  useEffect(() => {
    setMounted(true);
  }, []);

  const reducedMotion = useMemo(preferReducedMotion, []);

  const geocoding = useGeocodingSearch();

  const initialBounds = useMemo(() => {
    const b = new LngLatBounds();

    for (const p of initialPoints) b.extend(p.coordinates);

    if (initialValue?.area) {
      const geom = initialValue.area as any;
      if (geom.type === "Polygon") {
        for (const ring of geom.coordinates) extendBounds(b, ring);
      } else if (geom.type === "MultiPolygon") {
        for (const poly of geom.coordinates) {
          for (const ring of poly) extendBounds(b, ring);
        }
      }
    }

    if (b.isEmpty()) return KENYA_BOUNDS;
    return b;
  }, [initialPoints, initialValue?.area]);

  // Announce changes for screen readers
  useEffect(() => {
    if (mode === "point") {
      setLiveMessage(
        points.length === 0
          ? "No pins yet. Click the map to add one."
          : `${points.length} ${points.length === 1 ? "pin" : "pins"} placed.`,
      );
    } else if (mode === "area") {
      setLiveMessage(
        area ? "Area drawn." : "Draw mode. Click the map to start drawing.",
      );
    } else if (mode === "ward") {
      setLiveMessage(wardId ? "Whole ward selected." : "Select a ward.");
    } else {
      setLiveMessage("");
    }
  }, [mode, points.length, area, wardId]);

  // Escape: cancel drawing first, then close modal.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (modeRef.current === "area" && isDrawing) {
        setIsDrawing(false);
        try {
          drawRef.current?.changeMode("simple_select");
        } catch {
          /* noop */
        }
        return;
      }
      onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel, isDrawing]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // ── Init map ────────────────────────────────────────────────
  useEffect(() => {
    if (!mounted) return;
    if (!containerRef.current) return;
    let cancelled = false;

    const map = new MlMap({
      container: containerRef.current,
      style: BASEMAP_STYLE,
      bounds: initialBounds,
      fitBoundsOptions: { padding: 40, duration: reducedMotion ? 0 : 600 },
      maxZoom: 12,
    });

    map.addControl(new NavigationControl(), "top-right");

    map.on("error", (e) => {
      if (!cancelled) {
        console.error("[LocationPicker]", e.error);
        setMapError(e.error?.message ?? "Map failed to load.");
      }
    });

    map.on("load", () => {
      if (cancelled) return;

      const draw = new MapboxDraw({
        displayControlsDefault: false,
        controls: {},
        defaultMode: "simple_select",
        styles: [
          {
            id: "gl-draw-polygon-fill",
            type: "fill",
            filter: ["all", ["==", "$type", "Polygon"]],
            paint: { "fill-color": "#286347", "fill-opacity": 0.08 },
          },
          {
            id: "gl-draw-polygon-stroke-active",
            type: "line",
            filter: ["all", ["==", "$type", "Polygon"]],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#1d4b37", "line-width": 2.5 },
          },
          {
            id: "gl-draw-polygon-and-line-vertex-active",
            type: "circle",
            filter: [
              "all",
              ["==", "meta", "vertex"],
              ["==", "$type", "Point"],
            ],
            paint: {
              "circle-radius": 5,
              "circle-color": "#fff",
              "circle-stroke-color": "#1d4b37",
              "circle-stroke-width": 2,
            },
          },
          {
            id: "gl-draw-polygon-midpoint",
            type: "circle",
            filter: [
              "all",
              ["==", "$type", "Point"],
              ["==", "meta", "midpoint"],
            ],
            paint: { "circle-radius": 3, "circle-color": "#348456" },
          },
        ],
      });
      map.addControl(draw, "top-left");
      drawRef.current = draw;

      map.on(DRAW_CREATE, (e: any) => {
        if (e.features.length > 0) {
          const geom = e.features[0].geometry;
          if (isPolygonOrMulti(geom)) {
            setArea(toMultiPolygon(geom));
            drawHasFeatureRef.current = true;
            setIsDrawing(false);
            requestAnimationFrame(() => {
              try {
                draw.changeMode("simple_select");
              } catch {
                /* noop */
              }
            });
          }
        }
      });

      map.on(DRAW_UPDATE, (e: any) => {
        if (e.features.length > 0) {
          const geom = e.features[0].geometry;
          if (isPolygonOrMulti(geom)) {
            setArea(toMultiPolygon(geom));
            drawHasFeatureRef.current = true;
          }
        }
      });

      map.on(DRAW_DELETE, () => {
        setArea(null);
        drawHasFeatureRef.current = false;
      });

      // Track whether the user is actively drawing — used for Escape and
      // the "Finish drawing" button.
      const originalChangeMode = (draw as any).changeMode?.bind(draw);
      if (originalChangeMode) {
        (draw as any).changeMode = (modeName: string, ...args: any[]) => {
          if (modeName === "draw_polygon") setIsDrawing(true);
          else setIsDrawing(false);
          return originalChangeMode(modeName, ...args);
        };
      }

      setMapReady(true);

      requestAnimationFrame(() => {
        map.resize();
      });
    });

    // Point mode: click appends a new pin
    map.on("click", (e) => {
      if (modeRef.current !== "point") return;
      const { lng, lat } = e.lngLat;
      const newPoint: GeoJSONPoint = {
        type: "Point",
        coordinates: [lng, lat],
      };

      setPoints((prev) => {
        const key = coordsKey(newPoint);
        if (prev.some((p) => coordsKey(p) === key)) return prev;
        return [...prev, newPoint];
      });

      if (map.getZoom() < 8) {
        map.flyTo({
          center: [lng, lat],
          zoom: 13,
          essential: true,
          duration: reducedMotion ? 0 : 500,
        });
      }
    });

    mapRef.current = map;

    return () => {
      cancelled = true;
      map.remove();
      mapRef.current = null;
      markersRef.current = [];
      drawRef.current = null;
      drawHasFeatureRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted]);

  // ── Resize observer so the map fills its flex container ─────
  useEffect(() => {
    if (!mapReady || !containerRef.current) return;
    const el = containerRef.current;
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => {
      mapRef.current?.resize();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [mapReady]);

  // ── Sync markers for points ─────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    for (const m of markersRef.current) m.remove();
    markersRef.current = [];

    if (mode === "point") {
      points.forEach((p, idx) => {
        const el = document.createElement("div");
        el.className = "location-picker-pin";
        if (hoveredPointIndex === idx) el.classList.add("hovered");
        el.textContent = String(idx + 1);
        const marker = new Marker({ element: el })
          .setLngLat(p.coordinates)
          .addTo(map);
        markersRef.current.push(marker);
      });
    }
  }, [points, mode, mapReady, hoveredPointIndex]);

  // ── Single effect: arm draw tool / sync saved area ──────────
  useEffect(() => {
    const draw = drawRef.current;
    if (!draw || !mapReady) return;

    if (mode !== "area") {
      if (drawHasFeatureRef.current) {
        draw.deleteAll();
        drawHasFeatureRef.current = false;
      }
      try {
        const currentMode = (draw as any).getMode?.();
        if (currentMode !== "simple_select") {
          draw.changeMode("simple_select");
        }
      } catch {
        /* noop */
      }
      return;
    }

    if (area) {
      const fc = {
        type: "FeatureCollection" as const,
        features: [
          {
            type: "Feature" as const,
            properties: {},
            geometry: area,
          },
        ],
      };
      const current = draw.getAll();
      const alreadyHas =
        current.features.length === 1 &&
        JSON.stringify(current.features[0].geometry) === JSON.stringify(area);
      if (!alreadyHas) {
        draw.set(fc);
        drawHasFeatureRef.current = true;
      }
      try {
        draw.changeMode("simple_select");
      } catch {
        /* noop */
      }
    } else {
      if (drawHasFeatureRef.current) {
        draw.deleteAll();
        drawHasFeatureRef.current = false;
      }
      try {
        const currentMode = (draw as any).getMode?.();
        if (currentMode !== "draw_polygon") {
          draw.changeMode("draw_polygon");
        }
      } catch {
        /* noop */
      }
    }
  }, [mode, area, mapReady]);

  // ── Ward selection → zoom to fit its boundary ───────────────
  useEffect(() => {
    if (!wardId) return;
    const map = mapRef.current;
    if (!map) return;
    const mapInstance = map;

    let cancelled = false;

    async function fitToWard() {
      try {
        const res = await apiClient(`/geography/wards/${wardId}/boundary`);
        if (!res.ok) return;
        const feature = await res.json();
        if (cancelled) return;

        const geom = feature.geometry ?? feature;
        const bounds = new LngLatBounds();

        if (geom.type === "Polygon") {
          for (const ring of geom.coordinates) extendBounds(bounds, ring);
        } else if (geom.type === "MultiPolygon") {
          for (const poly of geom.coordinates) {
            for (const ring of poly) extendBounds(bounds, ring);
          }
        }

        if (!bounds.isEmpty()) {
          mapInstance.fitBounds(bounds, {
            padding: 60,
            maxZoom: 14,
            duration: reducedMotion ? 0 : 700,
          });
        }
      } catch {
        /* silent */
      }
    }

    void fitToWard();
    return () => {
      cancelled = true;
    };
  }, [wardId, reducedMotion]);

  // ── Mode change reset ──────────────────────────────────────
  const setModeAndReset = useCallback((next: Mode) => {
    setMode(next);
    if (next === "none") {
      setPoints([]);
      setArea(null);
    } else if (next === "point") {
      setArea(null);
      // Keep existing points
    } else if (next === "area") {
      setPoints([]);
      setArea(null);
    } else if (next === "ward") {
      setPoints([]);
      // Ward mode uses the ward's boundary — clear any drawn area
      setArea(null);
    }
  }, []);

  // ── Search result click — adds a pin ───────────────────────
  const handleResultClick = useCallback(
    (result: {
      lat: number;
      lng: number;
      boundingBox?: [number, number, number, number];
    }) => {
      const map = mapRef.current;
      if (!map) return;

      const newPoint: GeoJSONPoint = {
        type: "Point",
        coordinates: [result.lng, result.lat],
      };

      setPoints((prev) => {
        const key = coordsKey(newPoint);
        if (prev.some((p) => coordsKey(p) === key)) return prev;
        return [...prev, newPoint];
      });
      setMode("point");

      if (result.boundingBox) {
        const [south, north, west, east] = result.boundingBox;
        map.fitBounds(
          [
            [west, south],
            [east, north],
          ],
          { padding: 40, maxZoom: 15, duration: reducedMotion ? 0 : 700 },
        );
      } else {
        map.flyTo({
          center: [result.lng, result.lat],
          zoom: 15,
          essential: true,
          duration: reducedMotion ? 0 : 500,
        });
      }
    },
    [reducedMotion],
  );

  const removePoint = useCallback((index: number) => {
    setPoints((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const clearPoints = useCallback(() => setPoints([]), []);

  const clearArea = useCallback(() => {
    setArea(null);
    drawHasFeatureRef.current = false;
    try {
      drawRef.current?.deleteAll();
      drawRef.current?.changeMode("draw_polygon");
    } catch {
      /* noop */
    }
  }, []);

  const finishDrawing = useCallback(() => {
    try {
      drawRef.current?.changeMode("simple_select");
    } catch {
      /* noop */
    }
    setIsDrawing(false);
  }, []);

  const handleWardMode = useCallback(() => {
    setMode("ward");
    setPoints([]);
    setArea(null);
  }, []);

  const handleConfirm = useCallback(() => {
    if (mode === "none") {
      onConfirm(null);
      return;
    }

    const value: LocationValue = {};
    if (wardId) value.wardId = wardId;
    if (mode === "point" && points.length > 0) {
      (value as unknown as { points: GeoJSONPoint[] }).points = points;
    }
    if ((mode === "area" || mode === "ward") && area) value.area = area;
    onConfirm(value);
  }, [mode, wardId, points, area, onConfirm]);

  const hasValue =
    (mode === "point" && points.length > 0) ||
    ((mode === "area" || mode === "ward") && area);

  const confirmDisabled = mode !== "none" && !hasValue;

  const confirmLabel = useMemo(() => {
    if (mode === "none") return "Clear location";
    if (mode === "point" && points.length > 1) {
      return `Confirm ${points.length} pins`;
    }
    if (mode === "ward" && !area) return "Select a ward";
    return "Confirm location";
  }, [mode, points.length, area]);

  if (!mounted || typeof document === "undefined") return null;

  const content = (
    <div
      className="location-picker-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Set location"
      onClick={onCancel}
    >
      <div
        className="location-picker"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="location-picker-header">
          <div className="location-picker-header-text">
            <span className="location-picker-kicker">LOCATION</span>
            <h2>Set location</h2>
            <p>
              Drop one or more pins anywhere in the country, draw an area, or
              select a ward to bind the location.
            </p>
          </div>
          <button
            type="button"
            className="location-picker-close"
            onClick={onCancel}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        <div className="location-picker-body">
          <div className="location-picker-controls">
            <div className="form-row">
              <label htmlFor="loc-search">Search places</label>
              <input
                id="loc-search"
                type="search"
                placeholder="Search Nairobi, Kangemi, Mombasa, ..."
                value={geocoding.query}
                onChange={(e) => geocoding.setQuery(e.target.value)}
              />
              {geocoding.loading && (
                <span className="location-picker-hint">Searching…</span>
              )}
              {geocoding.results.length > 0 && (
                <ul className="location-search-results">
                  {geocoding.results.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => handleResultClick(r)}
                      >
                        <strong>{r.name.split(",")[0]}</strong>
                        <span>{r.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="form-row">
              <label>Location mode</label>
              <div className="segmented" role="tablist">
                {(
                  [
                    ["none", "No location"],
                    ["point", "Points"],
                    ["area", "Draw area"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={mode === key}
                    className={`segmented-item ${
                      mode === key ? "active" : ""
                    }`}
                    onClick={() => setModeAndReset(key)}
                  >
                    {label}
                  </button>
                ))}
                {wards.length > 0 && (
                  <button
                    type="button"
                    role="tab"
                    aria-selected={mode === "ward"}
                    className={`segmented-item ${
                      mode === "ward" ? "active" : ""
                    }`}
                    onClick={handleWardMode}
                  >
                    Whole ward
                  </button>
                )}
              </div>
            </div>

            {wards.length > 0 && (
              <div className="form-row">
                <label htmlFor="loc-ward">Bind to ward (optional)</label>
                <select
                  id="loc-ward"
                  value={wardId}
                  onChange={(e) => setWardId(e.target.value)}
                >
                  <option value="">— No ward binding —</option>
                  {wards.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {mode === "area" && mapReady && !area && (
              <div className="location-picker-draw-controls">
                <p className="location-picker-hint">
                  Click on the map to start drawing. Click each corner.
                  Double-click to finish.
                </p>
                {isDrawing && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={finishDrawing}
                  >
                    Finish drawing
                  </button>
                )}
              </div>
            )}

            {mode === "point" && mapReady && points.length === 0 && (
              <p className="location-picker-hint">
                Click anywhere on the map to drop a pin. Add as many as you
                need. Use the search to jump to a place and add a pin there.
              </p>
            )}

            {mode === "point" && points.length > 0 && (
              <div className="location-picker-points">
                <div className="location-picker-points-heading">
                  <span>
                    {points.length}{" "}
                    {points.length === 1 ? "pin" : "pins"}
                  </span>
                  <button
                    type="button"
                    className="location-picker-points-clear"
                    onClick={clearPoints}
                  >
                    Clear all
                  </button>
                </div>
                <ul className="location-picker-points-list">
                  {points.map((p, i) => (
                    <li
                      key={`${p.coordinates[0]}-${p.coordinates[1]}-${i}`}
                      className={`location-picker-points-item ${
                        hoveredPointIndex === i ? "hovered" : ""
                      }`}
                      onMouseEnter={() => setHoveredPointIndex(i)}
                      onMouseLeave={() => setHoveredPointIndex(null)}
                    >
                      <span className="location-picker-points-index">
                        {i + 1}
                      </span>
                      <span className="location-picker-points-coords">
                        {p.coordinates[1].toFixed(5)},{" "}
                        {p.coordinates[0].toFixed(5)}
                      </span>
                      <button
                        type="button"
                        className="location-picker-points-remove"
                        onClick={() => removePoint(i)}
                        aria-label={`Remove pin ${i + 1}`}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {area && mode === "area" && (
              <div className="location-picker-area-actions">
                <p className="location-picker-hint">
                  Area drawn — {area.coordinates[0][0].length} vertices.
                </p>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={clearArea}
                >
                  Redraw area
                </button>
              </div>
            )}

            {mode === "ward" && !wardId && wards.length > 0 && (
              <p className="location-picker-hint">
                Choose a ward below to bind the location to that ward.
              </p>
            )}

            <div aria-live="polite" className="sr-only">
              {liveMessage}
            </div>
          </div>

          <div className="location-picker-map-wrapper">
            <div ref={containerRef} className="location-picker-map" />
            {!mapReady && !mapError && (
              <div className="location-picker-loading">
                <span className="loading-spinner" />
                <p>Loading map…</p>
              </div>
            )}
            {mapError && (
              <div className="location-picker-error">
                <p>{mapError}</p>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => window.location.reload()}
                >
                  Retry
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="location-picker-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleConfirm}
            disabled={confirmDisabled}
            title={
              confirmDisabled
                ? mode === "point"
                  ? "Add at least one pin first"
                  : mode === "ward"
                    ? "Select a ward first"
                    : "Draw an area first"
                : undefined
            }
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(content, document.body);
}
