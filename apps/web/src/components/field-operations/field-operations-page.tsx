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

  const campaignsWithTasks = useMemo(() => {
    if (Object.keys(permissionsByCampaign).length === 0) {
      return campaigns;
    }
    return campaigns.filter((c) =>
      permissionsByCampaign[c.id]?.has("tasks.view"),
    );
  }, [campaigns, permissionsByCampaign]);

  // ─── Loading state ────────────────────────────────────────────

  if (authLoading || loading) {
    return (
      <main className="dashboard-overview">
        <div className="dashboard-overview-loading">
          <span className="campaign-loading-indicator" />
          <p>Loading field operations...</p>
        </div>
      </main>
    );
  }

  // ─── Auth gate ────────────────────────────────────────────────

  if (!user) {
    return (
      <main className="dashboard-overview">
        <div className="overview-empty-state">
          <div className="overview-empty-icon" aria-hidden="true">
            ◎
          </div>
          <h3>Sign in required</h3>
          <p>Please sign in to access field operations.</p>
        </div>
      </main>
    );
  }

  // ─── Page ─────────────────────────────────────────────────────

  return (
    <main className="dashboard-overview">
      <header className="overview-welcome">
        <div>
          <span className="overview-eyebrow">FIELD OPERATIONS</span>
          <h1>Field Operations</h1>
          <p>
            Select a campaign to manage its tasks, assignments and
            field reporting.
          </p>
        </div>
      </header>

      {error && (
        <div className="overview-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}

      {campaignsWithTasks.length === 0 ? (
        <div className="overview-empty-state">
          <div className="overview-empty-icon" aria-hidden="true">
            ◈
          </div>
          <h3>No campaigns with task access</h3>
          <p>
            You don&apos;t have task permissions in any campaign yet. Ask a
            campaign manager to grant access, or create a campaign first.
          </p>
          <Link href="/dashboard/campaigns" className="campaign-primary-button">
            Go to campaigns
          </Link>
        </div>
      ) : (
        <section className="overview-section">
          <div className="overview-section-heading">
            <h2>Choose a campaign</h2>
            <span className="overview-text-link">
              {campaignsWithTasks.length}{" "}
              {campaignsWithTasks.length === 1 ? "campaign" : "campaigns"}
            </span>
          </div>

          <div className="campaign-card-grid">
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

  const statusClass =
    campaign.status === "ACTIVE"
      ? "campaign-status-active"
      : "campaign-status-inactive";

  return (
    <div className="campaign-card">
      <div className="campaign-card-top">
        <div className="campaign-card-title">
          <div className="campaign-card-mark">
            {campaign.name.charAt(0).toUpperCase()}
          </div>
          <div>
            <h3>{campaign.name}</h3>
            <span className="campaign-position">
              {campaign.positionType.replaceAll("_", " ").toLowerCase()}
            </span>
          </div>
        </div>
        <span className={`campaign-status ${statusClass}`}>
          <span />
          {campaign.status.toLowerCase()}
        </span>
      </div>

      <div className="campaign-card-metrics">
        <div className="campaign-metric">
          <span>Wards</span>
          <strong>{wardLabel}</strong>
        </div>
        <div className="campaign-metric">
          <span>Personnel</span>
          <strong>{campaign._count?.personnel ?? 0}</strong>
        </div>
        <div className="campaign-metric">
          <span>Activities</span>
          <strong>{campaign._count?.activities ?? 0}</strong>
        </div>
      </div>

      <div className="campaign-card-footer">
        <Link
          href={`/dashboard/campaigns/${campaign.id}/tasks`}
          className="campaign-secondary-button"
        >
          Open tasks →
        </Link>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          {canCreateTask && (
            <Link
              href={`/dashboard/campaigns/${campaign.id}/tasks`}
              className="campaign-secondary-button"
            >
              + New task
            </Link>
          )}
          {canVerifyReports && (
            <Link
              href={`/dashboard/campaigns/${campaign.id}/field-reports`}
              className="campaign-secondary-button"
            >
              Reports
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}