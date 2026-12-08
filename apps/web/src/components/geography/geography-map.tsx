
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { apiClient } from "@/lib/api-client";
import { useGeographySelection } from "./geography-selection-provider";

maplibregl.setWorkerUrl(
  new URL(
    "maplibre-gl/dist/maplibre-gl-worker.mjs",
    import.meta.url,
  ).toString(),
);

type BoundaryLevel =
  | "COUNTY"
  | "CONSTITUENCY"
  | "WARD"
  | "OPERATIONAL_SUBCOUNTY";

type BoundaryProperties = {
  boundaryId: string;
  level: BoundaryLevel;
  sourceFeatureId: string | null;
  county: {
    id: string;
    name: string;
    code: string;
  } | null;
  constituency: {
    id: string;
    name: string;
    code: string;
    officialCode: string | null;
  } | null;
  ward: {
    id: string;
    name: string;
    code: string;
    officialCode: string | null;
  } | null;
  sourceProperties: Record<string, unknown> | null;
  dataset: {
    id: string;
    name: string;
    publisher: string;
    sourceName: string;
    sourceUrl: string | null;
    licence: string | null;
    version: string;
    checksum?: string | null;
    publishedAt?: string | null;
    retrievedAt: string;
    importedAt: string | null;
  };
};

type BoundaryFeature = Feature<Geometry, BoundaryProperties>;

type BoundaryCollection = FeatureCollection<
  Geometry,
  BoundaryProperties
>;

const EMPTY_COLLECTION: BoundaryCollection = {
  type: "FeatureCollection",
  features: [],
};

const MAP_STYLE = "https://demotiles.maplibre.org/style.json";

const MAP_COLORS = {
  // County
  countyFill: "#348456",
  countyOutline: "#1d4b37",

  // Operational subcounty
  subcountyFill: "#a6b58a",
  subcountyOutline: "#748078",

  // Constituency
  constituencyFill: "#6d9f7a",
  constituencyOutline: "#286347",

  // Selected constituency
  selectedFill: "#b18a45",
  selectedOutline: "#8c672d",
} as const;

const LAYER_IDS = [
  "county-fill",
  "county-outline",
  "subcounty-fill",
  "subcounty-outline",
  "constituency-fill",
  "constituency-outline",
  "selected-constituency-fill",
  "selected-constituency-outline",
];

function extendBounds(
  bounds: maplibregl.LngLatBounds,
  coordinates: unknown,
) {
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
    for (const childGeometry of geometry.geometries) {
      const childBounds = getGeometryBounds(childGeometry);

      if (childBounds && !childBounds.isEmpty()) {
        bounds.extend(childBounds);
      }
    }
  } else {
    extendBounds(bounds, geometry.coordinates);
  }

  return bounds.isEmpty() ? null : bounds;
}

export function GeographyMap() {
  const mapContainer = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const selectedIdRef = useRef<string | null>(null);
  const selectedBoundaryIdRef = useRef<string | null>(null);
  const constituencyRequestRef = useRef<AbortController | null>(null);

  const {
    selectedCountyId,
    selectedConstituencyId,
    selectedBoundaryId,
    selectedBoundaryLevel,
    selectionSource,
    selectCounty,
    selectConstituency,
    selectBoundary,
  } = useGeographySelection();

  const [showCounties, setShowCounties] = useState(true);
  const [showSubcounties, setShowSubcounties] = useState(true);
  const [showConstituencies, setShowConstituencies] = useState(true);

  const [selected, setSelected] =
    useState<BoundaryProperties | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [featureCount, setFeatureCount] = useState(0);

  const applySelectedBoundary = useCallback(
    (map: maplibregl.Map, boundaryId: string | null) => {
      selectedBoundaryIdRef.current = boundaryId;

      if (!map.getLayer("selected-constituency-fill")) return;

      map.setFilter("selected-constituency-fill", [
        "all",
        ["==", ["get", "level"], "CONSTITUENCY"],
        [
          "==",
          ["get", "boundaryId"],
          boundaryId ?? "",
        ],
      ]);

      map.setFilter("selected-constituency-outline", [
        "all",
        ["==", ["get", "level"], "CONSTITUENCY"],
        [
          "==",
          ["get", "boundaryId"],
          boundaryId ?? "",
        ],
      ]);
    },
    [],
  );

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
        maxZoom: 10,
        duration: 900,
      });
    },
    [],
  );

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

          const result = (await response.json()) as {
            features: BoundaryFeature[];
            pagination: {
              total: number;
              limit: number;
              offset: number;
              hasMore: boolean;
            };
          };

          features.push(...result.features);
          hasMore = result.pagination.hasMore;
          offset += result.pagination.limit;

          if (controller.signal.aborted) return;
        }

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

        // Reapply the selected polygon filter after viewport refresh.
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

  // Initialise the map and its layers.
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

    map.on("load", () => {
      map.addSource("geography-boundaries", {
        type: "geojson",
        data: EMPTY_COLLECTION as GeoJSON.FeatureCollection,
      });

      map.addLayer({
        id: "county-fill",
        type: "fill",
        source: "geography-boundaries",
        filter: ["==", ["get", "level"], "COUNTY"],
        paint: {
          "fill-color": MAP_COLORS.countyFill,
          "fill-opacity": 0.10,
        }
      });

      map.addLayer({
        id: "county-outline",
        type: "line",
        source: "geography-boundaries",
        filter: ["==", ["get", "level"], "COUNTY"],
        paint: {
          "line-color": MAP_COLORS.countyOutline,
          "line-width": 1.5,
          "line-opacity": 0.9,
        }
      });

      map.addLayer({
        id: "subcounty-fill",
        type: "fill",
        source: "geography-boundaries",
        filter: [
          "==",
          ["get", "level"],
          "OPERATIONAL_SUBCOUNTY",
        ],
        paint: {
          "fill-color": "#d8a34c",
          "fill-opacity": 0.06,
        },
      });

      map.addLayer({
        id: "subcounty-outline",
        type: "line",
        source: "geography-boundaries",
        filter: [
          "==",
          ["get", "level"],
          "OPERATIONAL_SUBCOUNTY",
        ],
        paint: {
          "line-color": "#bd8432",
          "line-width": 1.0,
          "line-opacity": 0.85,
        },
      });

      map.addLayer({
        id: "constituency-fill",
        type: "fill",
        source: "geography-boundaries",
        filter: [
          "==",
          ["get", "level"],
          "CONSTITUENCY",
        ],
        paint: {
          "fill-color": "#4f83bd",
          "fill-opacity": 0.045,
        },
      });

      map.addLayer({
        id: "constituency-outline",
        type: "line",
        source: "geography-boundaries",
        filter: [
          "==",
          ["get", "level"],
          "CONSTITUENCY",
        ],
        paint: {
          "line-color": "#4779b5",
          "line-width": 0.75,
          "line-opacity": 0.8,
        },
      });

      map.addLayer({
        id: "selected-constituency-fill",
        type: "fill",
        source: "geography-boundaries",
        filter: [
          "all",
          ["==", ["get", "level"], "CONSTITUENCY"],
          ["==", ["get", "boundaryId"], ""],
        ],
        paint: {
          "fill-color": "#e1a53b",
          "fill-opacity": 0.30,
        },
      });

      map.addLayer({
        id: "selected-constituency-outline",
        type: "line",
        source: "geography-boundaries",
        filter: [
          "all",
          ["==", ["get", "level"], "CONSTITUENCY"],
          ["==", ["get", "boundaryId"], ""],
        ],
        paint: {
          "line-color": "#e5a02c",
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

    const refresh = () => {
      void loadViewport(map);
    };

    map.on("moveend", refresh);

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

        const detail = (await response.json()) as BoundaryFeature;

        if (selectedIdRef.current !== boundaryId) return;

        setSelected(detail.properties);

        if (detail.properties.level === "COUNTY") {
          const countyId = detail.properties.county?.id;

          if (countyId) {
            selectCounty(countyId, "map");
          }

          applySelectedBoundary(map, null);
          return;
        }

        if (
          detail.properties.level === "CONSTITUENCY" &&
          detail.properties.constituency
        ) {
          const constituency = detail.properties.constituency;
          const countyId = detail.properties.county?.id;

          if (countyId) {
            selectCounty(countyId, "map");
          }

          selectConstituency(
            constituency.id,
            "map",
            boundaryId,
          );

          applySelectedBoundary(map, boundaryId);
          zoomToFeature(map, detail);
          return;
        }

        // Operational sub-counties and wards remain distinct
        // from constituency selections.
        selectBoundary(
          boundaryId,
          detail.properties.level,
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

    for (const layer of [
      "county-fill",
      "subcounty-fill",
      "constituency-fill",
    ]) {
      map.on("click", layer, handleBoundaryClick);

      map.on("mouseenter", layer, () => {
        map.getCanvas().style.cursor = "pointer";
      });

      map.on("mouseleave", layer, () => {
        map.getCanvas().style.cursor = "";
      });
    }

    return () => {
      requestRef.current?.abort();
      constituencyRequestRef.current?.abort();

      map.remove();
      mapRef.current = null;
    };
  }, [
    applySelectedBoundary,
    loadViewport,
    selectBoundary,
    selectConstituency,
    selectCounty,
    zoomToFeature,
  ]);

  // Update layer visibility.
  useEffect(() => {
    const map = mapRef.current;

    if (!map || !map.isStyleLoaded()) return;

    const visibility: Record<
      string,
      maplibregl.VisibilitySpecification
    > = {
      "county-fill": showCounties ? "visible" : "none",
      "county-outline": showCounties ? "visible" : "none",
      "subcounty-fill": showSubcounties ? "visible" : "none",
      "subcounty-outline": showSubcounties ? "visible" : "none",
      "constituency-fill": showConstituencies ? "visible" : "none",
      "constituency-outline": showConstituencies ? "visible" : "none",
    };

    for (const [layer, value] of Object.entries(visibility)) {
      if (map.getLayer(layer)) {
        map.setLayoutProperty(layer, "visibility", value);
      }
    }

    // Keep the selected polygon visible even if the base
    // constituency layer is toggled off.
    if (map.getLayer("selected-constituency-fill")) {
      map.setLayoutProperty(
        "selected-constituency-fill",
        "visibility",
        "visible",
      );
    }

    if (map.getLayer("selected-constituency-outline")) {
      map.setLayoutProperty(
        "selected-constituency-outline",
        "visibility",
        "visible",
      );
    }
  }, [showCounties, showSubcounties, showConstituencies]);

  // Explorer -> map.
  // Fetch the boundary by constituency ID instead of assuming the
  // boundary record ID is the same as the constituency ID.
  useEffect(() => {
    const map = mapRef.current;

    if (!map || !map.isStyleLoaded()) return;

    if (!selectedConstituencyId) {
      constituencyRequestRef.current?.abort();

      if (selectionSource === "explorer" || !selectedBoundaryId) {
        applySelectedBoundary(map, null);
        setSelected(null);
      }

      return;
    }

    // A map click has already supplied the boundary ID.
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

        const feature = (await response.json()) as BoundaryFeature;

        if (controller.signal.aborted) return;

        if (
          feature.properties.level !== "CONSTITUENCY" ||
          feature.properties.constituency?.id !== selectedConstituencyId
        ) {
          throw new Error(
            "The returned boundary does not match the selected constituency.",
          );
        }

        // Update the map detail panel as well as the highlight.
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
    selectedBoundaryId,
    selectedBoundaryLevel,
    selectionSource,
    applySelectedBoundary,
    zoomToFeature,
  ]);

  const closeDetails = () => {
    selectedIdRef.current = null;
    setSelected(null);
  };

  return (
    <section className="geography-workspace">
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

      <div className="geography-map-frame">
        <div
          ref={mapContainer}
          className="geography-map-canvas"
          aria-label="Interactive map of Kenya administrative boundaries"
        />

        {error && (
          <div className="geography-map-error" role="alert">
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

        {selected && (
          <aside className="geography-detail-panel">
            <div className="geography-detail-heading">
              <div>
                <span className="geography-toolbar-label">
                  BOUNDARY DETAILS
                </span>

                <h3>
                  {selected.constituency?.name ??
                    selected.county?.name ??
                    "Geographic boundary"}
                </h3>

                <p>
                  {selected.level === "COUNTY"
                    ? "County boundary"
                    : selected.level === "CONSTITUENCY"
                      ? "Historical constituency boundary"
                      : selected.level === "WARD"
                        ? "Ward boundary"
                        : "Operational sub-county boundary"}
                </p>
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
              {selected.constituency && (
                <>
                  <div>
                    <dt>Constituency code</dt>
                    <dd>
                      {selected.constituency.officialCode ??
                        selected.constituency.code}
                    </dd>
                  </div>

                  <div>
                    <dt>County</dt>
                    <dd>
                      {selected.county?.name ?? "Not available"}
                    </dd>
                  </div>
                </>
              )}

              {selected.county && (
                <div>
                  <dt>County code</dt>
                  <dd>{selected.county.code}</dd>
                </div>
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
                ? "Historical 2012 reference geometry. This is not a current authoritative IEBC boundary determination. Dataset licensing has not been verified."
                : selected.level === "OPERATIONAL_SUBCOUNTY"
                  ? "This is an OCHA operational sub-county classification. It is not an IEBC constituency boundary."
                  : selected.level === "WARD"
                    ? "This ward geometry is a separate geographic classification and should not be assumed to represent a current authoritative IEBC boundary."
                    : "This county geometry is sourced from the OCHA operational administrative boundaries dataset. It is not presented as a legal boundary determination."}
            </p>
          </aside>
        )}
      </div>

      <div className="geography-map-footer">
        <span>
          <strong>Data note:</strong> Constituency polygons are
          historical 2012 reference geometries. County and
          operational sub-county layers retain their separate
          source records and classifications.
        </span>

        <span>Map tiles: MapLibre demo tiles</span>
      </div>
    </section>
  );
}
