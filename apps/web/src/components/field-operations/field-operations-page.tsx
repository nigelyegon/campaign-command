"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";

type Campaign = {
  id: string;
  name: string;
  status: string;
  positionType: string;
  organization?: { name: string } | null;
  constituency?: { name: string } | null;
  wards?: Array<{ ward: { id: string; name: string } }>;
  _count?: {
    personnel?: number;
    activities?: number;
    tasks?: number;
  };
};

type PermissionMap = Record<string, Set<string>>;

async function parseError(response: Response, fallback: string): Promise<string> {
  try {
    const body = await response.json();
    if (Array.isArray(body?.message)) return body.message.join(", ");
    return body?.message || fallback;
  } catch {
    return fallback;
  }
}

function getMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function FieldOperationsPage() {
  const { user, isLoading: authLoading } = useAuth();

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [permissionsByCampaign, setPermissionsByCampaign] =
    useState<PermissionMap>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ─── Load campaigns ──────────────────────────────────────────────

  const loadCampaigns = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const res = await apiClient("/campaigns");
      if (!res.ok) {
        throw new Error(await parseError(res, "Unable to load campaigns."));
      }
      const data: Campaign[] = await res.json();
      setCampaigns(data);
    } catch (err) {
      setCampaigns([]);
      setError(getMessage(err, "Unable to load campaigns."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    void loadCampaigns();
  }, [authLoading, user, loadCampaigns]);

  // ─── Load permissions per campaign (parallel, best-effort) ───────

  useEffect(() => {
    if (!campaigns.length) return;

    let cancelled = false;

    async function loadPermissions() {
      const entries = await Promise.all(
        campaigns.map(async (campaign) => {
          try {
            const res = await apiClient(
              `/campaigns/${campaign.id}/permissions`,
            );
            if (!res.ok) return [campaign.id, new Set<string>()] as const;
            const body: { permissions: string[] } = await res.json();
            return [campaign.id, new Set(body.permissions ?? [])] as const;
          } catch {
            return [campaign.id, new Set<string>()] as const;
          }
        }),
      );

      if (!cancelled) {
        setPermissionsByCampaign(Object.fromEntries(entries));
      }
    }

    void loadPermissions();

    return () => {
      cancelled = true;
    };
  }, [campaigns]);

  // ─── Filter campaigns to those with tasks.view ──────────────────

  const campaignsWithTasks = useMemo(() => {
    if (Object.keys(permissionsByCampaign).length === 0) {
      return campaigns; // not yet loaded — show all, then filter
    }
    return campaigns.filter((c) =>
      permissionsByCampaign[c.id]?.has("tasks.view"),
    );
  }, [campaigns, permissionsByCampaign]);

  // ─── Render ──────────────────────────────────────────────────────

  if (authLoading || loading) {
    return (
      <main className="field-ops-page">
        <div className="field-ops-loading-panel">
          <span className="field-ops-loading-indicator" />
          <p>Loading field operations...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="field-ops-page">
        <div className="field-ops-empty-state">
          <div className="field-ops-empty-icon" aria-hidden="true">◎</div>
          <h3>Sign in required</h3>
          <p>Please sign in to access field operations.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="field-ops-page">
      <header className="field-ops-page-header">
        <div className="field-ops-page-heading">
          <div className="field-ops-breadcrumb">
            <span>WORKSPACE</span>
            <span className="field-ops-breadcrumb-separator">/</span>
            <span>FIELD OPERATIONS</span>
          </div>
          <h1>Field Operations</h1>
          <p>
            Select a campaign to manage its tasks, assignments and field
            reporting.
          </p>
        </div>
      </header>

      {error && (
        <div className="field-ops-feedback field-ops-feedback-error" role="alert">
          <span className="field-ops-feedback-icon" aria-hidden="true">!</span>
          <p>{error}</p>
          <button
            type="button"
            className="field-ops-feedback-dismiss"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {campaignsWithTasks.length === 0 ? (
        <div className="field-ops-empty-state">
          <div className="field-ops-empty-icon" aria-hidden="true">◈</div>
          <h3>No campaigns with task access</h3>
          <p>
            You don't have task permissions in any campaign yet. Ask a
            campaign manager to grant access, or create a campaign first.
          </p>
          <Link href="/dashboard/campaigns" className="btn btn-primary">
            Go to campaigns
          </Link>
        </div>
      ) : (
        <section className="field-ops-campaigns">
          <div className="field-ops-section-heading">
            <span className="field-ops-section-kicker">CAMPAIGNS</span>
            <h2>Choose a campaign</h2>
          </div>

          <div className="field-ops-campaign-grid">
            {campaignsWithTasks.map((campaign) => (
              <CampaignCard
                key={campaign.id}
                campaign={campaign}
                canCreateTask={
                  permissionsByCampaign[campaign.id]?.has("tasks.create") ??
                  false
                }
                canVerifyReports={
                  permissionsByCampaign[campaign.id]?.has(
                    "field_reports.verify",
                  ) ?? false
                }
              />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

// ─── Campaign card sub-component ─────────────────────────────────

type CampaignCardProps = {
  campaign: Campaign;
  canCreateTask: boolean;
  canVerifyReports: boolean;
};

function CampaignCard({
  campaign,
  canCreateTask,
  canVerifyReports,
}: CampaignCardProps) {
  const wardLabel =
    campaign.wards && campaign.wards.length > 0
      ? campaign.wards.length === 1
        ? campaign.wards[0].ward.name
        : `${campaign.wards[0].ward.name} +${campaign.wards.length - 1}`
      : "No wards";

  return (
    <div className="field-ops-campaign-card">
      <div className="field-ops-campaign-card-header">
        <div>
          <span className="field-ops-campaign-status">
            {campaign.status.toLowerCase()}
          </span>
          <h3>{campaign.name}</h3>
          <p className="field-ops-campaign-meta">
            {campaign.organization?.name ?? "No organization"} ·{" "}
            {campaign.positionType.replaceAll("_", " ").toLowerCase()}
          </p>
        </div>
      </div>

      <div className="field-ops-campaign-details">
        <div className="field-ops-campaign-stat">
          <span className="field-ops-campaign-stat-label">Wards</span>
          <strong className="field-ops-campaign-stat-value">{wardLabel}</strong>
        </div>
        <div className="field-ops-campaign-stat">
          <span className="field-ops-campaign-stat-label">Personnel</span>
          <strong className="field-ops-campaign-stat-value">
            {campaign._count?.personnel ?? 0}
          </strong>
        </div>
        <div className="field-ops-campaign-stat">
          <span className="field-ops-campaign-stat-label">Activities</span>
          <strong className="field-ops-campaign-stat-value">
            {campaign._count?.activities ?? 0}
          </strong>
        </div>
      </div>

      <div className="field-ops-campaign-actions">
        <Link
          href={`/dashboard/campaigns/${campaign.id}/tasks`}
          className="btn btn-primary field-ops-campaign-action-primary"
        >
          Open tasks →
        </Link>

        {canCreateTask && (
          <Link
            href={`/dashboard/campaigns/${campaign.id}/tasks`}
            className="btn btn-outline field-ops-campaign-action-secondary"
          >
            + New task
          </Link>
        )}

        {canVerifyReports && (
          <Link
            href={`/dashboard/campaigns/${campaign.id}/tasks`}
            className="btn btn-outline field-ops-campaign-action-secondary"
          >
            Field reports
          </Link>
        )}
      </div>
    </div>
  );
}