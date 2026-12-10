
"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type GeographyBoundaryLevel =
  | "COUNTY"
  | "CONSTITUENCY"
  | "WARD"
  | "OPERATIONAL_SUBCOUNTY";

export type GeographySelectionSource = "explorer" | "map" | "system";

type GeographySelectionContextValue = {
  selectedCountyId: string;
  selectedConstituencyId: string;
  selectedWardId: string;
  selectedPollingCentreId: string;
  selectedPollingStreamId: string;
  selectedBoundaryId: string | null;
  selectedBoundaryLevel: GeographyBoundaryLevel | null;
  selectionSource: GeographySelectionSource;

  selectCounty: (id: string, source?: GeographySelectionSource) => void;
  selectConstituency: (
    id: string,
    source?: GeographySelectionSource,
    boundaryId?: string | null,
  ) => void;
  selectWard: (
    id: string,
    source?: GeographySelectionSource,
    boundaryId?: string | null,
  ) => void;
  selectPollingCentre: (id: string) => void;
  selectPollingStream: (id: string) => void;
  selectBoundary: (
    id: string,
    level: GeographyBoundaryLevel,
  ) => void;
  clearBoundary: () => void;
  clearSelection: () => void;
};

const GeographySelectionContext =
  createContext<GeographySelectionContextValue | null>(null);

export function GeographySelectionProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [selectedCountyId, setSelectedCountyId] = useState("");
  const [selectedConstituencyId, setSelectedConstituencyId] =
    useState("");
  const [selectedWardId, setSelectedWardId] = useState("");
  const [selectedPollingCentreId, setSelectedPollingCentreId] =
    useState("");
  const [selectedPollingStreamId, setSelectedPollingStreamId] =
    useState("");

  const [selectedBoundaryId, setSelectedBoundaryId] =
    useState<string | null>(null);
  const [selectedBoundaryLevel, setSelectedBoundaryLevel] =
    useState<GeographyBoundaryLevel | null>(null);

  const [selectionSource, setSelectionSource] =
    useState<GeographySelectionSource>("system");

  const clearBoundary = useCallback(() => {
    setSelectedBoundaryId(null);
    setSelectedBoundaryLevel(null);
  }, []);

  const selectCounty = useCallback(
    (id: string, source: GeographySelectionSource = "explorer") => {
      setSelectedCountyId(id);
      setSelectedConstituencyId("");
      setSelectedWardId("");
      setSelectedPollingCentreId("");
      setSelectedPollingStreamId("");
      clearBoundary();
      setSelectionSource(source);
    },
    [clearBoundary],
  );

  const selectConstituency = useCallback(
    (
      id: string,
      source: GeographySelectionSource = "explorer",
      boundaryId: string | null = null,
    ) => {
      setSelectedConstituencyId(id);
      setSelectedWardId("");
      setSelectedPollingCentreId("");
      setSelectedPollingStreamId("");

      if (source === "map" && boundaryId) {
        setSelectedBoundaryId(boundaryId);
        setSelectedBoundaryLevel("CONSTITUENCY");
      } else {
        clearBoundary();
      }

      setSelectionSource(source);
    },
    [clearBoundary],
  );

  const selectWard = useCallback(
    (
      id: string,
      source: GeographySelectionSource = "explorer",
      boundaryId: string | null = null,
    ) => {
      setSelectedWardId(id);
      setSelectedPollingCentreId("");
      setSelectedPollingStreamId("");

      if (source === "map" && boundaryId) {
        setSelectedBoundaryId(boundaryId);
        setSelectedBoundaryLevel("WARD");
      } else {
        clearBoundary();
      }

      setSelectionSource(source);
    },
    [clearBoundary],
  );

  const selectPollingCentre = useCallback((id: string) => {
    setSelectedPollingCentreId(id);
    setSelectedPollingStreamId("");
    setSelectionSource("explorer");
  }, []);

  const selectPollingStream = useCallback((id: string) => {
    setSelectedPollingStreamId(id);
    setSelectionSource("explorer");
  }, []);

  const selectBoundary = useCallback(
    (id: string, level: GeographyBoundaryLevel) => {
      setSelectedBoundaryId(id);
      setSelectedBoundaryLevel(level);
      setSelectionSource("map");
    },
    [],
  );

  const clearSelection = useCallback(() => {
    setSelectedCountyId("");
    setSelectedConstituencyId("");
    setSelectedWardId("");
    setSelectedPollingCentreId("");
    setSelectedPollingStreamId("");
    clearBoundary();
    setSelectionSource("system");
  }, [clearBoundary]);

  const value = useMemo(
    () => ({
      selectedCountyId,
      selectedConstituencyId,
      selectedWardId,
      selectedPollingCentreId,
      selectedPollingStreamId,
      selectedBoundaryId,
      selectedBoundaryLevel,
      selectionSource,
      selectCounty,
      selectConstituency,
      selectWard,
      selectPollingCentre,
      selectPollingStream,
      selectBoundary,
      clearBoundary,
      clearSelection,
    }),
    [
      selectedCountyId,
      selectedConstituencyId,
      selectedWardId,
      selectedPollingCentreId,
      selectedPollingStreamId,
      selectedBoundaryId,
      selectedBoundaryLevel,
      selectionSource,
      selectCounty,
      selectConstituency,
      selectWard,
      selectPollingCentre,
      selectPollingStream,
      selectBoundary,
      clearBoundary,
      clearSelection,
    ],
  );

  return (
    <GeographySelectionContext.Provider value={value}>
      {children}
    </GeographySelectionContext.Provider>
  );
}

export function useGeographySelection() {
  const context = useContext(GeographySelectionContext);

  if (!context) {
    throw new Error(
      "useGeographySelection must be used inside GeographySelectionProvider.",
    );
  }

  return context;
}
