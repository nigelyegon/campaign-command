"use client";

import { useEffect, useMemo, useRef, type ReactNode } from "react";
import {
  Map as MlMap,
  Marker,
  NavigationControl,
  LngLatBounds,
  
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Task } from "./types";
import "@/lib/maplibre-worker";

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

const STATUS_LABELS: Record<Task["status"], string> = {
  DRAFT: "Draft",
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  SUBMITTED: "Submitted",
  VERIFIED: "Verified",
  CANCELLED: "Cancelled",
};

function formatDate(value: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function statusClass(status: Task["status"]): string {
  switch (status) {
    case "VERIFIED":
      return "td-status td-status-active";
    case "SUBMITTED":
      return "td-status td-status-warning";
    case "CANCELLED":
      return "td-status td-status-muted";
    case "IN_PROGRESS":
      return "td-status td-status-info";
    case "DRAFT":
      return "td-status td-status-draft";
    default:
      return "td-status td-status-muted";
  }
}

type Props = {
  task: Task;
  campaignId: string;
  actions?: ReactNode;
};

export function TaskDetailHeader({ task, actions }: Props) {
  const mapRef = useRef<MlMap | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const hasLocation = !!(task.locationPoint || task.locationArea);

  const bounds = useMemo(() => {
    const b = new LngLatBounds();
    if (task.locationPoint) b.extend(task.locationPoint.coordinates);
    if (task.locationArea) {
      for (const poly of task.locationArea.coordinates) {
        for (const ring of poly) {
          for (const [lng, lat] of ring) {
            b.extend([lng, lat]);
          }
        }
      }
    }
    return b.isEmpty() ? null : b;
  }, [task.locationPoint, task.locationArea]);

  useEffect(() => {
    if (!hasLocation || !containerRef.current || !bounds) return;

    let cancelled = false;

    const map = new MlMap({
      container: containerRef.current,
      style: BASEMAP_STYLE,
      bounds,
      fitBoundsOptions: { padding: 20, maxZoom: 15 },
      attributionControl: false,
    });

    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    map.on("load", () => {
      if (cancelled) return;

      if (task.locationArea) {
        map.addSource("area", {
          type: "geojson",
          data: {
            type: "Feature",
            properties: {},
            geometry: task.locationArea,
          },
        });

        map.addLayer({
          id: "area-fill",
          type: "fill",
          source: "area",
          paint: { "fill-color": "rgba(40, 99, 71, 0.25)", "fill-opacity": 1 },
        });

        map.addLayer({
          id: "area-outline",
          type: "line",
          source: "area",
          paint: { "line-color": "#1d4b37", "line-width": 2 },
        });
      }

      if (task.locationPoint) {
        new Marker({ color: "#1d4b37" })
          .setLngLat(task.locationPoint.coordinates)
          .addTo(map);
      }
    });

    mapRef.current = map;

    return () => {
      cancelled = true;
      map.remove();
      mapRef.current = null;
    };
  }, [hasLocation, bounds, task.locationPoint, task.locationArea]);

  return (
    <header className="td-hero">
      <div className="td-hero-main">
        <div className="td-hero-meta">
          <span className={statusClass(task.status)}>
            <span className="td-status-dot" />
            {STATUS_LABELS[task.status]}
          </span>

          {task.dueAt && (
            <span className="td-meta-chip">
              <span className="td-meta-chip-label">Due</span>
              {formatDate(task.dueAt)}
            </span>
          )}

          {task.ward && (
            <span className="td-meta-chip">
              <span className="td-meta-chip-label">Ward</span>
              {task.ward.name}
            </span>
          )}
        </div>

        <h1 className="td-hero-title">{task.title}</h1>

        {task.description && (
          <p className="td-hero-description">{task.description}</p>
        )}

        {task.activity && (
          <div className="td-hero-activity">
            <span className="td-hero-activity-label">Linked activity</span>
            <span className="td-hero-activity-title">
              {task.activity.title}
            </span>
          </div>
        )}

        {actions && <div className="td-hero-actions">{actions}</div>}
      </div>

      {hasLocation && (
        <div className="td-hero-map">
          <div ref={containerRef} className="td-hero-map-canvas" />
        </div>
      )}
    </header>
  );
}