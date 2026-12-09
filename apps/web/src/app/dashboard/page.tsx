
"use client";

import { useAuth } from "@/providers/auth-provider";
import { apiClient } from "@/lib/api-client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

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

export default function DashboardPage() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();

  // Campaign workspace
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Campaign form
  const [name, setName] = useState("");
  const [positionType, setPositionType] = useState("MP");

  // Geographic data
  const [counties, setCounties] = useState<GeoItem[]>([]);
  const [constituencies, setConstituencies] = useState<GeoItem[]>([]);
  const [wards, setWards] = useState<GeoItem[]>([]);

  // Geographic selections
  const [selectedCounty, setSelectedCounty] = useState("");
  const [selectedConstituency, setSelectedConstituency] = useState("");
  const [selectedWardIds, setSelectedWardIds] = useState<string[]>([]);

  // Geographic loading states
  const [loadingConstituencies, setLoadingConstituencies] = useState(false);
  const [loadingWards, setLoadingWards] = useState(false);

  // ---------------------------------------------------------------------------
  // Initial dashboard data
  // ---------------------------------------------------------------------------

  useEffect(() => {
    let active = true;

    const fetchDashboardData = async () => {
      try {
        const [campaignResponse, countyResponse] = await Promise.all([
          apiClient("/campaigns"),
          apiClient("/geography/counties"),
        ]);

        if (!campaignResponse.ok) {
          throw new Error("Unable to load campaigns.");
        }

        const campaignData = await campaignResponse.json();

        if (active) {
          setCampaigns(Array.isArray(campaignData) ? campaignData : []);
        }

        if (countyResponse.ok) {
          const countyData = await countyResponse.json();

          if (active) {
            setCounties(Array.isArray(countyData) ? countyData : []);
          }
        } else {
          console.error("Unable to load counties.");
        }
      } catch (err) {
        console.error("Failed to fetch dashboard data", err);

        if (active) {
          setError("Unable to load your campaigns. Please try again.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    if (user) {
      fetchDashboardData();
    } else if (!authLoading) {
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [user, authLoading]);

  // ---------------------------------------------------------------------------
  // Load constituencies when the selected county changes
  // ---------------------------------------------------------------------------

  useEffect(() => {
    let active = true;

    if (!selectedCounty) {
      setConstituencies([]);
      setLoadingConstituencies(false);
      return;
    }

    const fetchConstituencies = async () => {
      setLoadingConstituencies(true);
      setConstituencies([]);

      try {
        const response = await apiClient(
          `/geography/counties/${selectedCounty}/constituencies`
        );

        if (!response.ok) {
          throw new Error("Failed to load constituencies.");
        }

        const data = await response.json();

        if (active) {
          setConstituencies(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        console.error("Failed to fetch constituencies", err);

        if (active) {
          setConstituencies([]);
          setError("Unable to load constituencies.");
        }
      } finally {
        if (active) {
          setLoadingConstituencies(false);
        }
      }
    };

    fetchConstituencies();

    return () => {
      active = false;
    };
  }, [selectedCounty]);

  // ---------------------------------------------------------------------------
  // Load wards when the selected constituency changes
  // ---------------------------------------------------------------------------

  useEffect(() => {
    let active = true;

    if (!selectedConstituency) {
      setWards([]);
      setLoadingWards(false);
      return;
    }

    const fetchWards = async () => {
      setLoadingWards(true);
      setWards([]);

      try {
        const response = await apiClient(
          `/geography/constituencies/${selectedConstituency}/wards`
        );

        if (!response.ok) {
          throw new Error("Failed to load wards.");
        }

        const data = await response.json();

        if (active) {
          setWards(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        console.error("Failed to fetch wards", err);

        if (active) {
          setWards([]);
          setError("Unable to load wards.");
        }
      } finally {
        if (active) {
          setLoadingWards(false);
        }
      }
    };

    fetchWards();

    return () => {
      active = false;
    };
  }, [selectedConstituency]);

  // ---------------------------------------------------------------------------
  // Geographic selection helpers
  // ---------------------------------------------------------------------------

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

  // ---------------------------------------------------------------------------
  // Form reset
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
  };

  // ---------------------------------------------------------------------------
  // Campaign creation
  // ---------------------------------------------------------------------------

  const handleCreate = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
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

    setIsSubmitting(true);
    setError("");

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

        throw new Error(
          result?.message ||
            "Campaign creation failed. Please try again."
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

      setCampaigns((current) => [normalizedCampaign, ...current]);

      setIsCreating(false);
      resetForm();
    } catch (err) {
      console.error("Failed to create campaign", err);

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

  const activeCampaigns = campaigns.filter(
    (campaign) => campaign.status === "ACTIVE"
  ).length;

  const totalPersonnel = campaigns.reduce(
    (total, campaign) => total + (campaign._count?.personnel ?? 0),
    0
  );

  const totalActivities = campaigns.reduce(
    (total, campaign) => total + (campaign._count?.activities ?? 0),
    0
  );

  // ---------------------------------------------------------------------------
  // Loading and authentication states
  // ---------------------------------------------------------------------------

  if (authLoading || loading) {
    return (
      <main className="module-page campaign-overview">
        <div className="campaign-loading">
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
            <span>Workspace</span>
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
          className={`campaign-primary-button ${
            isCreating ? "campaign-button-muted" : ""
          }`}
          onClick={() => {
            setError("");
            setIsCreating((current) => !current);
          }}
        >
          <span className="campaign-button-icon">
            {isCreating ? "×" : "+"}
          </span>
          {isCreating ? "Close form" : "Create campaign"}
        </button>
      </header>

      {/* Feedback */}
      {error && (
        <div className="campaign-alert" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}

      {/* Workspace summary */}
      <section
        className="campaign-summary-grid"
        aria-label="Workspace summary"
      >
        <article className="campaign-summary-card">
          <div className="campaign-summary-top">
            <span>Total campaigns</span>
            <span className="campaign-summary-icon">◫</span>
          </div>
          <strong>{campaigns.length}</strong>
          <span className="campaign-summary-caption">
            Campaigns in your workspace
          </span>
        </article>

        <article className="campaign-summary-card">
          <div className="campaign-summary-top">
            <span>Active campaigns</span>
            <span className="campaign-summary-icon campaign-icon-green">
              ↗
            </span>
          </div>
          <strong>{activeCampaigns}</strong>
          <span className="campaign-summary-caption">
            Currently marked active
          </span>
        </article>

        <article className="campaign-summary-card">
          <div className="campaign-summary-top">
            <span>Field personnel</span>
            <span className="campaign-summary-icon">♙</span>
          </div>
          <strong>{totalPersonnel.toLocaleString()}</strong>
          <span className="campaign-summary-caption">
            Across your campaigns
          </span>
        </article>

        <article className="campaign-summary-card">
          <div className="campaign-summary-top">
            <span>Activities</span>
            <span className="campaign-summary-icon">▤</span>
          </div>
          <strong>{totalActivities.toLocaleString()}</strong>
          <span className="campaign-summary-caption">
            Recorded campaign activities
          </span>
        </article>
      </section>

      {/* Campaign creation */}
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

            <span className="campaign-section-icon">+</span>
          </div>

          <form onSubmit={handleCreate}>
            {/* Campaign details */}
            <div className="campaign-form-section">
              <div className="campaign-form-section-heading">
                <span className="campaign-step-number">01</span>
                <div>
                  <h3>Campaign details</h3>
                  <p>Set the campaign name and elective position.</p>
                </div>
              </div>

              <div className="campaign-form-grid campaign-form-grid-two">
                <div className="campaign-field">
                  <label htmlFor="campaign-name">
                    Campaign name
                  </label>
                  <input
                    id="campaign-name"
                    type="text"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    required
                    minLength={2}
                    maxLength={100}
                    placeholder="e.g. Nairobi 2027"
                  />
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
              <div className="campaign-form-section-heading">
                <span className="campaign-step-number">02</span>
                <div>
                  <h3>Geographic coverage</h3>
                  <p>
                    Optionally define the county, constituency and one
                    or more target wards.
                  </p>
                </div>
              </div>

              <div className="campaign-form-grid campaign-form-grid-three">
                {/* County */}
                <div className="campaign-field">
                  <label htmlFor="campaign-county">County</label>
                  <select
                    id="campaign-county"
                    value={selectedCounty}
                    onChange={(event) =>
                      handleCountyChange(event.target.value)
                    }
                  >
                    <option value="">
                      All counties / Not specified
                    </option>

                    {counties.map((county) => (
                      <option key={county.id} value={county.id}>
                        {county.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Constituency */}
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
                      All constituencies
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
                    <small>Loading constituencies...</small>
                  )}
                </div>

                {/* Ward selection */}
                <div className="campaign-field">
                  <label>Target wards</label>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 10,
                      marginBottom: 10,
                    }}
                  >
                    <span style={{ fontSize: 12 }}>
                      {selectedWardIds.length} of {wards.length} selected
                    </span>

                    <div style={{ display: "flex", gap: 12 }}>
                      <button
                        type="button"
                        onClick={selectAllWards}
                        disabled={!wards.length || loadingWards}
                      >
                        Select all
                      </button>

                      <button
                        type="button"
                        onClick={clearSelectedWards}
                        disabled={!selectedWardIds.length}
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <div
                    style={{
                      border: "1px solid var(--border, #ddd)",
                      borderRadius: 8,
                      padding: 12,
                      maxHeight: 220,
                      overflowY: "auto",
                    }}
                  >
                    {!selectedConstituency ? (
                      <p style={{ fontSize: 13, margin: 0 }}>
                        Select a constituency to view its wards.
                      </p>
                    ) : loadingWards ? (
                      <p style={{ fontSize: 13, margin: 0 }}>
                        Loading wards...
                      </p>
                    ) : wards.length === 0 ? (
                      <p style={{ fontSize: 13, margin: 0 }}>
                        No wards are available for this constituency.
                      </p>
                    ) : (
                      <div
                        style={{
                          display: "grid",
                          gap: 10,
                        }}
                      >
                        {wards.map((ward) => (
                          <label
                            key={ward.id}
                            htmlFor={`campaign-ward-${ward.id}`}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 9,
                              cursor: "pointer",
                              fontSize: 13,
                            }}
                          >
                            <input
                              id={`campaign-ward-${ward.id}`}
                              type="checkbox"
                              checked={selectedWardIds.includes(ward.id)}
                              onChange={() => toggleWard(ward.id)}
                            />
                            <span>{ward.name}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="campaign-coverage-note">
                <span>i</span>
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
                onClick={() => {
                  setIsCreating(false);
                  resetForm();
                }}
                disabled={isSubmitting}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="campaign-primary-button"
                disabled={isSubmitting}
              >
                {isSubmitting
                  ? "Creating campaign..."
                  : "Create campaign"}

                {!isSubmitting && <span>→</span>}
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
            <div className="campaign-empty-icon">+</div>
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
                onClick={() => {
                  setError("");
                  setIsCreating(true);
                }}
              >
                Create your first campaign
                <span>→</span>
              </button>
            )}
          </div>
        ) : (
          <div className="campaign-card-grid">
            {campaigns.map((campaign) => {
              const personnelCount = campaign._count?.personnel ?? 0;
              const activityCount = campaign._count?.activities ?? 0;
              const isActive = campaign.status === "ACTIVE";

              return (
                <button
                  key={campaign.id}
                  type="button"
                  className="campaign-card"
                  onClick={() =>
                    router.push(`/dashboard/campaigns/${campaign.id}`)
                  }
                  aria-label={`Open ${campaign.name} campaign`}
                >
                  <div className="campaign-card-top">
                    <div className="campaign-card-title">
                      <span className="campaign-card-mark">C</span>

                      <div>
                        <h3>{campaign.name}</h3>
                        <span className="campaign-position">
                          {formatLabel(campaign.positionType)}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`campaign-status ${
                        isActive
                          ? "campaign-status-active"
                          : "campaign-status-inactive"
                      }`}
                    >
                      <span />
                      {formatLabel(campaign.status)}
                    </span>
                  </div>

                  <div className="campaign-card-divider" />

                  <div className="campaign-card-metrics">
                    <div className="campaign-metric">
                      <span className="campaign-metric-icon">♙</span>
                      <div>
                        <strong>
                          {personnelCount.toLocaleString()}
                        </strong>
                        <span>Personnel</span>
                      </div>
                    </div>

                    <div className="campaign-metric">
                      <span className="campaign-metric-icon">▤</span>
                      <div>
                        <strong>
                          {activityCount.toLocaleString()}
                        </strong>
                        <span>Activities</span>
                      </div>
                    </div>
                  </div>

                  <div className="campaign-card-footer">
                    <span>View campaign workspace</span>
                    <span className="campaign-card-arrow">→</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
