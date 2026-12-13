"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Map as MlMap,
  Popup,
  LngLatBounds,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { MapData, MapWard } from "./map-types";

setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

type Props = { data: MapData };

type LayerVisibility = {
  wards: boolean;
  pollingCentres: boolean;
  taskPins: boolean;
  activityPins: boolean;
  taskAreas: boolean;
  activityAreas: boolean;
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

function computeBounds(wards: MapWard[]): LngLatBounds | null {
  const b = new LngLatBounds();
  for (const w of wards) {
    if (!w.boundary) continue;
    for (const poly of w.boundary.coordinates) {
      for (const ring of poly) {
        for (const [lng, lat] of ring) b.extend([lng, lat]);
      }
    }
  }
  return b.isEmpty() ? null : b;
}

export function MapView({ data }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const [selectedWard, setSelectedWard] = useState<MapWard | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [mapError, setMapError] = useState("");
  const [visibility, setVisibility] = useState<LayerVisibility>({
    wards: true,
    pollingCentres: true,
    taskPins: true,
    activityPins: true,
    taskAreas: true,
    activityAreas: true,
  });

  const initialBounds = useMemo(() => computeBounds(data.wards), []);

  useEffect(() => {
    if (!containerRef.current) return;

    let cancelled = false;

    const map = new MlMap({
      container: containerRef.current,
      style: BASEMAP_STYLE,
      bounds: initialBounds ?? undefined,
      fitBoundsOptions: { padding: 40 },
      center: initialBounds ? undefined : [36.8219, -1.2921],
      zoom: initialBounds ? undefined : 6,
    });

    map.addControl(new NavigationControl(), "top-right");
    map.addControl(new ScaleControl(), "bottom-left");

    map.on("error", (e) => {
      if (!cancelled) {
        console.error("[MapLibre]", e.error);
        setMapError(e.error?.message ?? "Map failed to load.");
      }
    });

    map.on("load", () => {
      if (cancelled) return;

      // ─── Ward polygons ────────────────────────────────────────
      map.addSource("wards", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: data.wards
            .filter((w) => w.boundary)
            .map((w) => ({
              type: "Feature",
              properties: {
                id: w.id,
                name: w.name,
                personnelCount: w.personnelCount,
                activityCount: w.activityCount,
                taskCount: w.taskCount,
                voters: w.registeredVoters ?? 0,
              },
              geometry: w.boundary!,
            })),
        },
      });

      map.addLayer({
        id: "wards-fill",
        type: "fill",
        source: "wards",
        paint: {
          "fill-color": [
            "case",
            ["==", ["get", "taskCount"], 0],
            "rgba(40, 99, 71, 0.08)",
            "rgba(40, 99, 71, 0.22)",
          ],
          "fill-opacity": 1,
        },
      });

      map.addLayer({
        id: "wards-outline",
        type: "line",
        source: "wards",
        paint: { "line-color": "#1d4b37", "line-width": 2 },
      });

      // ─── Polling centres ──────────────────────────────────────
      map.addSource("centres", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: data.wards.flatMap((w) =>
            w.pollingCentres
              .filter((c) => c.location)
              .map((c) => ({
                type: "Feature",
                properties: {
                  name: c.name,
                  code: c.code,
                  wardName: w.name,
                  activityCount: c.activityCount,
                  taskCount: c.taskCount,
                  voters: w.registeredVoters ?? 0,
                },
                geometry: c.location!,
              })),
          ),
        },
      });

      map.addLayer({
        id: "centres-circles",
        type: "circle",
        source: "centres",
        paint: {
          "circle-radius": 6,
          "circle-color": "#cbd8ce",
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2,
        },
      });

      // ─── Task areas ───────────────────────────────────────────
      map.addSource("task-areas", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: data.locatedTasks
            .filter((t) => t.area)
            .map((t) => ({
              type: "Feature",
              properties: { id: t.id, title: t.title, status: t.status },
              geometry: t.area!,
            })),
        },
      });

      map.addLayer({
        id: "task-areas-fill",
        type: "fill",
        source: "task-areas",
        paint: {
          "fill-color": "rgba(52, 132, 86, 0.22)",
          "fill-opacity": 1,
        },
      });

      map.addLayer({
        id: "task-areas-outline",
        type: "line",
        source: "task-areas",
        paint: { "line-color": "#348456", "line-width": 2, "line-dasharray": [2, 1] },
      });

      // ─── Activity areas ───────────────────────────────────────
      map.addSource("activity-areas", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: data.locatedActivities
            .filter((a) => a.area)
            .map((a) => ({
              type: "Feature",
              properties: { id: a.id, title: a.title, status: a.status },
              geometry: a.area!,
            })),
        },
      });

      map.addLayer({
        id: "activity-areas-fill",
        type: "fill",
        source: "activity-areas",
        paint: {
          "fill-color": "rgba(3, 105, 161, 0.18)",
          "fill-opacity": 1,
        },
      });

      map.addLayer({
        id: "activity-areas-outline",
        type: "line",
        source: "activity-areas",
        paint: { "line-color": "#0369a1", "line-width": 2, "line-dasharray": [2, 1] },
      });

      // ─── Task pins ────────────────────────────────────────────
      map.addSource("task-pins", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: data.locatedTasks
            .filter((t) => t.point)
            .map((t) => ({
              type: "Feature",
              properties: { id: t.id, title: t.title, status: t.status, wardName: t.wardName },
              geometry: t.point!,
            })),
        },
      });

      map.addLayer({
        id: "task-pins-circle",
        type: "circle",
        source: "task-pins",
        paint: {
          "circle-radius": 8,
          "circle-color": "#348456",
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2,
        },
      });

      // ─── Activity pins ────────────────────────────────────────
      map.addSource("activity-pins", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: data.locatedActivities
            .filter((a) => a.point)
            .map((a) => ({
              type: "Feature",
              properties: { id: a.id, title: a.title, status: a.status, wardName: a.wardName },
              geometry: a.point!,
            })),
        },
      });

      map.addLayer({
        id: "activity-pins-circle",
        type: "circle",
        source: "activity-pins",
        paint: {
          "circle-radius": 8,
          "circle-color": "#0369a1",
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2,
        },
      });

      // ─── Click handlers ───────────────────────────────────────
      map.on("click", "wards-fill", (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const ward = data.wards.find((w) => w.id === f.properties?.id);
        if (ward) setSelectedWard(ward);
      });

      const showPopup = (
        title: string,
        subtitle: string,
        e: { lngLat: { lng: number; lat: number } },
      ) => {
        new Popup()
          .setLngLat(e.lngLat)
          .setHTML(
            `<div style="font-family:Inter,sans-serif;padding:6px 4px;">
              <div style="font-size:10px;letter-spacing:.06em;color:#748078;text-transform:uppercase;">${subtitle}</div>
              <div style="font-size:14px;font-weight:700;color:#192a22;margin-top:4px;">${title}</div>
            </div>`,
          )
          .addTo(map);
      };

      map.on("click", "task-pins-circle", (e) => {
        const f = e.features?.[0];
        if (!f) return;
        showPopup(
          f.properties?.title ?? "Task",
          `Task · ${f.properties?.status ?? ""} · ${f.properties?.wardName ?? ""}`,
          e,
        );
      });

      map.on("click", "activity-pins-circle", (e) => {
        const f = e.features?.[0];
        if (!f) return;
        showPopup(
          f.properties?.title ?? "Activity",
          `Activity · ${f.properties?.status ?? ""} · ${f.properties?.wardName ?? ""}`,
          e,
        );
      });

      for (const layer of ["wards-fill", "task-pins-circle", "activity-pins-circle", "centres-circles"]) {
        map.on("mouseenter", layer, () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", layer, () => {
          map.getCanvas().style.cursor = "";
        });
      }

      setMapReady(true);
    });

    mapRef.current = map;

    return () => {
      cancelled = true;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const set = (id: string, visible: boolean) => {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
      }
    };
    set("wards-fill", visibility.wards);
    set("wards-outline", visibility.wards);
    set("centres-circles", visibility.pollingCentres);
    set("task-pins-circle", visibility.taskPins);
    set("activity-pins-circle", visibility.activityPins);
    set("task-areas-fill", visibility.taskAreas);
    set("task-areas-outline", visibility.taskAreas);
    set("activity-areas-fill", visibility.activityAreas);
    set("activity-areas-outline", visibility.activityAreas);
  }, [visibility, mapReady]);

  const totals = useMemo(() => {
    let activePersonnel = 0;
    let personnel = 0;
    let activities = 0;
    let tasks = 0;
    for (const w of data.wards) {
      personnel += w.personnelCount;
      activePersonnel += w.activePersonnelCount;
      activities += w.activityCount;
      tasks += w.taskCount;
    }
    return { personnel, activePersonnel, activities, tasks };
  }, [data.wards]);

  return (
    <section className="field-map-workspace">
      <div className="field-map-toolbar">
        <div className="field-map-stat-strip">
          <span><strong>{data.wards.length}</strong> wards</span>
          <span><strong>{totals.personnel}</strong> personnel</span>
          <span><strong>{totals.activities}</strong> activities</span>
          <span><strong>{totals.tasks}</strong> tasks</span>
          <span><strong>{data.locatedTasks.length}</strong> located tasks</span>
          <span><strong>{data.locatedActivities.length}</strong> located activities</span>
          {data.unplaced.activities + data.unplaced.tasks > 0 && (
            <span className="field-map-unplaced">
              {data.unplaced.activities + data.unplaced.tasks} unplaced
            </span>
          )}
        </div>

        <div className="field-map-layer-toggles">
          {(
            [
              ["wards", "Wards"],
              ["pollingCentres", "Polling centres"],
              ["taskPins", "Task pins"],
              ["activityPins", "Activity pins"],
              ["taskAreas", "Task areas"],
              ["activityAreas", "Activity areas"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="field-map-toggle">
              <input
                type="checkbox"
                checked={visibility[key]}
                onChange={(e) =>
                  setVisibility({ ...visibility, [key]: e.target.checked })
                }
              />
              {label}
            </label>
          ))}
        </div>
      </div>

      {mapError && (
        <div className="field-map-error" role="alert">
          <strong>Map error:</strong> {mapError}
        </div>
      )}

      <div className="field-map-grid">
        <div className="field-map-canvas-wrapper" style={{ height: "640px", position: "relative" }}>
          <div
            ref={containerRef}
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}
          />
          {!mapReady && !mapError && (
            <div className="field-map-loading">
              <span className="loading-spinner" />
              <p>Loading map…</p>
            </div>
          )}
        </div>

        {selectedWard && (
          <aside className="field-map-detail">
            <div className="field-map-detail-header">
              <div>
                <span className="field-map-detail-kicker">WARD</span>
                <h3>{selectedWard.name}</h3>
                <p>{selectedWard.code}</p>
              </div>
              <button
                type="button"
                className="field-map-detail-close"
                onClick={() => setSelectedWard(null)}
              >
                ×
              </button>
            </div>
            <dl className="field-map-metrics">
              <div><dt>Personnel</dt><dd>{selectedWard.activePersonnelCount} / {selectedWard.personnelCount}</dd></div>
              <div><dt>Activities</dt><dd>{selectedWard.activityCount}</dd></div>
              <div><dt>Tasks</dt><dd>{selectedWard.taskCount}</dd></div>
              <div><dt>Polling centres</dt><dd>{selectedWard.pollingCentres.length}</dd></div>
            </dl>
          </aside>
        )}
      </div>
    </section>
  );
}
