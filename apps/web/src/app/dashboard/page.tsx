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
  };
};

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function MetricCard({
  label,
  value,
  description,
  icon,
}: {
  label: string;
  value: string | number;
  description: string;
  icon: string;
}) {
  return (
    <article className="overview-metric-card">
      <div className="overview-metric-heading">
        <span>{label}</span>
        <span className="overview-metric-icon" aria-hidden="true">
          {icon}
        </span>
      </div>
      <strong>{value}</strong>
      <p>{description}</p>
    </article>
  );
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

        if (!cancelled) {
          setCampaigns(records);
        }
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
      (campaign) => campaign.status === "ACTIVE"
    ).length;

    const personnel = campaigns.reduce(
      (total, campaign) => total + (campaign._count?.personnel ?? 0),
      0
    );

    const activities = campaigns.reduce(
      (total, campaign) => total + (campaign._count?.activities ?? 0),
      0
    );

    return {
      campaigns: campaigns.length,
      active,
      personnel,
      activities,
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
    <div className="dashboard-overview">
      <header className="overview-welcome">
        <div>
          <div className="overview-eyebrow">CAMPAIGN COMMAND / WORKSPACE</div>
          <h1>Good to see you, {firstName}.</h1>
          <p>
            Here is a snapshot of your campaign workspace and the tools
            available to coordinate your operations.
          </p>
        </div>

        <Link
          href="/dashboard/campaigns"
          className="overview-primary-action"
        >
          <span aria-hidden="true">+</span>
          Create or manage campaigns
        </Link>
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

      <section className="overview-section">
        <div className="overview-section-heading">
          <div>
            <span className="overview-eyebrow">WORKSPACE SNAPSHOT</span>
            <h2>Campaign performance at a glance</h2>
          </div>
          <Link href="/dashboard/campaigns" className="overview-text-link">
            View all campaigns <span aria-hidden="true">→</span>
          </Link>
        </div>

        <div className="overview-metrics-grid">
          <MetricCard
            label="Total campaigns"
            value={metrics.campaigns.toLocaleString()}
            description="Campaigns in your workspace"
            icon="◫"
          />
          <MetricCard
            label="Active campaigns"
            value={metrics.active.toLocaleString()}
            description="Currently marked active"
            icon="↗"
          />
          <MetricCard
            label="Field personnel"
            value={metrics.personnel.toLocaleString()}
            description="Personnel across your campaigns"
            icon="♙"
          />
          <MetricCard
            label="Activities"
            value={metrics.activities.toLocaleString()}
            description="Recorded campaign activities"
            icon="▤"
          />
        </div>
      </section>

      <section className="overview-main-grid">
        <div className="overview-panel overview-campaign-panel">
          <div className="overview-panel-heading">
            <div>
              <span className="overview-eyebrow">YOUR WORKSPACE</span>
              <h2>Recent campaigns</h2>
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
                Create your first campaign to start organising personnel,
                geographic coverage and field activities.
              </p>
              <Link
                href="/dashboard/campaigns"
                className="overview-primary-action"
              >
                Create your first campaign
              </Link>
            </div>
          ) : (
            <div className="overview-campaign-list">
              {campaigns.slice(0, 5).map((campaign) => (
                <Link
                  key={campaign.id}
                  href={`/dashboard/campaigns/${campaign.id}`}
                  className="overview-campaign-row"
                >
                  <span className="overview-campaign-mark">C</span>

                  <span className="overview-campaign-copy">
                    <strong>{campaign.name}</strong>
                    <small>
                      {formatLabel(campaign.positionType)}
                      {campaign.constituency?.name
                        ? ` · ${campaign.constituency.name}`
                        : ""}
                      {campaign.ward?.name
                        ? ` · ${campaign.ward.name}`
                        : ""}
                    </small>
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

                  <span
                    className="overview-row-arrow"
                    aria-hidden="true"
                  >
                    →
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <aside className="overview-panel overview-tools-panel">
          <div className="overview-panel-heading">
            <div>
              <span className="overview-eyebrow">NAVIGATE</span>
              <h2>Workspace tools</h2>
            </div>
          </div>

          <Link
            href="/dashboard/campaigns"
            className="overview-tool-link"
          >
            <span className="overview-tool-icon">◫</span>
            <span>
              <strong>Campaign management</strong>
              <small>Create campaigns and manage their workspaces.</small>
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
              <small>
                Explore counties, constituencies, wards and polling areas.
              </small>
            </span>
            <span className="overview-row-arrow">→</span>
          </Link>

          <div className="overview-tool-note">
            <span aria-hidden="true">i</span>
            <p>
              More operational modules will become available as Personnel,
              Teams, Field Operations, Activities and Reporting are brought
              into the workspace.
            </p>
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
