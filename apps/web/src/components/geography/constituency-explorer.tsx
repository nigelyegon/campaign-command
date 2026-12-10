
"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import { apiClient } from "@/lib/api-client";
import { useGeographySelection } from "./geography-selection-provider";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

type County = {
  id: string;
  code: string;
  name: string;
};

type Constituency = {
  id: string;
  code: string;
  officialCode: string | null;
  name: string;
};

type Ward = {
  id: string;
  code: string;
  officialCode: string | null;
  name: string;
};

type PollingCentre = {
  id: string;
  code: string;
  name: string;
};

type PollingStream = {
  id: string;
  code: string;
  name: string | null;
  isActive: boolean;
};

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export function ConstituencyExplorer() {
  const {
    selectedCountyId,
    selectedConstituencyId,
    selectedWardId,
    selectedPollingCentreId,
    selectedPollingStreamId,
    selectCounty,
    selectConstituency,
    selectWard,
    selectPollingCentre,
    selectPollingStream,
  } = useGeographySelection();

  // ---------------------------------------------------------------------------
  // Data
  // ---------------------------------------------------------------------------

  const [counties, setCounties] = useState<County[]>([]);
  const [constituencies, setConstituencies] =
    useState<Constituency[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [pollingCentres, setPollingCentres] =
    useState<PollingCentre[]>([]);
  const [pollingStreams, setPollingStreams] =
    useState<PollingStream[]>([]);

  // ---------------------------------------------------------------------------
  // Loading and error state
  // ---------------------------------------------------------------------------

  const [loadingCounties, setLoadingCounties] = useState(true);
  const [loadingConstituencies, setLoadingConstituencies] =
    useState(false);
  const [loadingWards, setLoadingWards] = useState(false);
  const [loadingPollingCentres, setLoadingPollingCentres] =
    useState(false);
  const [loadingPollingStreams, setLoadingPollingStreams] =
    useState(false);

  const [error, setError] = useState<string | null>(null);
  const [retryVersion, setRetryVersion] = useState(0);

  // ---------------------------------------------------------------------------
  // Selected records
  // ---------------------------------------------------------------------------

  const selectedCounty = counties.find(
    (county) => county.id === selectedCountyId,
  );

  const selectedConstituency = constituencies.find(
    (constituency) => constituency.id === selectedConstituencyId,
  );

  const selectedWard = wards.find(
    (ward) => ward.id === selectedWardId,
  );

  const selectedPollingCentre = pollingCentres.find(
    (centre) => centre.id === selectedPollingCentreId,
  );

  // ---------------------------------------------------------------------------
  // Load counties
  // ---------------------------------------------------------------------------

  const loadCounties = useCallback(async () => {
    const controller = new AbortController();

    setLoadingCounties(true);
    setError(null);

    try {
      const response = await apiClient(
        "/geography/counties",
        {
          signal: controller.signal,
        },
      );

      if (!response.ok) {
        throw new Error(
          `Unable to load counties (${response.status}).`,
        );
      }

      const result = (await response.json()) as County[];

      setCounties(result);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load counties.",
      );
    } finally {
      setLoadingCounties(false);
    }
  }, []);

  useEffect(() => {
    void loadCounties();
  }, [loadCounties, retryVersion]);

  // ---------------------------------------------------------------------------
  // Ensure a valid county is selected
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (counties.length === 0) return;

    const currentCountyExists = counties.some(
      (county) => county.id === selectedCountyId,
    );

    if (!currentCountyExists) {
      selectCounty(counties[0].id, "system");
    }
  }, [
    counties,
    selectedCountyId,
    selectCounty,
  ]);

  // ---------------------------------------------------------------------------
  // Load constituencies
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (!selectedCountyId) {
      setConstituencies([]);
      setLoadingConstituencies(false);
      return;
    }

    const controller = new AbortController();

    async function loadConstituencies() {
      setLoadingConstituencies(true);
      setError(null);
      setConstituencies([]);

      try {
        const response = await apiClient(
          `/geography/counties/${selectedCountyId}/constituencies`,
          {
            signal: controller.signal,
          },
        );

        if (!response.ok) {
          throw new Error(
            `Unable to load constituencies (${response.status}).`,
          );
        }

        const result =
          (await response.json()) as Constituency[];

        if (controller.signal.aborted) return;

        setConstituencies(result);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load constituencies.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingConstituencies(false);
        }
      }
    }

    void loadConstituencies();

    return () => controller.abort();
  }, [
    selectedCountyId,
    retryVersion,
  ]);

  // ---------------------------------------------------------------------------
  // Load wards
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (!selectedConstituencyId) {
      setWards([]);
      setLoadingWards(false);
      return;
    }

    const controller = new AbortController();

    async function loadWards() {
      setLoadingWards(true);
      setError(null);
      setWards([]);

      try {
        const response = await apiClient(
          `/geography/constituencies/${selectedConstituencyId}/wards`,
          {
            signal: controller.signal,
          },
        );

        if (!response.ok) {
          throw new Error(
            `Unable to load wards (${response.status}).`,
          );
        }

        const result = (await response.json()) as Ward[];

        if (controller.signal.aborted) return;

        setWards(result);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load wards.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingWards(false);
        }
      }
    }

    void loadWards();

    return () => controller.abort();
  }, [
    selectedConstituencyId,
    retryVersion,
  ]);

  // ---------------------------------------------------------------------------
  // Load polling centres
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (!selectedWardId) {
      setPollingCentres([]);
      setLoadingPollingCentres(false);
      return;
    }

    const controller = new AbortController();

    async function loadPollingCentres() {
      setLoadingPollingCentres(true);
      setError(null);
      setPollingCentres([]);

      try {
        const response = await apiClient(
          `/geography/wards/${selectedWardId}/polling-centres`,
          {
            signal: controller.signal,
          },
        );

        if (!response.ok) {
          throw new Error(
            `Unable to load polling centres (${response.status}).`,
          );
        }

        const result =
          (await response.json()) as PollingCentre[];

        if (controller.signal.aborted) return;

        setPollingCentres(result);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load polling centres.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingPollingCentres(false);
        }
      }
    }

    void loadPollingCentres();

    return () => controller.abort();
  }, [
    selectedWardId,
    retryVersion,
  ]);

  // ---------------------------------------------------------------------------
  // Load polling streams
  // ---------------------------------------------------------------------------

  useEffect(() => {
    if (!selectedPollingCentreId) {
      setPollingStreams([]);
      setLoadingPollingStreams(false);
      return;
    }

    const controller = new AbortController();

    async function loadPollingStreams() {
      setLoadingPollingStreams(true);
      setError(null);
      setPollingStreams([]);

      try {
        const response = await apiClient(
          `/geography/polling-centres/${selectedPollingCentreId}/streams`,
          {
            signal: controller.signal,
          },
        );

        if (!response.ok) {
          throw new Error(
            `Unable to load polling streams (${response.status}).`,
          );
        }

        const result =
          (await response.json()) as PollingStream[];

        if (controller.signal.aborted) return;

        setPollingStreams(result);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") {
          return;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Unable to load polling streams.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoadingPollingStreams(false);
        }
      }
    }

    void loadPollingStreams();

    return () => controller.abort();
  }, [
    selectedPollingCentreId,
    retryVersion,
  ]);

  // ---------------------------------------------------------------------------
  // Selection handlers
  // ---------------------------------------------------------------------------

  const handleCountyChange = useCallback(
    (countyId: string) => {
      if (!countyId) return;

      selectCounty(countyId, "explorer");

      setConstituencies([]);
      setWards([]);
      setPollingCentres([]);
      setPollingStreams([]);
      setError(null);
    },
    [selectCounty],
  );

  const handleConstituencyChange = useCallback(
    (constituencyId: string) => {
      if (!constituencyId) return;

      selectConstituency(
        constituencyId,
        "explorer",
      );

      setWards([]);
      setPollingCentres([]);
      setPollingStreams([]);
      setError(null);
    },
    [selectConstituency],
  );

  const handleWardChange = useCallback(
    (wardId: string) => {
      if (!wardId) return;

      // The provider clears polling centre and stream selections.
      // The map listens to selectedWardId and resolves its boundary.
      selectWard(
        wardId,
        "explorer",
      );

      setPollingCentres([]);
      setPollingStreams([]);
      setError(null);
    },
    [selectWard],
  );

  const handlePollingCentreChange = useCallback(
    (centreId: string) => {
      if (!centreId) return;

      selectPollingCentre(centreId);
      setPollingStreams([]);
      setError(null);
    },
    [selectPollingCentre],
  );

  const handlePollingStreamChange = useCallback(
    (streamId: string) => {
      if (!streamId) return;

      selectPollingStream(streamId);
      setError(null);
    },
    [selectPollingStream],
  );

  // ---------------------------------------------------------------------------
  // Retry
  // ---------------------------------------------------------------------------

  const handleRetry = useCallback(() => {
    setError(null);
    setRetryVersion((version) => version + 1);
  }, []);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <section className="constituency-explorer">
      {/* Header */}
      <div className="constituency-explorer-heading">
        <div>
          <div className="geography-eyebrow">
            ADMINISTRATIVE DIRECTORY
          </div>

          <h2>Geographic hierarchy</h2>

          <p>
            Explore official IEBC administrative records down to
            individual polling streams.
          </p>
        </div>

        <div className="constituency-total">
          <strong>
            {loadingConstituencies
              ? "..."
              : constituencies.length}
          </strong>

          <span>Constituencies</span>
        </div>
      </div>

      {/* Hierarchy selectors */}
      <div className="geography-hierarchy-selectors">
        {/* County */}
        <div className="constituency-filter">
          <label htmlFor="geography-county-select">
            County
          </label>

          <select
            id="geography-county-select"
            value={selectedCountyId}
            onChange={(event) =>
              handleCountyChange(event.target.value)
            }
            disabled={
              loadingCounties ||
              counties.length === 0
            }
          >
            {loadingCounties && (
              <option value="">
                Loading counties...
              </option>
            )}

            {!loadingCounties &&
              counties.length === 0 && (
                <option value="">
                  No counties available
                </option>
              )}

            {counties.map((county) => (
              <option
                key={county.id}
                value={county.id}
              >
                {county.name}
              </option>
            ))}
          </select>

          {selectedCounty && (
            <span className="constituency-county-code">
              Code: {selectedCounty.code}
            </span>
          )}
        </div>

        {/* Constituency */}
        <div className="constituency-filter">
          <label htmlFor="geography-constituency-select">
            Constituency
          </label>

          <select
            id="geography-constituency-select"
            value={selectedConstituencyId}
            onChange={(event) =>
              handleConstituencyChange(event.target.value)
            }
            disabled={
              loadingConstituencies ||
              constituencies.length === 0 ||
              !selectedCountyId
            }
          >
            <option value="">
              {loadingConstituencies
                ? "Loading constituencies..."
                : "Select constituency"}
            </option>

            {constituencies.map((constituency) => (
              <option
                key={constituency.id}
                value={constituency.id}
              >
                {constituency.name}
              </option>
            ))}
          </select>
        </div>

        {/* Ward */}
        <div className="constituency-filter">
          <label htmlFor="geography-ward-select">
            Ward
          </label>

          <select
            id="geography-ward-select"
            value={selectedWardId}
            onChange={(event) =>
              handleWardChange(event.target.value)
            }
            disabled={
              loadingWards ||
              wards.length === 0 ||
              !selectedConstituencyId
            }
          >
            <option value="">
              {loadingWards
                ? "Loading wards..."
                : "Select ward"}
            </option>

            {wards.map((ward) => (
              <option
                key={ward.id}
                value={ward.id}
              >
                {ward.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div
          className="constituency-error"
          role="alert"
        >
          <span>{error}</span>

          <button
            type="button"
            onClick={handleRetry}
          >
            Retry
          </button>
        </div>
      )}

      {/* Ward directory */}
      {loadingWards && (
        <div className="constituency-empty">
          Loading wards...
        </div>
      )}

      {!loadingWards && wards.length > 0 && (
        <div className="geography-hierarchy-section">
          <div className="geography-hierarchy-section-heading">
            <div>
              <span>WARD DIRECTORY</span>
              <h3>
                {selectedConstituency?.name}
              </h3>
            </div>

            <strong>
              {wards.length} wards
            </strong>
          </div>

          <div className="constituency-grid">
            {wards.map((ward, index) => {
              const isSelected =
                selectedWardId === ward.id;

              return (
                <button
                  type="button"
                  className={`constituency-card geography-ward-card ${
                    isSelected ? "selected" : ""
                  }`}
                  key={ward.id}
                  onClick={() =>
                    handleWardChange(ward.id)
                  }
                  aria-pressed={isSelected}
                >
                  <div className="constituency-card-number">
                    {String(index + 1).padStart(2, "0")}
                  </div>

                  <div className="constituency-card-content">
                    <strong>{ward.name}</strong>

                    <span>
                      IEBC code:{" "}
                      {ward.officialCode ?? ward.code}
                    </span>
                  </div>

                  <span className="constituency-card-arrow">
                    ›
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Polling centres */}
      {selectedWardId && (
        <div className="geography-hierarchy-section geography-polling-section">
          <div className="geography-hierarchy-section-heading">
            <div>
              <span>POLLING CENTRES</span>

              <h3>
                {selectedWard?.name ?? "Selected ward"}
              </h3>
            </div>

            <strong>
              {loadingPollingCentres
                ? "..."
                : pollingCentres.length}{" "}
              centres
            </strong>
          </div>

          {loadingPollingCentres && (
            <div className="constituency-empty">
              Loading polling centres...
            </div>
          )}

          {!loadingPollingCentres &&
            !error &&
            pollingCentres.length === 0 && (
              <div className="constituency-empty">
                No polling centres are currently recorded
                for this ward.
              </div>
            )}

          {!loadingPollingCentres &&
            pollingCentres.length > 0 && (
              <div className="geography-polling-list">
                {pollingCentres.map((centre) => {
                  const isSelected =
                    selectedPollingCentreId === centre.id;

                  return (
                    <button
                      type="button"
                      key={centre.id}
                      className={`geography-polling-card ${
                        isSelected ? "selected" : ""
                      }`}
                      onClick={() =>
                        handlePollingCentreChange(centre.id)
                      }
                      aria-pressed={isSelected}
                    >
                      <div className="constituency-card-number">
                        <span className="geography-centre-marker">
                          P
                        </span>
                      </div>

                      <div className="constituency-card-content">
                        <strong>{centre.name}</strong>

                        <span>
                          Centre code: {centre.code}
                        </span>
                      </div>

                      <span className="constituency-card-arrow">
                        ›
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
        </div>
      )}

      {/* Polling streams */}
      {selectedPollingCentreId && (
        <div className="geography-hierarchy-section geography-stream-section">
          <div className="geography-hierarchy-section-heading">
            <div>
              <span>POLLING STREAMS</span>

              <h3>
                {selectedPollingCentre?.name ??
                  "Selected polling centre"}
              </h3>
            </div>

            <strong>
              {loadingPollingStreams
                ? "..."
                : pollingStreams.length}{" "}
              streams
            </strong>
          </div>

          {loadingPollingStreams && (
            <div className="constituency-empty">
              Loading polling streams...
            </div>
          )}

          {!loadingPollingStreams &&
            !error &&
            pollingStreams.length === 0 && (
              <div className="constituency-empty">
                No polling streams have been recorded
                for this centre.
              </div>
            )}

          {!loadingPollingStreams &&
            pollingStreams.length > 0 && (
              <div className="geography-stream-list">
                {pollingStreams.map((stream) => {
                  const isSelected =
                    selectedPollingStreamId === stream.id;

                  return (
                    <button
                      type="button"
                      className={`geography-stream-card ${
                        isSelected ? "selected" : ""
                      }`}
                      key={stream.id}
                      onClick={() =>
                        handlePollingStreamChange(stream.id)
                      }
                      aria-pressed={isSelected}
                    >
                      <div className="geography-stream-icon">
                        {stream.code}
                      </div>

                      <div className="constituency-card-content">
                        <strong>
                          {stream.name ||
                            `Stream ${stream.code}`}
                        </strong>

                        <span>
                          Stream code: {stream.code}
                        </span>
                      </div>

                      <span
                        className={`geography-stream-status ${
                          stream.isActive
                            ? "active"
                            : "inactive"
                        }`}
                      >
                        {stream.isActive
                          ? "Active"
                          : "Inactive"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
        </div>
      )}

      {/* Source note */}
      <div className="constituency-source-note">
        Polling centres represent physical locations.
        Polling streams are individual units within those
        locations. Official IEBC constituency and ward
        records remain separate from OCHA operational
        sub-county boundaries.
      </div>
    </section>
  );
}
