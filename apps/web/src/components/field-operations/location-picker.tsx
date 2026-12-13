"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Map as MlMap,
  Marker,
  NavigationControl,
  LngLatBounds,
  setWorkerUrl,
} from "maplibre-gl";
import MapboxDraw from "@mapbox/mapbox-gl-draw";
import "@mapbox/mapbox-gl-draw/dist/mapbox-gl-draw.css";
import "maplibre-gl/dist/maplibre-gl.css";

import { useGeocodingSearch } from "./use-geocoding-search";
import type {
  GeoJSONMultiPolygon,
  GeoJSONPoint,
  LocationValue,
  MapWard,
} from "./map-types";
import "./location-picker.css";

setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

type Mode = "none" | "point" | "area" | "ward";

type Props = {
  campaignId: string;
  wards: MapWard[];
  initialWardId?: string;
  initialValue?: LocationValue | null;
  onConfirm: (value: LocationValue | null) => void;
  onCancel: () => void;
};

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

function wardsBounds(wards: MapWard[]): LngLatBounds | null {
  const b = new LngLatBounds();
  for (const ward of wards) {
    if (!ward.boundary) continue;
    for (const poly of ward.boundary.coordinates) {
      for (const ring of poly) {
        for (const [lng, lat] of ring) {
          b.extend([lng, lat]);
        }
      }
    }
  }
  return b.isEmpty() ? null : b;
}

// MapboxDraw fires custom events that aren't part of MapLibre's MapEventType.
// Cast the event name to `any` at registration sites to satisfy TypeScript.
const DRAW_CREATE = "draw.create" as any;
const DRAW_UPDATE = "draw.update" as any;
const DRAW_DELETE = "draw.delete" as any;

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
  const markerRef = useRef<Marker | null>(null);
  const drawRef = useRef<MapboxDraw | null>(null);

  const [mode, setMode] = useState<Mode>(() => {
    if (initialValue?.area) return "area";
    if (initialValue?.point) return "point";
    if (initialWardId) return "ward";
    return "none";
  });
  const [wardId, setWardId] = useState(initialWardId ?? "");
  const [point, setPoint] = useState<GeoJSONPoint | null>(
    initialValue?.point ?? null,
  );
  const [area, setArea] = useState<GeoJSONMultiPolygon | null>(
    initialValue?.area ?? null,
  );
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState("");

  const geocoding = useGeocodingSearch();

  // Compute bounds
  const bounds = useMemo(() => wardsBounds(wards), [wards]);

  // Initial map setup
  useEffect(() => {
    if (!containerRef.current) return;

    let cancelled = false;

    const map = new MlMap({
      container: containerRef.current,
      style: BASEMAP_STYLE,
      bounds: bounds ?? undefined,
      fitBoundsOptions: { padding: 40 },
      center: bounds ? undefined : [36.8219, -1.2921],
      zoom: bounds ? undefined : 6,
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

      // Draw ward polygons as a reference layer
      const features = wards
        .filter((w) => w.boundary)
        .map((w) => ({
          type: "Feature" as const,
          properties: { name: w.name, wardId: w.id },
          geometry: w.boundary!,
        }));

      map.addSource("wards", {
        type: "geojson",
        data: { type: "FeatureCollection", features },
      });

      map.addLayer({
        id: "wards-fill",
        type: "fill",
        source: "wards",
        paint: {
          "fill-color": "rgba(40, 99, 71, 0.08)",
          "fill-opacity": 1,
        },
      });

      map.addLayer({
        id: "wards-outline",
        type: "line",
        source: "wards",
        paint: { "line-color": "#286347", "line-width": 1.5 },
      });

      // Init draw
      const draw = new MapboxDraw({
        displayControlsDefault: false,
        controls: {},
        defaultMode: "simple_select",
      });
      map.addControl(draw, "top-left");
      drawRef.current = draw;

      setMapReady(true);
    });

    map.on("click", (e) => {
      // Only handle click in point mode
      if (mode !== "point") return;
      const { lng, lat } = e.lngLat;
      setPoint({ type: "Point", coordinates: [lng, lat] });
    });

    mapRef.current = map;

    return () => {
      cancelled = true;
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      drawRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // mount once

  // Sync marker for point
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    if (markerRef.current) {
      markerRef.current.remove();
      markerRef.current = null;
    }

    if (point && mode === "point") {
      markerRef.current = new Marker({ color: "#1d4b37" })
        .setLngLat(point.coordinates)
        .addTo(map);
    }
  }, [point, mode, mapReady]);

  // Sync draw area
  useEffect(() => {
    const map = mapRef.current;
    const draw = drawRef.current;
    if (!map || !draw || !mapReady) return;

    if (mode !== "area") {
      draw.deleteAll();
      return;
    }

    draw.deleteAll();
    if (area) {
      draw.add({
        type: "Feature",
        properties: {},
        geometry: area,
      });
    }
  }, [area, mode, mapReady]);

  // Listen to draw.create / draw.update / draw.delete
  useEffect(() => {
    const map = mapRef.current;
    const draw = drawRef.current;
    if (!map || !draw || !mapReady) return;

    const handleCreated = (e: { features: Array<{ geometry: GeoJSONMultiPolygon }> }) => {
      if (e.features.length > 0) {
        setArea(e.features[0].geometry);
      }
    };

    const handleUpdated = (e: { features: Array<{ geometry: GeoJSONMultiPolygon }> }) => {
      if (e.features.length > 0) {
        setArea(e.features[0].geometry);
      }
    };

    const handleDeleted = () => {
      setArea(null);
    };

    map.on(DRAW_CREATE, handleCreated);
    map.on(DRAW_UPDATE, handleUpdated);
    map.on(DRAW_DELETE, handleDeleted);

    return () => {
      map.off(DRAW_CREATE, handleCreated);
      map.off(DRAW_UPDATE, handleUpdated);
      map.off(DRAW_DELETE, handleDeleted);
    };
  }, [mapReady]);

  // Handle mode changes
  const setModeAndReset = useCallback((next: Mode) => {
    setMode(next);
    if (next === "none") {
      setPoint(null);
      setArea(null);
    } else if (next === "point") {
      setArea(null);
    } else if (next === "area") {
      setPoint(null);
    }
  }, []);

  // Handle search result click
  const handleResultClick = useCallback(
    (lat: number, lng: number) => {
      const map = mapRef.current;
      if (!map) return;

      setPoint({ type: "Point", coordinates: [lng, lat] });
      setMode("point");
      map.flyTo({ center: [lng, lat], zoom: 15, essential: true });
    },
    [],
  );

  // Use ward boundary as area
  const handleWardMode = useCallback(() => {
    setMode("ward");
    setPoint(null);
    const ward = wards.find((w) => w.id === wardId);
    if (ward?.boundary) {
      setArea(ward.boundary);
    } else {
      setArea(null);
    }
  }, [wardId, wards]);

  // Recompute ward area whenever wardId changes in ward mode
  useEffect(() => {
    if (mode !== "ward") return;
    const ward = wards.find((w) => w.id === wardId);
    setArea(ward?.boundary ?? null);
  }, [wardId, mode, wards]);

  // Confirm — build the LocationValue
  const handleConfirm = useCallback(() => {
    if (mode === "none") {
      onConfirm(null);
      return;
    }

    const value: LocationValue = {};
    if (wardId) value.wardId = wardId;
    if (mode === "point" && point) value.point = point;
    if ((mode === "area" || mode === "ward") && area) value.area = area;
    onConfirm(value);
  }, [mode, wardId, point, area, onConfirm]);

  const hasValue =
    (mode === "point" && point) ||
    ((mode === "area" || mode === "ward") && area);

  return (
    <div className="location-picker-overlay" role="dialog" aria-modal="true">
      <div className="location-picker">
        <div className="location-picker-header">
          <h2>Set location</h2>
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
              <label htmlFor="loc-ward">Target ward</label>
              <select
                id="loc-ward"
                value={wardId}
                onChange={(e) => setWardId(e.target.value)}
              >
                <option value="">— Select a ward —</option>
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-row">
              <label>Location mode</label>
              <div className="segmented">
                {(
                  [
                    ["none", "No location"],
                    ["point", "Point"],
                    ["area", "Draw area"],
                    ["ward", "Whole ward"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`segmented-item ${mode === key ? "active" : ""}`}
                    onClick={() =>
                      key === "ward" ? handleWardMode() : setModeAndReset(key)
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-row">
              <label htmlFor="loc-search">Search places</label>
              <input
                id="loc-search"
                type="search"
                placeholder="Search Nairobi, Kangemi, ..."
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
                        onClick={() => handleResultClick(r.lat, r.lng)}
                      >
                        <strong>{r.name.split(",")[0]}</strong>
                        <span>{r.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {mode === "area" && mapReady && (
              <p className="location-picker-hint">
                Click on the map to start drawing. Click each corner. Double-click
                to finish.
              </p>
            )}

            {mode === "point" && mapReady && !point && (
              <p className="location-picker-hint">
                Click on the map to drop a pin, or search above.
              </p>
            )}

            {point && mode === "point" && (
              <p className="location-picker-hint">
                Pin: {point.coordinates[1].toFixed(5)},{" "}
                {point.coordinates[0].toFixed(5)}
              </p>
            )}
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
              <div className="location-picker-error">{mapError}</div>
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
            disabled={mode !== "none" && !hasValue}
          >
            {mode === "none" ? "Clear location" : "Confirm location"}
          </button>
        </div>
      </div>
    </div>
  );
}