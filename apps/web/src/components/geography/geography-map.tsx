
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import * as maplibregl from "maplibre-gl";
import type {
  Feature,
  FeatureCollection,
  Geometry,
} from "geojson";

import { apiClient } from "@/lib/api-client";
import { useGeographySelection } from "./geography-selection-provider";

maplibregl.setWorkerUrl(
  new URL(
    "maplibre-gl/dist/maplibre-gl-worker.mjs",
    import.meta.url,
  ).toString(),
);

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

type BoundaryLevel =
  | "COUNTY"
  | "CONSTITUENCY"
  | "WARD"
  | "OPERATIONAL_SUBCOUNTY";

type AdministrativeUnit = {
  id: string;
  name: string;
  code: string;
  officialCode?: string | null;
  registeredVoters?: number | null;
};

type DatasetMetadata = {
  id: string;
  name: string;
  publisher: string;
  sourceName: string;
  sourceUrl: string | null;
  licence: string | null;
  version: string;
  status?: string | null;
  checksum?: string | null;
  publishedAt?: string | null;
  retrievedAt: string;
  importedAt: string | null;
};

type BoundaryProperties = {
  boundaryId: string;
  level: BoundaryLevel;
  sourceFeatureId: string | null;
  county: AdministrativeUnit | null;
  constituency: AdministrativeUnit | null;
  ward: AdministrativeUnit | null;
  sourceProperties: Record<string, unknown> | null;
  dataset: DatasetMetadata;
};

type BoundaryFeature = Feature<Geometry, BoundaryProperties>;

type BoundaryCollection = FeatureCollection<
  Geometry,
  BoundaryProperties
>;

type BoundaryViewportResponse = {
  features: BoundaryFeature[];
  pagination: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
};

// -----------------------------------------------------------------------------
// Map configuration
// -----------------------------------------------------------------------------

const EMPTY_COLLECTION: BoundaryCollection = {
  type: "FeatureCollection",
  features: [],
};

const MAP_STYLE = "https://demotiles.maplibre.org/style.json";

const MAP_COLORS = {
  countyFill: "#348456",
  countyOutline: "#1d4b37",

  subcountyFill: "#d8a34c",
  subcountyOutline: "#bd8432",

  constituencyFill: "#4f83bd",
  constituencyOutline: "#4779b5",

  wardFill: "#8b75b5",
  wardOutline: "#66518f",

  selectedFill: "#e1a53b",
  selectedOutline: "#e5a02c",
} as const;

const LAYERS = {
  countyFill: "county-fill",
  countyOutline: "county-outline",

  subcountyFill: "subcounty-fill",
  subcountyOutline: "subcounty-outline",

  constituencyFill: "constituency-fill",
  constituencyOutline: "constituency-outline",

  wardFill: "ward-fill",
  wardOutline: "ward-outline",

  selectedFill: "selected-constituency-fill",
  selectedOutline: "selected-constituency-outline",
} as const;

const CLICKABLE_LAYERS = [
  LAYERS.countyFill,
  LAYERS.subcountyFill,
  LAYERS.constituencyFill,
  LAYERS.wardFill,
] as const;

// -----------------------------------------------------------------------------
// Geometry helpers
// -----------------------------------------------------------------------------

function extendBounds(
  bounds: maplibregl.LngLatBounds,
  coordinates: unknown,
): void {
  if (!Array.isArray(coordinates)) return;

  if (
    coordinates.length >= 2 &&
    typeof coordinates[0] === "number" &&
    typeof coordinates[1] === "number"
  ) {
    bounds.extend([
      coordinates[0],
      coordinates[1],
    ]);
    return;
  }

  for (const coordinate of coordinates) {
    extendBounds(bounds, coordinate);
  }
}

function getGeometryBounds(
  geometry: Geometry,
): maplibregl.LngLatBounds | null {
  const bounds = new maplibregl.LngLatBounds();

  if (geometry.type === "GeometryCollection") {
    for (const child of geometry.geometries) {
      const childBounds = getGeometryBounds(child);

      if (childBounds && !childBounds.isEmpty()) {
        bounds.extend(childBounds);
      }
    }
  } else {
    extendBounds(bounds, geometry.coordinates);
  }

  return bounds.isEmpty() ? null : bounds;
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export function GeographyMap() {
  const mapContainer = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);

  const requestRef = useRef<AbortController | null>(null);
  const constituencyRequestRef =
    useRef<AbortController | null>(null);
  const wardRequestRef = useRef<AbortController | null>(null);

  const selectedIdRef = useRef<string | null>(null);
  const selectedBoundaryIdRef = useRef<string | null>(null);

  const {
    selectedConstituencyId,
    selectedWardId,
    selectedBoundaryId,
    selectedBoundaryLevel,
    selectionSource,
    selectCounty,
    selectConstituency,
    selectWard,
    selectBoundary,
  } = useGeographySelection();

  // Layer visibility
  const [showCounties, setShowCounties] = useState(true);
  const [showSubcounties, setShowSubcounties] = useState(true);
  const [showConstituencies, setShowConstituencies] =
    useState(true);
  const [showWards, setShowWards] = useState(true);

  // Map state
  const [selected, setSelected] =
    useState<BoundaryProperties | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [featureCount, setFeatureCount] = useState(0);

  // ---------------------------------------------------------------------------
  // Selected boundary highlighting
  // ---------------------------------------------------------------------------

  const applySelectedBoundary = useCallback(
    (
      map: maplibregl.Map,
      boundaryId: string | null,
    ) => {
      selectedBoundaryIdRef.current = boundaryId;

      const filter: maplibregl.FilterSpecification = [
        "all",
        [
          "any",
          ["==", ["get", "level"], "CONSTITUENCY"],
          ["==", ["get", "level"], "WARD"],
        ],
        [
          "==",
          ["get", "boundaryId"],
          boundaryId ?? "",
        ],
      ];

      if (map.getLayer(LAYERS.selectedFill)) {
        map.setFilter(LAYERS.selectedFill, filter);
      }

      if (map.getLayer(LAYERS.selectedOutline)) {
        map.setFilter(LAYERS.selectedOutline, filter);
      }
    },
    [],
  );

  // ---------------------------------------------------------------------------
  // Map navigation
  // ---------------------------------------------------------------------------

  const zoomToFeature = useCallback(
    (
      map: maplibregl.Map,
      feature: BoundaryFeature,
    ) => {
      const bounds = getGeometryBounds(feature.geometry);

      if (!bounds) return;

      map.fitBounds(bounds, {
        padding: {
          top: 80,
          bottom: 80,
          left: 80,
          right: 80,
        },
        maxZoom: 12,
        duration: 900,
      });
    },
    [],
  );

  // ---------------------------------------------------------------------------
  // Load boundaries for the current viewport
  // ---------------------------------------------------------------------------

  const loadViewport = useCallback(
    async (map: maplibregl.Map) => {
      requestRef.current?.abort();

      const controller = new AbortController();
      requestRef.current = controller;

      setLoading(true);
      setError(null);

      try {
        const bounds = map.getBounds();

        const params = new URLSearchParams({
          west: String(bounds.getWest()),
          south: String(bounds.getSouth()),
          east: String(bounds.getEast()),
          north: String(bounds.getNorth()),
          limit: "100",
        });

        const features: BoundaryFeature[] = [];

        let offset = 0;
        let hasMore = true;

        while (hasMore) {
          params.set("offset", String(offset));

          const response = await apiClient(
            `/geography/boundaries?${params.toString()}`,
            {
              method: "GET",
              signal: controller.signal,
            },
          );

          if (!response.ok) {
            throw new Error(
              `Unable to load boundaries (${response.status}).`,
            );
          }

          const result =
            (await response.json()) as BoundaryViewportResponse;

          features.push(...result.features);

          hasMore = result.pagination.hasMore;

          if (result.pagination.limit <= 0) {
            throw new Error(
              "The boundary API returned an invalid pagination limit.",
            );
          }

          offset += result.pagination.limit;

          if (controller.signal.aborted) return;
        }

        if (controller.signal.aborted) return;

        const collection: BoundaryCollection = {
          type: "FeatureCollection",
          features,
        };

        const source = map.getSource(
          "geography-boundaries",
        ) as maplibregl.GeoJSONSource | undefined;

        source?.setData(
          collection as GeoJSON.FeatureCollection,
        );

        setFeatureCount(features.length);
        setLoading(false);

        applySelectedBoundary(
          map,
          selectedBoundaryIdRef.current,
        );
      } catch (err) {
        if (controller.signal.aborted) return;

        setLoading(false);

        setError(
          err instanceof Error
            ? err.message
            : "An unexpected map error occurred.",
        );
      }
    },
    [applySelectedBoundary],
  );

  // ---------------------------------------------------------------------------
  // Initialise MapLibre
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (!mapContainer.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: MAP_STYLE,
      center: [37.9, 0.2],
      zoom: 5.2,
      minZoom: 4,
      maxZoom: 14,
      attributionControl: {
        compact: true,
      },
    });

    mapRef.current = map;

    map.addControl(
      new maplibregl.NavigationControl({
        visualizePitch: true,
      }),
      "top-right",
    );

    map.addControl(
      new maplibregl.ScaleControl(),
      "bottom-left",
    );

    // -------------------------------------------------------------------------
    // Add map layers
    // -------------------------------------------------------------------------

    map.on("load", () => {
      map.addSource("geography-boundaries", {
        type: "geojson",
        data: EMPTY_COLLECTION as GeoJSON.FeatureCollection,
      });

      // Counties
      map.addLayer({
        id: LAYERS.countyFill,
        type: "fill",
        source: "geography-boundaries",
        filter: ["==", ["get", "level"], "COUNTY"],
        paint: {
          "fill-color": MAP_COLORS.countyFill,
          "fill-opacity": 0.10,
        },
      });

      map.addLayer({
        id: LAYERS.countyOutline,
        type: "line",
        source: "geography-boundaries",
        filter: ["==", ["get", "level"], "COUNTY"],
        paint: {
          "line-color": MAP_COLORS.countyOutline,
          "line-width": 1.5,
          "line-opacity": 0.9,
        },
      });

      // Operational sub-counties
      map.addLayer({
        id: LAYERS.subcountyFill,
        type: "fill",
        source: "geography-boundaries",
        filter: [
          "==",
          ["get", "level"],
          "OPERATIONAL_SUBCOUNTY",
        ],
        paint: {
          "fill-color": MAP_COLORS.subcountyFill,
          "fill-opacity": 0.06,
        },
      });

      map.addLayer({
        id: LAYERS.subcountyOutline,
        type: "line",
        source: "geography-boundaries",
        filter: [
          "==",
          ["get", "level"],
          "OPERATIONAL_SUBCOUNTY",
        ],
        paint: {
          "line-color": MAP_COLORS.subcountyOutline,
          "line-width": 1,
          "line-opacity": 0.85,
        },
      });

      // Constituencies
      map.addLayer({
        id: LAYERS.constituencyFill,
        type: "fill",
        source: "geography-boundaries",
        filter: [
          "==",
          ["get", "level"],
          "CONSTITUENCY",
        ],
        paint: {
          "fill-color": MAP_COLORS.constituencyFill,
          "fill-opacity": 0.045,
        },
      });

      map.addLayer({
        id: LAYERS.constituencyOutline,
        type: "line",
        source: "geography-boundaries",
        filter: [
          "==",
          ["get", "level"],
          "CONSTITUENCY",
        ],
        paint: {
          "line-color": MAP_COLORS.constituencyOutline,
          "line-width": 0.75,
          "line-opacity": 0.8,
        },
      });

      // Wards
      map.addLayer({
        id: LAYERS.wardFill,
        type: "fill",
        source: "geography-boundaries",
        filter: [
          "==",
          ["get", "level"],
          "WARD",
        ],
        paint: {
          "fill-color": MAP_COLORS.wardFill,
          "fill-opacity": 0.035,
        },
      });

      map.addLayer({
        id: LAYERS.wardOutline,
        type: "line",
        source: "geography-boundaries",
        filter: [
          "==",
          ["get", "level"],
          "WARD",
        ],
        paint: {
          "line-color": MAP_COLORS.wardOutline,
          "line-width": 0.65,
          "line-opacity": 0.8,
        },
      });

      // Selected constituency or ward
      map.addLayer({
        id: LAYERS.selectedFill,
        type: "fill",
        source: "geography-boundaries",
        filter: [
          "all",
          [
            "any",
            ["==", ["get", "level"], "CONSTITUENCY"],
            ["==", ["get", "level"], "WARD"],
          ],
          ["==", ["get", "boundaryId"], ""],
        ],
        paint: {
          "fill-color": MAP_COLORS.selectedFill,
          "fill-opacity": 0.30,
        },
      });

      map.addLayer({
        id: LAYERS.selectedOutline,
        type: "line",
        source: "geography-boundaries",
        filter: [
          "all",
          [
            "any",
            ["==", ["get", "level"], "CONSTITUENCY"],
            ["==", ["get", "level"], "WARD"],
          ],
          ["==", ["get", "boundaryId"], ""],
        ],
        paint: {
          "line-color": MAP_COLORS.selectedOutline,
          "line-width": 2.5,
          "line-opacity": 1,
        },
      });

      applySelectedBoundary(
        map,
        selectedBoundaryIdRef.current,
      );

      void loadViewport(map);
    });

    // -------------------------------------------------------------------------
    // Viewport refresh
    // -------------------------------------------------------------------------

    const refresh = () => {
      void loadViewport(map);
    };

    map.on("moveend", refresh);

    // -------------------------------------------------------------------------
    // Boundary selection
    // -------------------------------------------------------------------------

    const handleBoundaryClick = async (
      event: maplibregl.MapMouseEvent & {
        features?: maplibregl.MapGeoJSONFeature[];
      },
    ) => {
      const feature = event.features?.[0];

      const properties = feature?.properties as
        | BoundaryProperties
        | undefined;

      const boundaryId = properties?.boundaryId;

      if (!boundaryId) return;

      selectedIdRef.current = boundaryId;

      try {
        const response = await apiClient(
          `/geography/boundaries/${boundaryId}`,
          { method: "GET" },
        );

        if (!response.ok) {
          throw new Error(
            "Could not retrieve boundary details.",
          );
        }

        const detail =
          (await response.json()) as BoundaryFeature;

        if (selectedIdRef.current !== boundaryId) return;

        const boundary = detail.properties;

        setSelected(boundary);
        setError(null);

        // County selection
        if (boundary.level === "COUNTY") {
          const countyId = boundary.county?.id;

          if (countyId) {
            selectCounty(countyId, "map");
          }

          applySelectedBoundary(map, null);
          return;
        }

        // Constituency selection
        if (
          boundary.level === "CONSTITUENCY" &&
          boundary.constituency
        ) {
          const countyId = boundary.county?.id;

          if (countyId) {
            selectCounty(countyId, "map");
          }

          selectConstituency(
            boundary.constituency.id,
            "map",
            boundaryId,
          );

          applySelectedBoundary(map, boundaryId);
          zoomToFeature(map, detail);
          return;
        }

        // Ward selection
        if (boundary.level === "WARD" && boundary.ward) {
          const countyId = boundary.county?.id;
          const constituencyId = boundary.constituency?.id;

          if (countyId) {
            selectCounty(countyId, "map");
          }

          if (constituencyId) {
            selectConstituency(
              constituencyId,
              "map",
              null,
            );
          }

          selectWard(
            boundary.ward.id,
            "map",
            boundaryId,
          );

          setSelected(boundary);
          applySelectedBoundary(map, boundaryId);
          zoomToFeature(map, detail);
          return;
        }

        // Operational sub-county selection remains separate.
        selectBoundary(
          boundaryId,
          boundary.level,
        );

        applySelectedBoundary(map, null);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not load boundary details.",
        );
      }
    };

    for (const layer of CLICKABLE_LAYERS) {
      map.on("click", layer, handleBoundaryClick);

      map.on("mouseenter", layer, () => {
        map.getCanvas().style.cursor = "pointer";
      });

      map.on("mouseleave", layer, () => {
        map.getCanvas().style.cursor = "";
      });
    }

    // -------------------------------------------------------------------------
    // Cleanup
    // -------------------------------------------------------------------------

    return () => {
      requestRef.current?.abort();
      constituencyRequestRef.current?.abort();
      wardRequestRef.current?.abort();

      map.remove();
      mapRef.current = null;
    };
  }, [
    applySelectedBoundary,
    loadViewport,
    selectBoundary,
    selectConstituency,
    selectCounty,
    selectWard,
    zoomToFeature,
  ]);

  // ---------------------------------------------------------------------------
  // Layer visibility
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const map = mapRef.current;

    if (!map || !map.isStyleLoaded()) return;

    const visibility: Record<
      string,
      maplibregl.VisibilitySpecification
    > = {
      [LAYERS.countyFill]: showCounties ? "visible" : "none",
      [LAYERS.countyOutline]: showCounties ? "visible" : "none",

      [LAYERS.subcountyFill]: showSubcounties ? "visible" : "none",
      [LAYERS.subcountyOutline]: showSubcounties ? "visible" : "none",

      [LAYERS.constituencyFill]: showConstituencies
        ? "visible"
        : "none",
      [LAYERS.constituencyOutline]: showConstituencies
        ? "visible"
        : "none",

      [LAYERS.wardFill]: showWards ? "visible" : "none",
      [LAYERS.wardOutline]: showWards ? "visible" : "none",
    };

    for (const [layer, value] of Object.entries(visibility)) {
      if (map.getLayer(layer)) {
        map.setLayoutProperty(
          layer,
          "visibility",
          value,
        );
      }
    }

    // Keep a selected constituency or ward visible.
    for (const layer of [
      LAYERS.selectedFill,
      LAYERS.selectedOutline,
    ]) {
      if (map.getLayer(layer)) {
        map.setLayoutProperty(
          layer,
          "visibility",
          "visible",
        );
      }
    }
  }, [
    showCounties,
    showSubcounties,
    showConstituencies,
    showWards,
  ]);

  // ---------------------------------------------------------------------------
  // Explorer -> map constituency selection
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const map = mapRef.current;

    if (!map || !map.isStyleLoaded()) return;

    // A selected ward takes precedence over its parent constituency.
    if (selectedWardId) {
      constituencyRequestRef.current?.abort();
      return;
    }

    if (!selectedConstituencyId) {
      constituencyRequestRef.current?.abort();

      if (
        selectionSource === "explorer" ||
        !selectedBoundaryId
      ) {
        applySelectedBoundary(map, null);
        setSelected(null);
      }

      return;
    }

    // A map click already supplied the boundary ID.
    if (
      selectionSource === "map" &&
      selectedBoundaryLevel === "CONSTITUENCY" &&
      selectedBoundaryId
    ) {
      applySelectedBoundary(map, selectedBoundaryId);
      return;
    }

    constituencyRequestRef.current?.abort();

    const controller = new AbortController();
    constituencyRequestRef.current = controller;

    async function locateConstituency() {
      try {
        const response = await apiClient(
          `/geography/constituencies/${selectedConstituencyId}/boundary`,
          {
            method: "GET",
            signal: controller.signal,
          },
        );

        if (!response.ok) {
          if (response.status === 404) {
            applySelectedBoundary(map!, null);
            return;
          }

          throw new Error(
            `Unable to load constituency boundary (${response.status}).`,
          );
        }

        const feature =
          (await response.json()) as BoundaryFeature;

        if (controller.signal.aborted) return;

        if (
          feature.properties.level !== "CONSTITUENCY" ||
          feature.properties.constituency?.id !==
          selectedConstituencyId
        ) {
          throw new Error(
            "The returned boundary does not match the selected constituency.",
          );
        }

        setSelected(feature.properties);

        applySelectedBoundary(
          map!,
          feature.properties.boundaryId,
        );

        zoomToFeature(map!, feature);
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to locate the selected constituency.",
        );
      }
    }

    void locateConstituency();

    return () => controller.abort();
  }, [
    selectedConstituencyId,
    selectedWardId,
    selectedBoundaryId,
    selectedBoundaryLevel,
    selectionSource,
    applySelectedBoundary,
    zoomToFeature,
  ]);

  // ---------------------------------------------------------------------------
  // Explorer -> map ward selection
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const map = mapRef.current;

    if (!map || !map.isStyleLoaded()) return;

    wardRequestRef.current?.abort();

    // No ward is selected.
    if (!selectedWardId) {
      if (
        selectionSource === "explorer" &&
        selectedBoundaryLevel === "WARD"
      ) {
        applySelectedBoundary(map, null);
        setSelected(null);
      }

      return;
    }

    // A map click already supplied the exact ward boundary.
    if (
      selectionSource === "map" &&
      selectedBoundaryLevel === "WARD" &&
      selectedBoundaryId
    ) {
      applySelectedBoundary(map, selectedBoundaryId);
      return;
    }

    const controller = new AbortController();
    wardRequestRef.current = controller;

    async function locateWard() {
      try {
        const response = await apiClient(
          `/geography/wards/${selectedWardId}/boundary`,
          {
            method: "GET",
            signal: controller.signal,
          },
        );

        if (!response.ok) {
          if (response.status === 404) {
            applySelectedBoundary(map!, null);
            setSelected(null);
            return;
          }

          throw new Error(
            `Unable to load ward boundary (${response.status}).`,
          );
        }

        const feature =
          (await response.json()) as BoundaryFeature;

        if (controller.signal.aborted) return;

        if (
          feature.properties.level !== "WARD" ||
          feature.properties.ward?.id !== selectedWardId
        ) {
          throw new Error(
            "The returned boundary does not match the selected ward.",
          );
        }

        setSelected(feature.properties);

        applySelectedBoundary(
          map!,
          feature.properties.boundaryId,
        );

        zoomToFeature(map!, feature);
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : "Unable to locate the selected ward.",
        );
      }
    }

    void locateWard();

    return () => controller.abort();
  }, [
    selectedWardId,
    selectedBoundaryId,
    selectedBoundaryLevel,
    selectionSource,
    applySelectedBoundary,
    zoomToFeature,
  ]);

  // ---------------------------------------------------------------------------
  // Detail panel helpers
  // ---------------------------------------------------------------------------

  const closeDetails = () => {
    selectedIdRef.current = null;
    setSelected(null);
  };

  const selectedTitle =
    selected?.ward?.name ??
    selected?.constituency?.name ??
    selected?.county?.name ??
    "Geographic boundary";

  const isProvisionalArcDataset =
    selected?.dataset.publisher === "American Red Cross" &&
    selected?.dataset.sourceName === "Kenya Wards";

  const datasetStatus =
    selected?.dataset.status ??
    (isProvisionalArcDataset ? "PROVISIONAL" : null);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <section className="geography-workspace">
      {/* Map toolbar */}
      <div className="geography-map-toolbar">
        <div className="geography-layer-controls">
          <span className="geography-toolbar-label">
            MAP LAYERS
          </span>

          <label className="geography-layer-option">
            <input
              type="checkbox"
              checked={showCounties}
              onChange={(event) =>
                setShowCounties(event.target.checked)
              }
            />
            <span className="layer-swatch county-swatch" />
            Counties
          </label>

          <label className="geography-layer-option">
            <input
              type="checkbox"
              checked={showSubcounties}
              onChange={(event) =>
                setShowSubcounties(event.target.checked)
              }
            />
            <span className="layer-swatch subcounty-swatch" />
            Operational sub-counties
          </label>

          <label className="geography-layer-option">
            <input
              type="checkbox"
              checked={showConstituencies}
              onChange={(event) =>
                setShowConstituencies(event.target.checked)
              }
            />
            <span className="layer-swatch constituency-swatch" />
            Constituencies
          </label>

          <label className="geography-layer-option">
            <input
              type="checkbox"
              checked={showWards}
              onChange={(event) =>
                setShowWards(event.target.checked)
              }
            />
            <span className="layer-swatch ward-swatch" />
            Wards
          </label>
        </div>

        <div className="geography-map-status">
          {loading ? (
            <span className="map-status-loading">
              Updating map…
            </span>
          ) : (
            <span>
              {featureCount.toLocaleString()} boundaries in view
            </span>
          )}
        </div>
      </div>

      {/* Map */}
      <div className="geography-map-frame">
        <div
          ref={mapContainer}
          className="geography-map-canvas"
          aria-label="Interactive map of Kenya administrative boundaries"
        />

        {/* Map error */}
        {error && (
          <div
            className="geography-map-error"
            role="alert"
          >
            <strong>Map data unavailable</strong>
            <span>{error}</span>

            <button
              type="button"
              onClick={() => {
                if (mapRef.current) {
                  void loadViewport(mapRef.current);
                }
              }}
            >
              Retry
            </button>
          </div>
        )}

        {/* Boundary details */}
        {selected && (
          <aside className="geography-detail-panel">
            <div className="geography-detail-heading">
              <div>
                <span className="geography-toolbar-label">
                  BOUNDARY DETAILS
                </span>

                <h3>{selectedTitle}</h3>

                <p>
                  {selected.level === "COUNTY"
                    ? "County boundary"
                    : selected.level === "CONSTITUENCY"
                      ? "Historical constituency boundary"
                      : selected.level === "WARD"
                        ? "Ward boundary"
                        : "Operational sub-county boundary"}
                </p>

                {datasetStatus && (
                  <span
                    className={
                      datasetStatus.toUpperCase() === "PROVISIONAL"
                        ? "geography-status-provisional"
                        : "geography-status-label"
                    }
                  >
                    {datasetStatus}
                  </span>
                )}
              </div>

              <button
                type="button"
                className="geography-detail-close"
                onClick={closeDetails}
                aria-label="Close boundary details"
              >
                ×
              </button>
            </div>

            <dl className="geography-detail-list">
              {/* Ward information */}
              {selected.ward && (
                <>
                  <div>
                    <dt>Ward</dt>
                    <dd>{selected.ward.name}</dd>
                  </div>

                  <div>
                    <dt>Ward code</dt>
                    <dd>
                      {selected.ward.officialCode ?? selected.ward.code}
                    </dd>
                  </div>

                  <div>
                    <dt>Registered voters</dt>
                    <dd>
                      {selected.ward.registeredVoters != null
                        ? selected.ward.registeredVoters.toLocaleString()
                        : "—"}
                    </dd>
                  </div>
                </>
              )}

              {/* Constituency information */}
              {selected.constituency && (
                <>
                  <div>
                    <dt>Constituency</dt>
                    <dd>{selected.constituency.name}</dd>
                  </div>
                  <div>
                    <dt>Constituency code</dt>
                    <dd>{selected.constituency.officialCode ?? selected.constituency.code}</dd>
                  </div>
                  <div>
                    <dt>Registered voters (constituency)</dt>
                    <dd>
                      {selected.constituency.registeredVoters != null
                        ? selected.constituency.registeredVoters.toLocaleString()
                        : "—"}
                    </dd>
                  </div>
                </>
              )}

              {/* County information */}
              {selected.county && (
                <>
                  <div>
                    <dt>County</dt>
                    <dd>
                      {selected.county.name}
                      {selected.county.code ? ` (${selected.county.code})` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt>Registered voters (county)</dt>
                    <dd>
                      {selected.county.registeredVoters != null
                        ? selected.county.registeredVoters.toLocaleString()
                        : "—"}
                    </dd>
                  </div>
                </>
              )}

              <div>
                <dt>Source feature ID</dt>
                <dd>
                  {selected.sourceFeatureId ?? "Not available"}
                </dd>
              </div>

              <div>
                <dt>Dataset</dt>
                <dd>{selected.dataset.name}</dd>
              </div>

              <div>
                <dt>Publisher</dt>
                <dd>{selected.dataset.publisher}</dd>
              </div>

              <div>
                <dt>Version</dt>
                <dd>{selected.dataset.version}</dd>
              </div>

              <div>
                <dt>Licence</dt>
                <dd>
                  {selected.dataset.licence ?? "Not specified"}
                </dd>
              </div>

              <div>
                <dt>Imported</dt>
                <dd>
                  {selected.dataset.importedAt
                    ? new Date(
                      selected.dataset.importedAt,
                    ).toLocaleDateString()
                    : "Not imported"}
                </dd>
              </div>
            </dl>

            {selected.dataset.sourceUrl && (
              <a
                className="geography-source-link"
                href={selected.dataset.sourceUrl}
                target="_blank"
                rel="noreferrer"
              >
                View source dataset ↗
              </a>
            )}

            <p className="geography-detail-note">
              {selected.level === "CONSTITUENCY"
                ? "Historical 2012 reference geometry. This is not a current authoritative IEBC boundary determination."
                : selected.level === "OPERATIONAL_SUBCOUNTY"
                  ? "This is an OCHA operational sub-county classification. It is not an IEBC constituency boundary."
                  : selected.level === "WARD"
                    ? isProvisionalArcDataset
                      ? "Provisional ward geometry sourced from the American Red Cross Kenya Wards dataset. The ward associations are provisional and should not be treated as an authoritative IEBC boundary determination."
                      : "This ward geometry is a separate geographic classification and should not be assumed to represent a current authoritative IEBC boundary."
                    : "This county geometry is sourced from the relevant administrative boundaries dataset. It is not presented as a legal boundary determination."}
            </p>
          </aside>
        )}
      </div>

      {/* Map footer */}
      {/* Map footer */}
      <div className="geography-map-footer">
        <div className="map-footer-data-notes">
          <span>
            <strong>Data note:</strong>{" "}
            Constituency polygons are historical 2012 reference
            geometries. The ARC ward layer is provisional. County
            and operational sub-county layers retain their separate
            source records and classifications.
          </span>
        </div>

        <div className="map-footer-meta">
          <span className="map-dataset-status">
            <span className="status-dot" />
            5 datasets imported
            <span className="meta-separator">·</span>
            Updated 10/12/2026, 15:55:07
          </span>
          <span className="map-tile-attribution">
            Map tiles: MapLibre
          </span>
        </div>
      </div>
    </section>
  );
}
