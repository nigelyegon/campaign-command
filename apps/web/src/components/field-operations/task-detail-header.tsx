"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  Map as MlMap,
  Marker,
  NavigationControl,
  LngLatBounds,
  setWorkerUrl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Task } from "./map-types";

setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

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
      return "campaign-status-active";
    case "SUBMITTED":
      return "campaign-status-warning";
    case "CANCELLED":
      return "campaign-status-inactive";
    case "IN_PROGRESS":
      return "campaign-status-info";
    default:
      return "campaign-status-inactive";
  }
}

type Props = {
  task: Task;
  campaignId: string;
};

export function TaskDetailHeader({ task }: Props) {
  const mapRef = useRef<MlMap | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const hasLocation = !!(task.locationPoint || task.locationArea);

  // Compute bounds for the mini map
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
    });

    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    map.on("load", () => {
      if (cancelled) return;

      // Render area if present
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
          paint: {
            "fill-color": "rgba(40, 99, 71, 0.25)",
            "fill-opacity": 1,
          },
        });

        map.addLayer({
          id: "area-outline",
          type: "line",
          source: "area",
          paint: { "line-color": "#1d4b37", "line-width": 2 },
        });
      }

      // Render point if present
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
    <header className="task-detail-hero">
      <div className="task-detail-hero-main">
        <div className="task-detail-hero-top">
          <span className={`campaign-status ${statusClass(task.status)}`}>
            <span />
            {STATUS_LABELS[task.status]}
          </span>
          {task.dueAt && (
            <span className="task-detail-due">
              Due {formatDate(task.dueAt)}
            </span>
          )}
          {task.ward && (
            <span className="task-detail-due">
              · {task.ward.name}
            </span>
          )}
        </div>

        <h1 className="task-detail-hero-title">{task.title}</h1>

        {task.description && (
          <p className="task-detail-hero-description">{task.description}</p>
        )}

        {task.activity && (
          <div className="task-detail-hero-activity">
            <span className="task-detail-hero-activity-label">Activity</span>
            <span className="task-detail-hero-activity-title">
              {task.activity.title}
            </span>
          </div>
        )}
      </div>

      {hasLocation && (
        <div className="task-detail-hero-map">
          <div ref={containerRef} className="task-detail-hero-map-canvas" />
        </div>
      )}
    </header>
  );
}