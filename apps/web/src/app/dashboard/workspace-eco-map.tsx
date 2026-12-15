"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Map as MlMap,
  LngLatBounds,
  NavigationControl,
  
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { apiClient } from "@/lib/api-client";
import type { MapData, MapWard } from "@/components/field-operations/map-types";

import * as maplibregl from "maplibre-gl";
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

type CampaignRef = { id: string; name: string };

type LocatedTaskWithCampaign = MapData["locatedTasks"][number] & {
  campaignId: string;
  campaignName: string;
};
type LocatedActivityWithCampaign = MapData["locatedActivities"][number] & {
  campaignId: string;
  campaignName: string;
};

type MergedData = {
  wards: MapWard[];
  locatedTasks: LocatedTaskWithCampaign[];
  locatedActivities: LocatedActivityWithCampaign[];
  unplaced: MapData["unplaced"];
  campaignCount: number;
};

type Selection =
  | { type: "ward"; ward: MapWard }
  | { type: "task"; task: LocatedTaskWithCampaign }
  | { type: "activity"; activity: LocatedActivityWithCampaign }
  | null;

type LayerVisibility = {
  wards: boolean;
  taskPins: boolean;
  activityPins: boolean;
};

type FillMetric = "tasks" | "voters";

// Graduated ward fill — makes the topology visible at any zoom.
const WARD_FILL_BY_TASKS: any = [
  "step",
  ["get", "tasks"],
  "rgba(40, 99, 71, 0.05)",
  1,
  "rgba(40, 99, 71, 0.14)",
  3,
  "rgba(40, 99, 71, 0.24)",
  10,
  "rgba(40, 99, 71, 0.38)",
];

const WARD_FILL_BY_VOTERS: any = [
  "step",
  ["coalesce", ["get", "voters"], 0],
  "rgba(40, 99, 71, 0.05)",
  20_000,
  "rgba(40, 99, 71, 0.14)",
  50_000,
  "rgba(40, 99, 71, 0.24)",
  100_000,
  "rgba(40, 99, 71, 0.38)",
];

const SELECTED_WARD_COLOR = "rgba(40, 99, 71, 0.48)";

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

function mergeMapData(
  campaigns: CampaignRef[],
  datasets: Array<MapData | null>,
): MergedData {
  const wardById = new Map<string, MapWard>();

  const locatedTasks: LocatedTaskWithCampaign[] = [];
  const locatedActivities: LocatedActivityWithCampaign[] = [];

  let unplacedActivities = 0;
  let unplacedTasks = 0;

  datasets.forEach((data, i) => {
    if (!data) return;
    const campaign = campaigns[i];

    for (const w of data.wards) {
      const existing = wardById.get(w.id);
      if (existing) {
        existing.personnelCount += w.personnelCount;
        existing.activePersonnelCount += w.activePersonnelCount;
        existing.activityCount += w.activityCount;
        existing.taskCount += w.taskCount;
        if (w.boundary) existing.boundary = w.boundary;
        // registeredVoters is a ward-level fact, not a per-campaign count —
        // take the first non-null value, never sum.
        if (existing.registeredVoters == null && w.registeredVoters != null) {
          existing.registeredVoters = w.registeredVoters;
        }
        const known = new Set(existing.pollingCentres.map((c) => c.id));
        for (const c of w.pollingCentres) {
          if (!known.has(c.id)) existing.pollingCentres.push(c);
        }
      } else {
        wardById.set(w.id, {
          ...w,
          pollingCentres: [...w.pollingCentres],
        });
      }
    }

    for (const t of data.locatedTasks) {
      locatedTasks.push({
        ...t,
        campaignId: campaign.id,
        campaignName: campaign.name,
      });
    }
    for (const a of data.locatedActivities) {
      locatedActivities.push({
        ...a,
        campaignId: campaign.id,
        campaignName: campaign.name,
      });
    }

    unplacedActivities += data.unplaced.activities;
    unplacedTasks += data.unplaced.tasks;
  });

  return {
    wards: Array.from(wardById.values()),
    locatedTasks,
    locatedActivities,
    unplaced: { activities: unplacedActivities, tasks: unplacedTasks },
    campaignCount: campaigns.length,
  };
}

// URL helpers — every subject routes somewhere safe.
function taskHref(task: LocatedTaskWithCampaign): string {
  if (task.campaignId && task.id) {
    return `/dashboard/campaigns/${task.campaignId}/tasks/${task.id}`;
  }
  if (task.campaignId) {
    return `/dashboard/campaigns/${task.campaignId}`;
  }
  return "/dashboard/campaigns";
}

function activityHref(activity: LocatedActivityWithCampaign): string {
  if (activity.campaignId) {
    return `/dashboard/campaigns/${activity.campaignId}`;
  }
  return "/dashboard/field-operations";
}

function wardHref(ward: MapWard): string {
  return `/dashboard/geography`;
}

export function WorkspaceEcoMap() {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);

  const [merged, setMerged] = useState<MergedData | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mapReady, setMapReady] = useState(false);
  const [fillMetric, setFillMetric] = useState<FillMetric>("tasks");
  const [visibility, setVisibility] = useState<LayerVisibility>({
    wards: true,
    taskPins: true,
    activityPins: true,
  });

  // ── Fetch campaigns + fan out ────────────────────────────────
  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");

      try {
        const res = await apiClient("/campaigns");
        if (!res.ok) throw new Error("Unable to load campaigns.");
        const payload = await res.json();
        const list: Array<{ id: string; name: string }> = Array.isArray(
          payload,
        )
          ? payload
          : Array.isArray(payload?.data)
            ? payload.data
            : [];

        if (cancelled) return;

        if (list.length === 0) {
          setMerged(null);
          return;
        }

        const results = await Promise.all(
          list.map(async (c) => {
            try {
              const r = await apiClient(
                `/campaigns/${c.id}/field-operations/map`,
              );
              if (!r.ok) return null;
              return (await r.json()) as MapData;
            } catch {
              return null;
            }
          }),
        );

        if (cancelled) return;
        setMerged(mergeMapData(list, results));
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to load map data.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  const initialBounds = useMemo(
    () => (merged ? computeBounds(merged.wards) : null),
    [merged],
  );

  // ── Init map ─────────────────────────────────────────────────
  useEffect(() => {
    if (!containerRef.current || !merged) return;
    if (merged.wards.length === 0) return;
    if (mapRef.current) return;

    let cancelled = false;

    const map = new MlMap({
      container: containerRef.current,
      style: BASEMAP_STYLE,
      bounds: initialBounds ?? undefined,
      fitBoundsOptions: { padding: 40 },
      center: initialBounds ? undefined : [36.8219, -1.2921],
      zoom: initialBounds ? undefined : 6,
      attributionControl: false,
    });

    map.addControl(new NavigationControl({ showCompass: false }), "top-right");

    map.on("error", (e) => {
      if (!cancelled) {
        console.error("[WorkspaceEcoMap]", e.error);
        setError(e.error?.message ?? "Map failed to load.");
      }
    });

    map.on("load", () => {
      if (cancelled) return;

      // ── Wards source ───────────────────────────────────────
      map.addSource("wards", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: merged.wards
            .filter((w) => w.boundary)
            .map((w) => ({
              type: "Feature",
              properties: {
                id: w.id,
                name: w.name,
                personnel: w.personnelCount,
                activities: w.activityCount,
                tasks: w.taskCount,
                voters: w.registeredVoters ?? 0,
              },
              geometry: w.boundary!,
            })),
        },
      });

      // Wards fill — graduated (default: task density)
      map.addLayer({
        id: "wards-fill",
        type: "fill",
        source: "wards",
        paint: {
          "fill-color": WARD_FILL_BY_TASKS,
          "fill-opacity": 1,
        },
      });

      // Outer casing — thicker, white, drawn beneath the core line
      map.addLayer({
        id: "wards-outline-casing",
        type: "line",
        source: "wards",
        paint: {
          "line-color": "#ffffff",
          "line-width": 3.2,
          "line-opacity": 0.9,
        },
      });

      // Core outline — thinner, green, drawn on top
      map.addLayer({
        id: "wards-outline",
        type: "line",
        source: "wards",
        paint: {
          "line-color": "#1d4b37",
          "line-width": 1.4,
        },
      });

      // ── Activity pins ──────────────────────────────────────
      map.addSource("activity-pins", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: merged.locatedActivities
            .filter((a) => a.point)
            .map((a) => ({
              type: "Feature",
              properties: {
                id: a.id,
                title: a.title,
                status: a.status,
                campaignId: a.campaignId,
                campaign: a.campaignName,
                wardName: a.wardName,
              },
              geometry: a.point!,
            })),
        },
      });

      map.addLayer({
        id: "activity-pins-circle",
        type: "circle",
        source: "activity-pins",
        paint: {
          "circle-radius": 6,
          "circle-color": "#0369a1",
          "circle-stroke-color": "#fff",
          "circle-stroke-width": 2,
        },
      });

      // ── Task pins ──────────────────────────────────────────
      map.addSource("task-pins", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: merged.locatedTasks
            .filter((t) => t.point)
            .map((t) => ({
              type: "Feature",
              properties: {
                id: t.id,
                title: t.title,
                status: t.status,
                campaignId: t.campaignId,
                campaign: t.campaignName,
                wardName: t.wardName,
              },
              geometry: t.point!,
            })),
        },
      });

      map.addLayer({
        id: "task-pins-circle",
        type: "circle",
        source: "task-pins",
        paint: {
          "circle-radius": 6,
          "circle-color": "#348456",
          "circle-stroke-color": "#fff",
          "circle-stroke-width": 2,
        },
      });

      // ── Selection handlers ─────────────────────────────────
      map.on("click", "wards-fill", (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const ward = merged.wards.find((w) => w.id === f.properties?.id);
        if (ward) setSelection({ type: "ward", ward });
      });

      map.on("click", "task-pins-circle", (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const id = f.properties?.id;
        const task = merged.locatedTasks.find((t) => t.id === id);
        if (task) setSelection({ type: "task", task });
      });

      map.on("click", "activity-pins-circle", (e) => {
        const f = e.features?.[0];
        if (!f) return;
        const id = f.properties?.id;
        const activity = merged.locatedActivities.find((a) => a.id === id);
        if (activity) setSelection({ type: "activity", activity });
      });

      // Cursors
      for (const layer of [
        "wards-fill",
        "task-pins-circle",
        "activity-pins-circle",
      ]) {
        map.on("mouseenter", layer, () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", layer, () => {
          map.getCanvas().style.cursor = "";
        });
      }

      // Clicking empty map clears selection
      map.on("click", (e) => {
        if (!e.defaultPrevented) {
          const features = map.queryRenderedFeatures(e.point, {
            layers: [
              "wards-fill",
              "task-pins-circle",
              "activity-pins-circle",
            ],
          });
          if (features.length === 0) setSelection(null);
        }
      });

      setMapReady(true);
    });

    mapRef.current = map;
    return () => {
      cancelled = true;
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [merged, initialBounds]);

  // ── Layer visibility ────────────────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const set = (id: string, visible: boolean) => {
      if (map.getLayer(id)) {
        map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
      }
    };

    set("wards-fill", visibility.wards);
    set("wards-outline-casing", visibility.wards);
    set("wards-outline", visibility.wards);
    set("task-pins-circle", visibility.taskPins);
    set("activity-pins-circle", visibility.activityPins);
  }, [visibility, mapReady]);

  // ── Fill metric (activity density / voter density) + selection highlight ──
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const base =
      fillMetric === "voters" ? WARD_FILL_BY_VOTERS : WARD_FILL_BY_TASKS;

    if (map.getLayer("wards-fill")) {
      const expr =
        selection?.type === "ward"
          ? [
              "case",
              ["==", ["get", "id"], selection.ward.id],
              SELECTED_WARD_COLOR,
              base,
            ]
          : base;
      map.setPaintProperty("wards-fill", "fill-color", expr as any);
    }

    if (map.getLayer("wards-outline")) {
      if (selection?.type === "ward") {
        map.setPaintProperty("wards-outline", "line-color", [
          "case",
          ["==", ["get", "id"], selection.ward.id],
          "#102d22",
          "#1d4b37",
        ]);
        map.setPaintProperty("wards-outline", "line-width", [
          "case",
          ["==", ["get", "id"], selection.ward.id],
          2.5,
          1.4,
        ]);
      } else {
        map.setPaintProperty("wards-outline", "line-color", "#1d4b37");
        map.setPaintProperty("wards-outline", "line-width", 1.4);
      }
    }
  }, [selection, mapReady, fillMetric]);

  // ── Totals ──────────────────────────────────────────────────
  const totals = useMemo(() => {
    if (!merged) {
      return { wards: 0, personnel: 0, activities: 0, tasks: 0, voters: 0 };
    }
    let personnel = 0;
    let activities = 0;
    let tasks = 0;
    let voters = 0;
    for (const w of merged.wards) {
      personnel += w.personnelCount;
      activities += w.activityCount;
      tasks += w.taskCount;
      if (w.registeredVoters) voters += w.registeredVoters;
    }
    return {
      wards: merged.wards.length,
      personnel,
      activities,
      tasks,
      voters,
    };
  }, [merged]);

  // ── Loading / error / empty states ──────────────────────────
  if (loading) {
    return (
      <div className="eco-map-card">
        <div className="eco-map-loading">
          <span className="campaign-loading-indicator" />
          <p>Loading workspace map…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="eco-map-card">
        <div className="eco-map-empty">
          <strong>Map unavailable</strong>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  if (!merged || merged.wards.length === 0) {
    return (
      <div className="eco-map-card">
        <div className="eco-map-empty">
          <strong>No geographic coverage yet</strong>
          <p>
            Add wards to at least one campaign to see activities and tasks
            on the workspace map.
          </p>
        </div>
      </div>
    );
  }

  // ── Render ──────────────────────────────────────────────────
  return (
    <div className="eco-map-card">
      <div className="eco-map-header">
        <div>
          <span className="overview-eyebrow">WORKSPACE GEOGRAPHY</span>
          <h2>Campaign Overview</h2>
        </div>
        <div className="eco-map-stats">
          <span><strong>{merged.campaignCount}</strong> campaigns</span>
          <span><strong>{totals.wards}</strong> wards</span>
          {totals.voters > 0 && (
            <span>
              <strong>{totals.voters.toLocaleString()}</strong> voters
            </span>
          )}
          <span><strong>{totals.tasks}</strong> tasks</span>
          <span><strong>{totals.activities}</strong> activities</span>
          {merged.unplaced.tasks + merged.unplaced.activities > 0 && (
            <span className="eco-map-unplaced">
              {merged.unplaced.tasks + merged.unplaced.activities} unplaced
            </span>
          )}
        </div>
      </div>

      <div className="eco-map-controls">
        <div className="eco-map-legend">
          <span><i className="eco-legend-dot eco-legend-task" /> Tasks</span>
          <span><i className="eco-legend-dot eco-legend-activity" /> Activities</span>
          <span><i className="eco-legend-swatch" /> Wards</span>
        </div>

        <div className="eco-map-metric-switch" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={fillMetric === "tasks"}
            className={`eco-map-metric-tab ${fillMetric === "tasks" ? "is-active" : ""}`}
            onClick={() => setFillMetric("tasks")}
          >
            Activity density
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={fillMetric === "voters"}
            className={`eco-map-metric-tab ${fillMetric === "voters" ? "is-active" : ""}`}
            onClick={() => setFillMetric("voters")}
          >
            Voter density
          </button>
        </div>

        <div className="eco-map-layer-toggles">
          <label className="eco-map-toggle">
            <input
              type="checkbox"
              checked={visibility.wards}
              onChange={(e) =>
                setVisibility({ ...visibility, wards: e.target.checked })
              }
            />
            Wards
          </label>
          <label className="eco-map-toggle">
            <input
              type="checkbox"
              checked={visibility.taskPins}
              onChange={(e) =>
                setVisibility({ ...visibility, taskPins: e.target.checked })
              }
            />
            Task pins
          </label>
          <label className="eco-map-toggle">
            <input
              type="checkbox"
              checked={visibility.activityPins}
              onChange={(e) =>
                setVisibility({ ...visibility, activityPins: e.target.checked })
              }
            />
            Activity pins
          </label>
        </div>
      </div>

      <div className="eco-map-canvas-wrap">
        <div
          ref={containerRef}
          className="eco-map-canvas"
          aria-label="Workspace ecosystem map"
        />
        {!mapReady && (
          <div className="eco-map-overlay">
            <span className="campaign-loading-indicator" />
          </div>
        )}
      </div>

      {selection && (
        <div className="eco-map-detail" role="region" aria-live="polite">
          {selection.type === "ward" && (
            <WardDetail
              ward={selection.ward}
              onClose={() => setSelection(null)}
            />
          )}
          {selection.type === "task" && (
            <TaskDetail
              task={selection.task}
              onClose={() => setSelection(null)}
            />
          )}
          {selection.type === "activity" && (
            <ActivityDetail
              activity={selection.activity}
              onClose={() => setSelection(null)}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ── Detail subcomponents ───────────────────────────────────────

function DetailShell({
  kicker,
  title,
  subtitle,
  onClose,
  href,
  linkLabel,
  children,
}: {
  kicker: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
  href: string;
  linkLabel: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <div className="eco-map-detail-head">
        <div className="eco-map-detail-meta">
          <span className="eco-map-detail-kicker">{kicker}</span>
          <h3>{title}</h3>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <button
          type="button"
          className="eco-map-detail-close"
          onClick={onClose}
          aria-label="Close detail"
        >
          ×
        </button>
      </div>
      <div className="eco-map-detail-body">{children}</div>
      <div className="eco-map-detail-foot">
        <Link href={href} className="eco-map-detail-link">
          {linkLabel} <span aria-hidden="true">→</span>
        </Link>
      </div>
    </>
  );
}

function WardDetail({
  ward,
  onClose,
}: {
  ward: MapWard;
  onClose: () => void;
}) {
  return (
    <DetailShell
      kicker="WARD"
      title={ward.name}
      subtitle={ward.code}
      onClose={onClose}
      href={wardHref(ward)}
      linkLabel="Open in geography"
    >
      <dl className="eco-map-detail-facts">
        <div>
          <dt>Registered voters</dt>
          <dd className="eco-map-detail-highlight">
            {ward.registeredVoters != null
              ? ward.registeredVoters.toLocaleString()
              : "—"}
          </dd>
        </div>
        <div>
          <dt>Active personnel</dt>
          <dd>
            {ward.activePersonnelCount} / {ward.personnelCount}
          </dd>
        </div>
        <div>
          <dt>Activities</dt>
          <dd>{ward.activityCount}</dd>
        </div>
        <div>
          <dt>Tasks</dt>
          <dd>{ward.taskCount}</dd>
        </div>
        <div>
          <dt>Polling centres</dt>
          <dd>{ward.pollingCentres.length}</dd>
        </div>
      </dl>
    </DetailShell>
  );
}

function TaskDetail({
  task,
  onClose,
}: {
  task: LocatedTaskWithCampaign;
  onClose: () => void;
}) {
  return (
    <DetailShell
      kicker={`TASK · ${task.campaignName}`}
      title={task.title}
      subtitle={`Ward · ${task.wardName ?? "Unknown"}`}
      onClose={onClose}
      href={taskHref(task)}
      linkLabel="Open task"
    >
      <dl className="eco-map-detail-facts">
        <div>
          <dt>Status</dt>
          <dd className="eco-map-detail-status">
            <span
              className={`eco-status eco-status-${String(task.status).toLowerCase()}`}
            >
              {String(task.status)}
            </span>
          </dd>
        </div>
        <div>
          <dt>Campaign</dt>
          <dd>{task.campaignName}</dd>
        </div>
      </dl>
    </DetailShell>
  );
}

function ActivityDetail({
  activity,
  onClose,
}: {
  activity: LocatedActivityWithCampaign;
  onClose: () => void;
}) {
  return (
    <DetailShell
      kicker={`ACTIVITY · ${activity.campaignName}`}
      title={activity.title}
      subtitle={`Ward · ${activity.wardName ?? "Unknown"}`}
      onClose={onClose}
      href={activityHref(activity)}
      linkLabel="Open activity"
    >
      <dl className="eco-map-detail-facts">
        <div>
          <dt>Status</dt>
          <dd className="eco-map-detail-status">
            <span
              className={`eco-status eco-status-${String(activity.status).toLowerCase()}`}
            >
              {String(activity.status)}
            </span>
          </dd>
        </div>
        <div>
          <dt>Campaign</dt>
          <dd>{activity.campaignName}</dd>
        </div>
      </dl>
    </DetailShell>
  );
}