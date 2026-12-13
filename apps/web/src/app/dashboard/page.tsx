"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";

type Campaign = {
  id: string;
  name: string;
  positionType: string;
  status: string;
  constituency?: { name: string } | null;
  ward?: { name: string } | null;
  _count?: {
    personnel?: number;
    activities?: number;
    tasks?: number;
  };
};

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default function DashboardPage() {
  const { user, isLoading: authLoading } = useAuth();

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    async function loadCampaigns() {
      setLoading(true);
      setError("");
      try {
        const response = await apiClient("/campaigns");
        if (!response.ok) {
          throw new Error("Unable to load campaign information.");
        }
        const payload = await response.json();
        const records: Campaign[] = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.data)
            ? payload.data
            : [];
        if (!cancelled) setCampaigns(records);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "An unexpected error occurred while loading the dashboard."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadCampaigns();
    return () => {
      cancelled = true;
    };
  }, [user, reloadKey]);

  const metrics = useMemo(() => {
    const active = campaigns.filter(
      (c) => c.status === "ACTIVE"
    ).length;
    const personnel = campaigns.reduce(
      (total, c) => total + (c._count?.personnel ?? 0),
      0
    );
    const activities = campaigns.reduce(
      (total, c) => total + (c._count?.activities ?? 0),
      0
    );
    const featured =
      [...campaigns].sort(
        (a, b) =>
          (b._count?.activities ?? 0) - (a._count?.activities ?? 0)
      )[0] ?? null;

    return {
      campaigns: campaigns.length,
      active,
      personnel,
      activities,
      featured,
    };
  }, [campaigns]);

  const firstName = user?.name?.trim().split(/\s+/)[0] || "there";

  if (authLoading || loading) {
    return (
      <div className="dashboard-overview-loading" role="status">
        <span className="campaign-loading-indicator" />
        <p>Preparing your campaign overview...</p>
      </div>
    );
  }

  if (!user) return null;

  return (
    <div className="dashboard-overview ov-overview">
      <header className="overview-welcome">
        <div>
          <div className="overview-eyebrow">CAMPAIGN COMMAND / WORKSPACE</div>
          <h1>Good to see you, {firstName}.</h1>
          <p>
            A live snapshot of your workspace, campaign activity and the
            tools available to coordinate field operations.
          </p>
        </div>

        <div className="ov-header-actions">
          <Link
            href="/dashboard/campaigns"
            className="overview-primary-action"
          >
            <span aria-hidden="true">+</span>
            Manage campaigns
          </Link>
          <Link
            href="/dashboard/field-operations/map"
            className="ov-secondary-action"
          >
            Open operations map
          </Link>
        </div>
      </header>

      {error && (
        <div className="overview-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setReloadKey((current) => current + 1)}
          >
            Try again
          </button>
        </div>
      )}

      {/* KPI strip */}
      <section className="ov-kpi-grid">
        <article className="ov-kpi ov-kpi-featured">
          <span className="ov-kpi-label">Active campaigns</span>
          <strong className="ov-kpi-value">
            {metrics.active.toLocaleString()}
          </strong>
          <div className="ov-kpi-bars" aria-hidden="true">
            <span style={{ height: "40%" }} />
            <span style={{ height: "66%" }} />
            <span style={{ height: "88%" }} />
            <span style={{ height: "58%" }} />
            <span style={{ height: "76%" }} />
          </div>
          <span className="ov-kpi-caption">
            {metrics.campaigns} total in workspace
          </span>
        </article>

        <article className="ov-kpi">
          <span className="ov-kpi-label">Field personnel</span>
          <strong className="ov-kpi-value">
            {metrics.personnel.toLocaleString()}
          </strong>
          <span className="ov-kpi-caption">
            Across all campaigns
          </span>
        </article>

        <article className="ov-kpi">
          <span className="ov-kpi-label">Activities</span>
          <strong className="ov-kpi-value">
            {metrics.activities.toLocaleString()}
          </strong>
          <span className="ov-kpi-caption">
            Recorded campaign activities
          </span>
        </article>
      </section>

      {/* Main split */}
      <section className="ov-main-grid">
        {/* Left: workspace pulse + tools */}
        <div className="overview-panel ov-pulse-panel">
          <div className="overview-panel-heading">
            <div>
              <span className="overview-eyebrow">WORKSPACE PULSE</span>
              <h2>Your campaigns at a glance</h2>
            </div>
            <Link href="/dashboard/campaigns" className="overview-panel-link">
              All campaigns →
            </Link>
          </div>

          {campaigns.length === 0 ? (
            <div className="overview-empty-state">
              <span className="overview-empty-icon" aria-hidden="true">
                ◫
              </span>
              <h3>No campaigns yet</h3>
              <p>
                Create your first campaign to see live activity here.
              </p>
              <Link
                href="/dashboard/campaigns"
                className="overview-primary-action"
              >
                Create your first campaign
              </Link>
            </div>
          ) : (
            <div className="ov-pulse-list">
              {campaigns.slice(0, 4).map((campaign) => {
                const personnel = campaign._count?.personnel ?? 0;
                const activities = campaign._count?.activities ?? 0;
                const total = Math.max(personnel, activities, 1);
                return (
                  <Link
                    key={campaign.id}
                    href={`/dashboard/campaigns/${campaign.id}`}
                    className="ov-pulse-row"
                  >
                    <span className="ov-pulse-mark">
                      {campaign.name.charAt(0).toUpperCase()}
                    </span>
                    <span className="ov-pulse-copy">
                      <strong>{campaign.name}</strong>
                      <small>
                        {formatLabel(campaign.positionType)}
                        {campaign.constituency?.name
                          ? ` · ${campaign.constituency.name}`
                          : ""}
                      </small>
                    </span>
                    <span className="ov-pulse-bars" aria-hidden="true">
                      <span
                        style={{
                          width: `${(personnel / total) * 100}%`,
                        }}
                      />
                    </span>
                    <span className="ov-pulse-numbers">
                      <strong>{personnel}</strong>
                      <small>personnel</small>
                    </span>
                    <span
                      className={`overview-status ${
                        campaign.status === "ACTIVE"
                          ? "overview-status-active"
                          : "overview-status-inactive"
                      }`}
                    >
                      <span />
                      {formatLabel(campaign.status)}
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: featured campaign + tools */}
        <aside className="ov-side-stack">
          <div className="overview-panel ov-featured-panel">
            <div className="overview-panel-heading">
              <div>
                <span className="overview-eyebrow">MOST ACTIVE</span>
                <h2>Top campaign</h2>
              </div>
            </div>

            {metrics.featured ? (
              <div className="ov-featured">
                <span className="ov-featured-mark">
                  {metrics.featured.name.charAt(0).toUpperCase()}
                </span>
                <h3>{metrics.featured.name}</h3>
                <p>
                  {formatLabel(metrics.featured.positionType)}
                  {metrics.featured.constituency?.name
                    ? ` · ${metrics.featured.constituency.name}`
                    : ""}
                </p>
                <strong className="ov-featured-number">
                  {(metrics.featured._count?.activities ?? 0).toLocaleString()}
                  <small> activities</small>
                </strong>
                <div className="ov-featured-actions">
                  <Link
                    href={`/dashboard/campaigns/${metrics.featured.id}`}
                    className="ov-featured-button"
                  >
                    Open campaign →
                  </Link>
                  <Link
                    href={`/dashboard/field-operations/map`}
                    className="ov-featured-button ov-featured-button-ghost"
                  >
                    View on map
                  </Link>
                </div>
              </div>
            ) : (
              <div className="overview-empty-state">
                <span className="overview-empty-icon" aria-hidden="true">
                  ◈
                </span>
                <h3>No activity yet</h3>
                <p>Add activities to a campaign to see it featured here.</p>
              </div>
            )}
          </div>

          <div className="overview-panel overview-tools-panel">
            <div className="overview-panel-heading">
              <div>
                <span className="overview-eyebrow">NAVIGATE</span>
                <h2>Workspace tools</h2>
              </div>
            </div>

            <Link
              href="/dashboard/field-operations"
              className="overview-tool-link"
            >
              <span className="overview-tool-icon">▤</span>
              <span>
                <strong>Field operations</strong>
                <small>Tasks, assignments and reporting by campaign.</small>
              </span>
              <span className="overview-row-arrow">→</span>
            </Link>

            <Link
              href="/dashboard/field-operations/map"
              className="overview-tool-link"
            >
              <span className="overview-tool-icon">◎</span>
              <span>
                <strong>Operations map</strong>
                <small>Geographic view of activities and personnel.</small>
              </span>
              <span className="overview-row-arrow">→</span>
            </Link>

            <Link
              href="/dashboard/geography"
              className="overview-tool-link"
            >
              <span className="overview-tool-icon">⌖</span>
              <span>
                <strong>Geographic intelligence</strong>
                <small>Counties, constituencies, wards and polling areas.</small>
              </span>
              <span className="overview-row-arrow">→</span>
            </Link>

            <div className="overview-tool-note">
              <span aria-hidden="true">i</span>
              <p>
                More modules (Personnel, Teams, Activities, Reports) will
                appear here as they come online.
              </p>
            </div>
          </div>
        </aside>
      </section>

      <footer className="overview-footer">
        <span>CAMPAIGN COMMAND</span>
        <span>Campaign operations workspace</span>
      </footer>
    </div>
  );
}
