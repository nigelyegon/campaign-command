
"use client";

import { useAuth } from "@/providers/auth-provider";
import { apiClient } from "@/lib/api-client";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

type Campaign = {
  id: string;
  name: string;
  positionType: string;
  status: string;
  organization?: { name: string };
  _count?: {
    personnel?: number;
    activities?: number;
  };
};

type GeoItem = {
  id: string;
  name: string;
  code: string;
};

type CreateCampaignPayload = {
  name: string;
  positionType: string;
  constituencyId?: string;
  wardIds?: string[];
};

type MetricCardProps = {
  label: string;
  value: string | number;
  caption: string;
  icon: string;
  accent?: boolean;
};

type WardSelectorProps = {
  wards: GeoItem[];
  selectedWardIds: string[];
  loading: boolean;
  constituencySelected: boolean;
  onToggle: (wardId: string) => void;
  onSelectAll: () => void;
  onClear: () => void;
};

// -----------------------------------------------------------------------------
// Constants and utilities
// -----------------------------------------------------------------------------

const POSITION_OPTIONS = [
  { value: "MCA", label: "Member of County Assembly (MCA)" },
  { value: "MP", label: "Member of Parliament (MP)" },
  { value: "WOMAN_REPRESENTATIVE", label: "Woman Representative" },
  { value: "SENATOR", label: "Senator" },
  { value: "GOVERNOR", label: "Governor" },
  { value: "PRESIDENT", label: "President" },
];

const formatLabel = (value: string) =>
  value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const readArrayResponse = async <T,>(response: Response): Promise<T[]> => {
  if (!response.ok) {
    throw new Error("The requested information could not be loaded.");
  }

  const data: unknown = await response.json();
  return Array.isArray(data) ? (data as T[]) : [];
};

// -----------------------------------------------------------------------------
// Reusable components
// -----------------------------------------------------------------------------

function MetricCard({
  label,
  value,
  caption,
  icon,
  accent = false,
}: MetricCardProps) {
  return (
    <article className="campaign-summary-card">
      <div className="campaign-summary-top">
        <span>{label}</span>
        <span
          className={`campaign-summary-icon ${accent ? "campaign-icon-green" : ""
            }`}
          aria-hidden="true"
        >
          {icon}
        </span>
      </div>

      <strong>{value}</strong>

      <span className="campaign-summary-caption">{caption}</span>
    </article>
  );
}

function SectionHeading({
  step,
  title,
  description,
}: {
  step: string;
  title: string;
  description: string;
}) {
  return (
    <div className="campaign-form-section-heading">
      <span className="campaign-step-number">{step}</span>
      <div>
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    </div>
  );
}

function WardSelector({
  wards,
  selectedWardIds,
  loading,
  constituencySelected,
  onToggle,
  onSelectAll,
  onClear,
}: WardSelectorProps) {
  const [search, setSearch] = useState("");

  const selectedWards = useMemo(
    () => wards.filter((ward) => selectedWardIds.includes(ward.id)),
    [wards, selectedWardIds]
  );

  const filteredWards = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return wards;

    return wards.filter(
      (ward) =>
        ward.name.toLowerCase().includes(query) ||
        ward.code.toLowerCase().includes(query)
    );
  }, [wards, search]);

  const allSelected =
    wards.length > 0 && selectedWardIds.length === wards.length;

  useEffect(() => {
    if (!constituencySelected) {
      setSearch("");
    }
  }, [constituencySelected]);

  return (
    <div className="campaign-field campaign-ward-field">
      <div className="campaign-ward-heading">
        <label htmlFor="campaign-ward-search">Target wards</label>

        <span className="campaign-ward-count">
          {selectedWardIds.length} selected
        </span>
      </div>

      {!constituencySelected ? (
        <div className="campaign-ward-empty">
          <span className="campaign-ward-empty-icon" aria-hidden="true">
            ◫
          </span>
          <div>
            <strong>Choose a constituency first</strong>
            <p>Available wards will appear here.</p>
          </div>
        </div>
      ) : (
        <>
          <div className="campaign-ward-toolbar">
            <div className="campaign-ward-search">
              <span aria-hidden="true">⌕</span>
              <input
                id="campaign-ward-search"
                type="search"
                placeholder="Search wards by name or code..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                disabled={loading || wards.length === 0}
              />
            </div>

            <div className="campaign-ward-actions">
              <button
                type="button"
                onClick={onSelectAll}
                disabled={loading || wards.length === 0 || allSelected}
              >
                Select all
              </button>

              <button
                type="button"
                onClick={onClear}
                disabled={selectedWardIds.length === 0}
              >
                Clear
              </button>
            </div>
          </div>

          <div className="campaign-ward-panel">
            {loading ? (
              <div className="campaign-ward-message" role="status">
                <span className="campaign-loading-indicator" />
                <span>Loading wards...</span>
              </div>
            ) : wards.length === 0 ? (
              <div className="campaign-ward-message">
                No wards are available for this constituency.
              </div>
            ) : filteredWards.length === 0 ? (
              <div className="campaign-ward-message">
                No wards match “{search}”.
              </div>
            ) : (
              <div className="campaign-ward-list">
                {filteredWards.map((ward) => {
                  const checked = selectedWardIds.includes(ward.id);

                  return (
                    <label
                      key={ward.id}
                      className={`campaign-ward-option ${checked ? "campaign-ward-option-selected" : ""
                        }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => onToggle(ward.id)}
                      />

                      <span className="campaign-ward-checkbox" aria-hidden="true">
                        {checked ? "✓" : ""}
                      </span>

                      <span className="campaign-ward-option-name">
                        {ward.name}
                      </span>

                      <span className="campaign-ward-code">{ward.code}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {selectedWards.length > 0 && (
            <div className="campaign-selected-wards">
              <div className="campaign-selected-wards-heading">
                <span>Selected coverage</span>
                <span>{selectedWards.length} wards</span>
              </div>

              <div className="campaign-selected-wards-list">
                {selectedWards.map((ward) => (
                  <span key={ward.id} className="campaign-ward-chip">
                    {ward.name}

                    <button
                      type="button"
                      onClick={() => onToggle(ward.id)}
                      aria-label={`Remove ${ward.name}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CampaignCard({
  campaign,
  onOpen,
}: {
  campaign: Campaign;
  onOpen: (id: string) => void;
}) {
  const personnelCount = campaign._count?.personnel ?? 0;
  const activityCount = campaign._count?.activities ?? 0;
  const isActive = campaign.status === "ACTIVE";

  return (
    <button
      type="button"
      className="campaign-card"
      onClick={() => onOpen(campaign.id)}
      aria-label={`Open ${campaign.name} campaign`}
    >
      <div className="campaign-card-top">
        <div className="campaign-card-title">
          <span className="campaign-card-mark">C</span>

          <div className="campaign-card-heading">
            <h3>{campaign.name}</h3>
            <span className="campaign-position">
              {formatLabel(campaign.positionType)}
            </span>
          </div>
        </div>

        <span
          className={`campaign-status ${isActive
              ? "campaign-status-active"
              : "campaign-status-inactive"
            }`}
        >
          <span />
          {formatLabel(campaign.status)}
        </span>
      </div>

      <div className="campaign-card-metrics">
        <div className="campaign-metric">
          <span className="campaign-metric-icon">♙</span>
          <div>
            <strong>{personnelCount.toLocaleString()}</strong>
            <span>Personnel</span>
          </div>
        </div>

        <div className="campaign-metric">
          <span className="campaign-metric-icon">▤</span>
          <div>
            <strong>{activityCount.toLocaleString()}</strong>
            <span>Activities</span>
          </div>
        </div>
      </div>

      <div className="campaign-card-footer">
        <span>Open campaign workspace</span>
        <span className="campaign-card-arrow">→</span>
      </div>
    </button>
  );
}

// -----------------------------------------------------------------------------
// Dashboard page
// -----------------------------------------------------------------------------

export default function DashboardPage() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();

  // Dashboard data
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [counties, setCounties] = useState<GeoItem[]>([]);
  const [constituencies, setConstituencies] = useState<GeoItem[]>([]);
  const [wards, setWards] = useState<GeoItem[]>([]);

  // Loading and feedback
  const [loading, setLoading] = useState(true);
  const [loadingConstituencies, setLoadingConstituencies] = useState(false);
  const [loadingWards, setLoadingWards] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Form fields
  const [name, setName] = useState("");
  const [positionType, setPositionType] = useState("MP");

  // Geographic selections
  const [selectedCounty, setSelectedCounty] = useState("");
  const [selectedConstituency, setSelectedConstituency] = useState("");
  const [selectedWardIds, setSelectedWardIds] = useState<string[]>([]);

  // ---------------------------------------------------------------------------
  // Initial dashboard data
  // ---------------------------------------------------------------------------

  useEffect(() => {
    let active = true;

    async function loadDashboard() {
      setLoading(true);

      try {
        const [campaignResponse, countyResponse] = await Promise.all([
          apiClient("/campaigns"),
          apiClient("/geography/counties"),
        ]);

        const campaignData = await readArrayResponse<Campaign>(
          campaignResponse
        );
        console.table(
          campaignData.map((campaign) => ({
            name: campaign.name,
            personnel: campaign._count?.personnel,
            activities: campaign._count?.activities,
          }))
        );

        const countyData = countyResponse.ok
          ? await readArrayResponse<GeoItem>(countyResponse)
          : [];

        if (active) {
          setCampaigns(campaignData);
          setCounties(countyData);
        }

        if (!countyResponse.ok) {
          console.error("Unable to load counties.");
        }
      } catch (err) {
        console.error("Failed to load dashboard data:", err);

        if (active) {
          setError(
            getErrorMessage(
              err,
              "Unable to load your campaigns. Please try again."
            )
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    if (user) {
      void loadDashboard();
    } else if (!authLoading) {
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [user, authLoading]);

  // ---------------------------------------------------------------------------
  // Load constituencies for the selected county
  // ---------------------------------------------------------------------------

  useEffect(() => {
    let active = true;

    if (!selectedCounty) {
      setConstituencies([]);
      setLoadingConstituencies(false);
      return;
    }

    async function loadConstituencies() {
      setLoadingConstituencies(true);
      setConstituencies([]);

      try {
        const response = await apiClient(
          `/geography/counties/${selectedCounty}/constituencies`
        );

        const data = await readArrayResponse<GeoItem>(response);

        if (active) setConstituencies(data);
      } catch (err) {
        console.error("Failed to load constituencies:", err);

        if (active) {
          setConstituencies([]);
          setError(
            getErrorMessage(err, "Unable to load constituencies.")
          );
        }
      } finally {
        if (active) setLoadingConstituencies(false);
      }
    }

    void loadConstituencies();

    return () => {
      active = false;
    };
  }, [selectedCounty]);

  // ---------------------------------------------------------------------------
  // Load wards for the selected constituency
  // ---------------------------------------------------------------------------

  useEffect(() => {
    let active = true;

    if (!selectedConstituency) {
      setWards([]);
      setLoadingWards(false);
      return;
    }

    async function loadWards() {
      setLoadingWards(true);
      setWards([]);

      try {
        const response = await apiClient(
          `/geography/constituencies/${selectedConstituency}/wards`
        );

        const data = await readArrayResponse<GeoItem>(response);

        if (active) setWards(data);
      } catch (err) {
        console.error("Failed to load wards:", err);

        if (active) {
          setWards([]);
          setError(getErrorMessage(err, "Unable to load wards."));
        }
      } finally {
        if (active) setLoadingWards(false);
      }
    }

    void loadWards();

    return () => {
      active = false;
    };
  }, [selectedConstituency]);

  // ---------------------------------------------------------------------------
  // Geographic selection handlers
  // ---------------------------------------------------------------------------

  const handleCountyChange = (countyId: string) => {
    setSelectedCounty(countyId);
    setSelectedConstituency("");
    setSelectedWardIds([]);
    setConstituencies([]);
    setWards([]);
    setError("");
  };

  const handleConstituencyChange = (constituencyId: string) => {
    setSelectedConstituency(constituencyId);
    setSelectedWardIds([]);
    setWards([]);
    setError("");
  };

  const toggleWard = (wardId: string) => {
    setSelectedWardIds((current) =>
      current.includes(wardId)
        ? current.filter((id) => id !== wardId)
        : [...current, wardId]
    );
  };

  const selectAllWards = () => {
    setSelectedWardIds(wards.map((ward) => ward.id));
  };

  const clearSelectedWards = () => {
    setSelectedWardIds([]);
  };

  // ---------------------------------------------------------------------------
  // Form reset and visibility
  // ---------------------------------------------------------------------------

  const resetForm = () => {
    setName("");
    setPositionType("MP");

    setSelectedCounty("");
    setSelectedConstituency("");
    setSelectedWardIds([]);

    setConstituencies([]);
    setWards([]);

    setError("");
    setSuccess("");
  };

  const openCreateForm = () => {
    setError("");
    setSuccess("");
    setIsCreating(true);
  };

  const closeCreateForm = () => {
    if (isSubmitting) return;

    setIsCreating(false);
    resetForm();
  };

  // ---------------------------------------------------------------------------
  // Create campaign
  // ---------------------------------------------------------------------------

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const campaignName = name.trim();

    if (campaignName.length < 2) {
      setError("Campaign name must contain at least 2 characters.");
      return;
    }

    if (campaignName.length > 100) {
      setError("Campaign name cannot exceed 100 characters.");
      return;
    }

    if (
      selectedWardIds.length > 0 &&
      !selectedConstituency
    ) {
      setError("Select a constituency before selecting target wards.");
      return;
    }

    setIsSubmitting(true);
    setError("");
    setSuccess("");

    try {
      const payload: CreateCampaignPayload = {
        name: campaignName,
        positionType,
      };

      if (selectedConstituency) {
        payload.constituencyId = selectedConstituency;
      }

      if (selectedWardIds.length > 0) {
        payload.wardIds = selectedWardIds;
      }

      const response = await apiClient("/campaigns", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);

        const message = Array.isArray(result?.message)
          ? result.message.join(", ")
          : result?.message;

        throw new Error(
          message || "Campaign creation failed. Please try again."
        );
      }

      const newCampaign = (await response.json()) as Campaign;

      const normalizedCampaign: Campaign = {
        ...newCampaign,
        _count: {
          personnel: newCampaign._count?.personnel ?? 0,
          activities: newCampaign._count?.activities ?? 0,
        },
      };

      setCampaigns((current) => [
        normalizedCampaign,
        ...current.filter((campaign) => campaign.id !== newCampaign.id),
      ]);

      setIsCreating(false);
      resetForm();
      setSuccess("Your campaign has been created successfully.");
    } catch (err) {
      console.error("Failed to create campaign:", err);

      setError(
        getErrorMessage(
          err,
          "Unable to create campaign. Please try again."
        )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Dashboard metrics
  // ---------------------------------------------------------------------------

  const activeCampaigns = useMemo(
    () =>
      campaigns.filter((campaign) => campaign.status === "ACTIVE").length,
    [campaigns]
  );

  const totalPersonnel = useMemo(
    () =>
      campaigns.reduce(
        (total, campaign) =>
          total + (campaign._count?.personnel ?? 0),
        0
      ),
    [campaigns]
  );

  const totalActivities = useMemo(
    () =>
      campaigns.reduce(
        (total, campaign) =>
          total + (campaign._count?.activities ?? 0),
        0
      ),
    [campaigns]
  );

  // ---------------------------------------------------------------------------
  // Loading and authentication states
  // ---------------------------------------------------------------------------

  if (authLoading || loading) {
    return (
      <main className="module-page campaign-overview">
        <div className="campaign-loading" role="status">
          <span className="campaign-loading-indicator" />
          <p>Preparing your campaign workspace...</p>
        </div>
      </main>
    );
  }

  if (!user) return null;

  // ---------------------------------------------------------------------------
  // Dashboard
  // ---------------------------------------------------------------------------

  return (
    <main className="module-page campaign-overview">
      {/* Page header */}
      <header className="campaign-overview-header">
        <div className="campaign-overview-heading">
          <div className="campaign-breadcrumb">
            <span className="td-breadcrumb-current" aria-current="page">
        Workspace
      </span>
            <span className="campaign-breadcrumb-divider">/</span>
            <strong>Campaigns</strong>
          </div>

          <h1>Campaign overview</h1>

          <p>
            Your central workspace for campaign operations, geographic
            coverage and field team coordination.
          </p>
        </div>

        <button
          type="button"
          className={`campaign-primary-button ${isCreating ? "campaign-button-muted" : ""
            }`}
          onClick={isCreating ? closeCreateForm : openCreateForm}
          disabled={isSubmitting}
        >
          <span className="campaign-button-icon" aria-hidden="true">
            {isCreating ? "×" : "+"}
          </span>
          {isCreating ? "Close form" : "Create campaign"}
        </button>
      </header>

      {/* Feedback messages */}
      {error && (
        <div className="campaign-alert" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}

      {success && (
        <div className="campaign-success" role="status">
          <span>{success}</span>
          <button type="button" onClick={() => setSuccess("")}>
            Dismiss
          </button>
        </div>
      )}

      {/* Summary metrics */}
      <section
        className="campaign-summary-grid"
        aria-label="Workspace summary"
      >
        <MetricCard
          label="Total campaigns"
          value={campaigns.length}
          caption="Campaigns in your workspace"
          icon="◫"
        />

        <MetricCard
          label="Active campaigns"
          value={activeCampaigns}
          caption="Currently marked active"
          icon="↗"
          accent
        />

        <MetricCard
          label="Field personnel"
          value={totalPersonnel.toLocaleString()}
          caption="Across your campaigns"
          icon="♙"
        />

        <MetricCard
          label="Activities"
          value={totalActivities.toLocaleString()}
          caption="Recorded campaign activities"
          icon="▤"
        />
      </section>

      {/* Campaign creation form */}
      {isCreating && (
        <section className="campaign-form-panel">
          <div className="campaign-section-heading">
            <div>
              <span className="campaign-eyebrow">NEW WORKSPACE</span>
              <h2>Create a campaign</h2>
              <p>
                Configure the campaign identity and define its initial
                geographic coverage.
              </p>
            </div>

            <span className="campaign-section-icon" aria-hidden="true">
              +
            </span>
          </div>

          <form onSubmit={handleCreate}>
            {/* Campaign details */}
            <div className="campaign-form-section">
              <SectionHeading
                step="01"
                title="Campaign details"
                description="Set the campaign name and elective position."
              />

              <div className="campaign-form-grid campaign-form-grid-two">
                <div className="campaign-field">
                  <label htmlFor="campaign-name">Campaign name</label>
                  <input
                    id="campaign-name"
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                    minLength={2}
                    maxLength={100}
                    placeholder="e.g. Nairobi 2027"
                    autoComplete="off"
                  />
                  <small>Use a clear name your team will recognise.</small>
                </div>

                <div className="campaign-field">
                  <label htmlFor="campaign-position">
                    Elective position
                  </label>
                  <select
                    id="campaign-position"
                    value={positionType}
                    onChange={(event) =>
                      setPositionType(event.target.value)
                    }
                  >
                    {POSITION_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="campaign-form-divider" />

            {/* Geographic coverage */}
            <div className="campaign-form-section">
              <SectionHeading
                step="02"
                title="Geographic coverage"
                description="Optionally define the county, constituency and one or more target wards."
              />

              <div className="campaign-form-grid campaign-form-grid-three">
                <div className="campaign-field">
                  <label htmlFor="campaign-county">County</label>
                  <select
                    id="campaign-county"
                    value={selectedCounty}
                    onChange={(event) =>
                      handleCountyChange(event.target.value)
                    }
                  >
                    <option value="">All counties / Not specified</option>

                    {counties.map((county) => (
                      <option key={county.id} value={county.id}>
                        {county.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="campaign-field">
                  <label htmlFor="campaign-constituency">
                    Constituency
                  </label>
                  <select
                    id="campaign-constituency"
                    value={selectedConstituency}
                    onChange={(event) =>
                      handleConstituencyChange(event.target.value)
                    }
                    disabled={!selectedCounty || loadingConstituencies}
                  >
                    <option value="">
                      {loadingConstituencies
                        ? "Loading constituencies..."
                        : "All constituencies"}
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

                  {loadingConstituencies && (
                    <small role="status">
                      Loading constituencies...
                    </small>
                  )}
                </div>

                <WardSelector
                  wards={wards}
                  selectedWardIds={selectedWardIds}
                  loading={loadingWards}
                  constituencySelected={Boolean(selectedConstituency)}
                  onToggle={toggleWard}
                  onSelectAll={selectAllWards}
                  onClear={clearSelectedWards}
                />
              </div>

              <div className="campaign-coverage-note">
                <span aria-hidden="true">i</span>
                <p>
                  Geographic selections are optional. Selecting a
                  constituency without selecting wards creates a
                  constituency-level campaign. Selecting wards targets
                  only the chosen wards within that constituency.
                </p>
              </div>
            </div>

            {/* Form actions */}
            <div className="campaign-form-actions">
              <button
                type="button"
                className="campaign-secondary-button"
                onClick={closeCreateForm}
                disabled={isSubmitting}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="campaign-primary-button"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Creating campaign..." : "Create campaign"}

                {!isSubmitting && <span aria-hidden="true">→</span>}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Campaign portfolio */}
      <section className="campaign-list-section">
        <div className="campaign-list-heading">
          <div>
            <span className="campaign-eyebrow">YOUR WORKSPACE</span>
            <h2>Campaign portfolio</h2>
            <p>
              Select a campaign to manage its personnel, activities and
              operations.
            </p>
          </div>

          <span className="campaign-count">
            {campaigns.length}{" "}
            {campaigns.length === 1 ? "campaign" : "campaigns"}
          </span>
        </div>

        {campaigns.length === 0 ? (
          <div className="campaign-empty-state">
            <div className="campaign-empty-icon" aria-hidden="true">
              +
            </div>

            <span className="campaign-eyebrow">GET STARTED</span>
            <h3>Your campaign workspace is ready</h3>

            <p>
              Create your first campaign to start organising geographic
              coverage, field personnel and campaign activities.
            </p>

            {!isCreating && (
              <button
                type="button"
                className="campaign-primary-button"
                onClick={openCreateForm}
              >
                Create your first campaign
                <span aria-hidden="true">→</span>
              </button>
            )}
          </div>
        ) : (
          <div className="campaign-card-grid">
            {campaigns.map((campaign) => (
              <CampaignCard
                key={campaign.id}
                campaign={campaign}
                onOpen={(id) =>
                  router.push(`/dashboard/campaigns/${id}`)
                }
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
