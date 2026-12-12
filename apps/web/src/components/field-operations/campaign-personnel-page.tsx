"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import type { CampaignPermissionsResponse } from "./types";

type Personnel = {
  id: string;
  fullName: string;
  phone: string | null;
  status: string;
  wardId: string | null;
  ward?: { id: string; name: string } | null;
  userId?: string | null;
  user?: { id: string; email: string } | null;
  deletedAt?: string | null;
  deletionReason?: string | null;
  createdAt: string;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
};

type PersonnelResponse = {
  data: Personnel[];
  pagination: Pagination;
};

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

type Props = {
  campaignId: string;
};

export function CampaignPersonnelPage({ campaignId }: Props) {
  const { user, isLoading: authLoading } = useAuth();

  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");

  const can = useCallback(
    (code: string) => permissions.has(code),
    [permissions],
  );

  useEffect(() => {
    if (authLoading || !user || !campaignId) return;

    let cancelled = false;
    async function loadPermissions() {
      try {
        const res = await apiClient(`/campaigns/${campaignId}/permissions`);
        if (!res.ok) return;
        const body: CampaignPermissionsResponse = await res.json();
        if (!cancelled) setPermissions(new Set(body.permissions ?? []));
      } catch {
        // silent
      }
    }
    void loadPermissions();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user, campaignId]);

  const loadPersonnel = useCallback(async () => {
    if (!campaignId) return;
    setLoading(true);
    setError("");

    try {
      const res = await apiClient(`/campaigns/${campaignId}/personnel?limit=100`);
      if (!res.ok) {
        throw new Error(await parseError(res, "Unable to load personnel."));
      }
      const body: PersonnelResponse = await res.json();
      setPersonnel(body.data ?? []);
    } catch (err) {
      setPersonnel([]);
      setError(getMessage(err, "Unable to load personnel."));
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    if (authLoading || !user) return;
    void loadPersonnel();
  }, [authLoading, user, loadPersonnel]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return personnel.filter((p) => {
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (q) {
        const hay = `${p.fullName} ${p.phone ?? ""} ${p.ward?.name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [personnel, search, statusFilter]);

  const stats = useMemo(() => {
    let active = 0, inactive = 0;
    for (const p of personnel) {
      if (p.status === "ACTIVE") active++;
      else if (p.status === "INACTIVE") inactive++;
    }
    return { active, inactive, total: personnel.length };
  }, [personnel]);

  const toggleStatus = useCallback(
    async (p: Personnel) => {
      const action = p.status === "ACTIVE" ? "deactivate" : "activate";
      const confirmed = window.confirm(
        action === "deactivate"
          ? `Deactivate ${p.fullName}?`
          : `Reactivate ${p.fullName}?`,
      );
      if (!confirmed) return;

      setError("");
      setNotice("");

      try {
        const res = await apiClient(
          `/campaigns/${campaignId}/personnel/${p.id}/${action}`,
          { method: "PATCH" },
        );
        if (!res.ok) {
          throw new Error(await parseError(res, "Unable to update personnel."));
        }
        setNotice(`${p.fullName} ${action === "deactivate" ? "deactivated" : "reactivated"}.`);
        await loadPersonnel();
      } catch (err) {
        setError(getMessage(err, "Unable to update personnel."));
      }
    },
    [campaignId, loadPersonnel],
  );

  if (authLoading || loading) {
    return (
      <main className="cmp-page">
        <div className="cmp-loading-panel">
          <span className="cmp-loading-indicator" />
          <p>Loading personnel...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="cmp-page">
        <div className="cmp-empty-state">
          <div className="cmp-empty-icon" aria-hidden="true">◎</div>
          <h3>Sign in required</h3>
          <p>Please sign in to view personnel.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="cmp-page">
      <header className="cmp-page-header">
        <div>
          <div className="cmp-breadcrumb">
            <span>CAMPAIGN</span>
            <span className="cmp-breadcrumb-sep">/</span>
            <span>PERSONNEL</span>
          </div>
          <h1>Personnel</h1>
          <p>Manage the campaign workforce and their operational status.</p>
        </div>
      </header>

      {error && (
        <div className="cmp-feedback cmp-feedback-error" role="alert">
          <span aria-hidden="true">!</span>
          <p>{error}</p>
          <button type="button" className="cmp-feedback-dismiss" onClick={() => setError("")}>×</button>
        </div>
      )}

      {notice && (
        <div className="cmp-feedback cmp-feedback-success" role="status">
          <span aria-hidden="true">✓</span>
          <p>{notice}</p>
          <button type="button" className="cmp-feedback-dismiss" onClick={() => setNotice("")}>×</button>
        </div>
      )}

      <section className="cmp-stats">
        <div className="cmp-stat-card">
          <span className="cmp-stat-label">Total</span>
          <strong className="cmp-stat-value">{stats.total}</strong>
        </div>
        <div className="cmp-stat-card cmp-stat-card--success">
          <span className="cmp-stat-label">Active</span>
          <strong className="cmp-stat-value">{stats.active}</strong>
        </div>
        <div className="cmp-stat-card">
          <span className="cmp-stat-label">Inactive</span>
          <strong className="cmp-stat-value">{stats.inactive}</strong>
        </div>
      </section>

      <section className="cmp-register">
        <div className="cmp-register-heading">
          <div>
            <span className="cmp-section-kicker">DIRECTORY</span>
            <h2>Campaign personnel</h2>
          </div>
          <span className="cmp-total-indicator">{filtered.length} {filtered.length === 1 ? "person" : "people"}</span>
        </div>

        <div className="cmp-filters">
          <div className="cmp-filter">
            <label htmlFor="p-search">Search</label>
            <input
              id="p-search"
              type="search"
              placeholder="Name, phone or ward"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="cmp-filter">
            <label htmlFor="p-status">Status</label>
            <select
              id="p-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="cmp-empty-state">
            <div className="cmp-empty-icon" aria-hidden="true">▤</div>
            <h3>No personnel{statusFilter !== "ALL" ? ` with status ${statusFilter.toLowerCase()}` : ""}</h3>
            <p>Personnel added to this campaign will appear here.</p>
          </div>
        ) : (
          <div className="cmp-table-wrapper">
            <table className="cmp-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Ward</th>
                  <th>Status</th>
                  <th>Linked user</th>
                  <th className="cmp-table-actions-header">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.fullName}</strong></td>
                    <td>{p.phone || "—"}</td>
                    <td>{p.ward?.name || "—"}</td>
                    <td>
                      <span className={`cmp-status-chip cmp-status-chip--${p.status.toLowerCase()}`}>
                        {p.status.charAt(0) + p.status.slice(1).toLowerCase()}
                      </span>
                    </td>
                    <td>{p.user?.email || "—"}</td>
                    <td className="cmp-row-actions">
                      {can("personnel.deactivate") && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => toggleStatus(p)}
                        >
                          {p.status === "ACTIVE" ? "Deactivate" : "Reactivate"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}