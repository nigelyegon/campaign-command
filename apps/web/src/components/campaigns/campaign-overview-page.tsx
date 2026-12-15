"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";

type Campaign = {
  id: string;
  name: string;
  positionType: string;
  status: string;
  constituencyId: string | null;
  wardId: string | null;
  constituency: { name: string } | null;
  ward: { name: string } | null;
  _count?: {
    personnel?: number;
    activities?: number;
    teams?: number;
    tasks?: number;
  };
};

type Props = { campaignId: string };

export function CampaignOverviewPage({ campaignId }: Props) {
  const { user, isLoading: authLoading } = useAuth();
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (authLoading || !user || !campaignId) return;

    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const res = await apiClient(`/campaigns/${campaignId}`);
        if (!res.ok) throw new Error("Unable to load campaign.");
        const data: Campaign = await res.json();
        if (!cancelled) setCampaign(data);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Unable to load campaign.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, campaignId]);

  if (authLoading || loading) {
    return (
      <main className="cov-page">
        <div className="cov-loading-panel">
          <span className="cov-loading-indicator" />
          <p>Loading campaign overview...</p>
        </div>
      </main>
    );
  }

  if (!campaign) {
    return (
      <main className="cov-page">
        <div className="cov-empty-state">
          <div className="cov-empty-icon" aria-hidden="true">
            ◈
          </div>
          <h3>Campaign not found</h3>
          <p>{error || "This campaign could not be loaded."}</p>
        </div>
      </main>
    );
  }

  const isActive = campaign.status === "ACTIVE";

  return (
    <main className="cov-page">
      <header className="cov-header">
        <div>
          <div className="cov-breadcrumb">
            <span>CAMPAIGN</span>
            <span className="cov-breadcrumb-sep">/</span>
            <span>OVERVIEW</span>
          </div>
          <h1>{campaign.name}</h1>
          <p>Campaign summary, quick links and key operational metrics.</p>
        </div>
      </header>

      <section className="cov-meta-bar">
        <span
          className={
            isActive ? "cov-status cov-status-active" : "cov-status cov-status-muted"
          }
        >
          <span className="cov-status-dot" />
          {campaign.status.replaceAll("_", " ").toLowerCase()}
        </span>

        <span className="cov-meta-chip">
          <span className="cov-meta-chip-label">Position</span>
          {campaign.positionType.replaceAll("_", " ").toLowerCase()}
        </span>

        {campaign.constituency && (
          <span className="cov-meta-chip">
            <span className="cov-meta-chip-label">Constituency</span>
            {campaign.constituency.name}
          </span>
        )}

        {campaign.ward && (
          <span className="cov-meta-chip">
            <span className="cov-meta-chip-label">Ward</span>
            {campaign.ward.name}
          </span>
        )}
      </section>

      <section className="cov-stats">
        <article className="cov-stat-card">
          <span className="cov-stat-label">Personnel</span>
          <strong className="cov-stat-value">
            {campaign._count?.personnel ?? 0}
          </strong>
          <Link href={`/dashboard/campaigns/${campaignId}/personnel`} className="cov-stat-link">
            View personnel →
          </Link>
        </article>

        <article className="cov-stat-card">
          <span className="cov-stat-label">Teams</span>
          <strong className="cov-stat-value">
            {campaign._count?.teams ?? 0}
          </strong>
          <Link href={`/dashboard/campaigns/${campaignId}/teams`} className="cov-stat-link">
            View teams →
          </Link>
        </article>

        <article className="cov-stat-card">
          <span className="cov-stat-label">Activities</span>
          <strong className="cov-stat-value">
            {campaign._count?.activities ?? 0}
          </strong>
          <Link href={`/dashboard/campaigns/${campaignId}/activities`} className="cov-stat-link">
            View activities →
          </Link>
        </article>

        <article className="cov-stat-card">
          <span className="cov-stat-label">Tasks</span>
          <strong className="cov-stat-value">
            {campaign._count?.tasks ?? 0}
          </strong>
          <Link href={`/dashboard/campaigns/${campaignId}/tasks`} className="cov-stat-link">
            View tasks →
          </Link>
        </article>
      </section>

      <section className="cov-sections">
        <Link
          href={`/dashboard/campaigns/${campaignId}/personnel`}
          className="cov-section-link"
        >
          <span className="cov-section-icon">♙</span>
          <div>
            <strong>Personnel register</strong>
            <small>Manage the campaign workforce and their status.</small>
          </div>
          <span className="cov-section-arrow">→</span>
        </Link>

        <Link
          href={`/dashboard/campaigns/${campaignId}/teams`}
          className="cov-section-link"
        >
          <span className="cov-section-icon">◫</span>
          <div>
            <strong>Teams workspace</strong>
            <small>Organise personnel into operational teams.</small>
          </div>
          <span className="cov-section-arrow">→</span>
        </Link>

        <Link
          href={`/dashboard/campaigns/${campaignId}/activities`}
          className="cov-section-link"
        >
          <span className="cov-section-icon">▤</span>
          <div>
            <strong>Activities</strong>
            <small>Plan and track campaign field events.</small>
          </div>
          <span className="cov-section-arrow">→</span>
        </Link>

        <Link
          href={`/dashboard/campaigns/${campaignId}/tasks`}
          className="cov-section-link"
        >
          <span className="cov-section-icon">◎</span>
          <div>
            <strong>Tasks</strong>
            <small>Assign, track and verify field work.</small>
          </div>
          <span className="cov-section-arrow">→</span>
        </Link>

        <Link
          href={`/dashboard/campaigns/${campaignId}/field-reports`}
          className="cov-section-link"
        >
          <span className="cov-section-icon">⎙</span>
          <div>
            <strong>Field reports</strong>
            <small>Review and verify submitted field reports.</small>
          </div>
          <span className="cov-section-arrow">→</span>
        </Link>
      </section>
    </main>
  );
}