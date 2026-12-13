declare module "@mapbox/mapbox-gl-draw" {
  import type { IControl } from "maplibre-gl";

  export interface DrawFeature {
    id: string;
    type: "Feature";
    properties: Record<string, unknown>;
    geometry: {
      type: "MultiPolygon" | "Polygon";
      coordinates: number[][][] | number[][][][];
    };
  }

  export interface DrawOptions {
    displayControlsDefault?: boolean;
    controls?: Record<string, boolean>;
    defaultMode?: string;
    modes?: Record<string, unknown>;
    styles?: unknown[];
  }

  export default class MapboxDraw implements IControl {
    constructor(options?: DrawOptions);
    onAdd(map: unknown): HTMLElement;
    onRemove(map: unknown): void;
    add(feature: unknown): string[];
    get(featureId: string): DrawFeature;
    getAll(): { type: "FeatureCollection"; features: DrawFeature[] };
    delete(featureId: string): this;
    deleteAll(): this;
    set(featureCollection: unknown): string[];
    trash(): this;
    changeMode(mode: string, options?: unknown): this;
    getMode(): string;
    getSelected(): DrawFeature[];
    getSelectedIds(): string[];
  }
}
