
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

const POSITION_OPTIONS = [
  { value: "MCA", label: "Member of County Assembly (MCA)" },
  { value: "MP", label: "Member of Parliament (MP)" },
  { value: "WOMAN_REPRESENTATIVE", label: "Woman Representative" },
  { value: "SENATOR", label: "Senator" },
  { value: "GOVERNOR", label: "Governor" },
  { value: "PRESIDENT", label: "President" },
];

const formatLabel = (value: string) =>
  value.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (char) =>
    char.toUpperCase()
  );

export default function DashboardPage() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [name, setName] = useState("");
  const [positionType, setPositionType] = useState("MP");

  const [counties, setCounties] = useState<GeoItem[]>([]);
  const [constituencies, setConstituencies] = useState<GeoItem[]>([]);
  const [wards, setWards] = useState<GeoItem[]>([]);

  const [selectedCounty, setSelectedCounty] = useState("");
  const [selectedConstituency, setSelectedConstituency] = useState("");
  const [selectedWard, setSelectedWard] = useState("");

  // Load campaigns and available counties.
  useEffect(() => {
    let active = true;

    const fetchData = async () => {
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
        }
      } catch (err) {
        console.error("Failed to fetch dashboard data", err);

        if (active) {
          setError("Unable to load your campaigns. Please try again.");
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    if (user) {
      fetchData();
    } else if (!authLoading) {
      setLoading(false);
    }

    return () => {
      active = false;
    };
  }, [user, authLoading]);

  // Load constituencies whenever the county changes.
  useEffect(() => {
    let active = true;

    if (!selectedCounty) {
      setConstituencies([]);
      return;
    }

    setConstituencies([]);

    apiClient(`/geography/counties/${selectedCounty}/constituencies`)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Failed to load constituencies");
        }

        return response.json();
      })
      .then((data) => {
        if (active) {
          setConstituencies(Array.isArray(data) ? data : []);
        }
      })
      .catch((err) => {
        console.error("Failed to fetch constituencies", err);

        if (active) setConstituencies([]);
      });

    return () => {
      active = false;
    };
  }, [selectedCounty]);

  // Load wards whenever the constituency changes.
  useEffect(() => {
    let active = true;

    if (!selectedConstituency) {
      setWards([]);
      return;
    }

    setWards([]);

    apiClient(`/geography/constituencies/${selectedConstituency}/wards`)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error("Failed to load wards");
        }

        return response.json();
      })
      .then((data) => {
        if (active) {
          setWards(Array.isArray(data) ? data : []);
        }
      })
      .catch((err) => {
        console.error("Failed to fetch wards", err);

        if (active) setWards([]);
      });

    return () => {
      active = false;
    };
  }, [selectedConstituency]);

  const resetForm = () => {
    setName("");
    setPositionType("MP");
    setSelectedCounty("");
    setSelectedConstituency("");
    setSelectedWard("");
    setConstituencies([]);
    setWards([]);
    setError("");
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!name.trim()) {
      setError("Please enter a campaign name.");
      return;
    }

    setIsSubmitting(true);
    setError("");

    try {
      const payload: {
        name: string;
        positionType: string;
        constituencyId?: string;
        wardId?: string;
      } = {
        name: name.trim(),
        positionType,
      };

      if (selectedConstituency) {
        payload.constituencyId = selectedConstituency;
      }

      if (selectedWard) {
        payload.wardId = selectedWard;
      }

      const response = await apiClient("/campaigns", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);

        throw new Error(
          result?.message || "Campaign creation failed. Please try again."
        );
      }

      const newCampaign = (await response.json()) as Campaign;

      // Defensive defaults for newly created campaign responses.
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
        err instanceof Error
          ? err.message
          : "Unable to create campaign. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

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
      <section className="campaign-summary-grid" aria-label="Workspace summary">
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
            <span className="campaign-summary-icon campaign-icon-green">↗</span>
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
                  <label htmlFor="campaign-name">Campaign name</label>
                  <input
                    id="campaign-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    maxLength={120}
                    placeholder="e.g. Nairobi 2027"
                  />
                </div>

                <div className="campaign-field">
                  <label htmlFor="campaign-position">Elective position</label>
                  <select
                    id="campaign-position"
                    value={positionType}
                    onChange={(e) => setPositionType(e.target.value)}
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

            <div className="campaign-form-section">
              <div className="campaign-form-section-heading">
                <span className="campaign-step-number">02</span>
                <div>
                  <h3>Geographic coverage</h3>
                  <p>
                    Optionally define the county, constituency and ward
                    associated with this campaign.
                  </p>
                </div>
              </div>

              <div className="campaign-form-grid campaign-form-grid-three">
                <div className="campaign-field">
                  <label htmlFor="campaign-county">County</label>
                  <select
                    id="campaign-county"
                    value={selectedCounty}
                    onChange={(e) => {
                      setSelectedCounty(e.target.value);
                      setSelectedConstituency("");
                      setSelectedWard("");
                      setWards([]);
                    }}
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
                  <label htmlFor="campaign-constituency">Constituency</label>
                  <select
                    id="campaign-constituency"
                    value={selectedConstituency}
                    onChange={(e) => {
                      setSelectedConstituency(e.target.value);
                      setSelectedWard("");
                    }}
                    disabled={!selectedCounty}
                  >
                    <option value="">All constituencies</option>
                    {constituencies.map((constituency) => (
                      <option key={constituency.id} value={constituency.id}>
                        {constituency.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="campaign-field">
                  <label htmlFor="campaign-ward">Ward</label>
                  <select
                    id="campaign-ward"
                    value={selectedWard}
                    onChange={(e) => setSelectedWard(e.target.value)}
                    disabled={!selectedConstituency}
                  >
                    <option value="">All wards</option>
                    {wards.map((ward) => (
                      <option key={ward.id} value={ward.id}>
                        {ward.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="campaign-coverage-note">
                <span>i</span>
                <p>
                  Geographic selections are optional. Leaving them blank
                  creates a campaign without a specific constituency or ward
                  assignment.
                </p>
              </div>
            </div>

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
                {isSubmitting ? "Creating campaign..." : "Create campaign"}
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
                onClick={() => setIsCreating(true)}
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
