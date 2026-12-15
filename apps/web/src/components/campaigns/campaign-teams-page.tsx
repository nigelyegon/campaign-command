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

import type {
  Campaign,
  CampaignPermissionsResponse,
  Team,
  TeamResponse,
} from "@/components/personnel/types";

import { EMPTY_PAGINATION } from "@/components/personnel/types";

type Props = { campaignId: string };

const PAGE_SIZE = 25;

async function responseError(response: Response, fallback: string): Promise<string> {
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

type TeamFormValues = {
  name: string;
  description: string;
};

export function CampaignTeamsPage({ campaignId }: Props) {
  const { user, isLoading: authLoading } = useAuth();

  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [teams, setTeams] = useState<Team[]>([]);
  const [pagination, setPagination] = useState(EMPTY_PAGINATION);

  const [canView, setCanView] = useState(true);
  const [canManage, setCanManage] = useState(false);
  const [permissionsLoaded, setPermissionsLoaded] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL");
  const [page, setPage] = useState(1);

  const [showForm, setShowForm] = useState(false);
  const [editingTeam, setEditingTeam] = useState<Team | null>(null);
  const [formError, setFormError] = useState("");

  // ── Load campaign ────────────────────────────────────────────
  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;
    async function load() {
      try {
        const res = await apiClient(`/campaigns/${campaignId}`);
        if (!res.ok) return;
        const data: Campaign = await res.json();
        if (!cancelled) setCampaign(data);
      } catch {
        // silent
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [campaignId]);

  // ── Load permissions ─────────────────────────────────────────
  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;
    async function load() {
      try {
        const res = await apiClient(`/campaigns/${campaignId}/permissions`);
        if (!res.ok) return;
        const body: CampaignPermissionsResponse = await res.json();
        if (cancelled) return;
        const perms = new Set(body.permissions ?? []);
        setCanView(perms.has("teams.view"));
        setCanManage(perms.has("teams.update"));
      } catch {
        // silent
      } finally {
        if (!cancelled) setPermissionsLoaded(true);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [campaignId]);

  // ── Load teams ───────────────────────────────────────────────
  const loadTeams = useCallback(async () => {
    if (!campaignId) return;
    setLoading(true);
    setError("");

    try {
      const query = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
      });
      if (search.trim()) query.set("search", search.trim());
      if (statusFilter !== "ALL") query.set("status", statusFilter);

      const res = await apiClient(
        `/campaigns/${campaignId}/teams?${query.toString()}`,
      );
      if (!res.ok) throw new Error(await responseError(res, "Unable to load teams."));

      const result: TeamResponse = await res.json();
      setTeams(result.data ?? []);
      setPagination(
        result.pagination ?? {
          ...EMPTY_PAGINATION,
          page,
          total: result.data?.length ?? 0,
          totalPages: 1,
        },
      );
    } catch (err) {
      setTeams([]);
      setPagination(EMPTY_PAGINATION);
      setError(getMessage(err, "Unable to load teams."));
    } finally {
      setLoading(false);
    }
  }, [campaignId, page, search, statusFilter]);

  useEffect(() => { void loadTeams(); }, [loadTeams]);

  // ── Form controls ────────────────────────────────────────────
  const resetForm = useCallback(() => {
    setShowForm(false);
    setEditingTeam(null);
    setFormError("");
  }, []);

  const startCreate = useCallback(() => {
    setEditingTeam(null);
    setFormError("");
    setShowForm(true);
  }, []);

  const startEdit = useCallback((team: Team) => {
    setEditingTeam(team);
    setFormError("");
    setShowForm(true);
  }, []);

  async function handleSubmit(values: TeamFormValues) {
    if (!campaignId) return;
    const name = values.name.trim();
    if (name.length < 2) { setFormError("Team name must contain at least two characters."); return; }
    if (name.length > 100) { setFormError("Team name cannot exceed 100 characters."); return; }

    setSaving(true);
    setFormError("");
    setError("");
    setNotice("");

    try {
      const payload = { name, description: values.description.trim() || undefined };
      const endpoint = editingTeam
        ? `/campaigns/${campaignId}/teams/${editingTeam.id}`
        : `/campaigns/${campaignId}/teams`;

      const res = await apiClient(endpoint, {
        method: editingTeam ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error(await responseError(res, "Unable to save team."));

      const wasEditing = Boolean(editingTeam);
      resetForm();
      setNotice(wasEditing ? "Team updated." : "Team created.");
      await loadTeams();
    } catch (err) {
      setFormError(getMessage(err, "Unable to save team."));
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(team: Team) {
    if (!canManage) return;
    const action = team.status === "ACTIVE" ? "deactivate" : "activate";
    if (!window.confirm(action === "deactivate" ? `Deactivate ${team.name}?` : `Reactivate ${team.name}?`)) return;
    setError(""); setNotice("");
    try {
      const res = await apiClient(
        `/campaigns/${campaignId}/teams/${team.id}`,
        { method: "PATCH", body: JSON.stringify({ status: team.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" }) },
      );
      if (!res.ok) throw new Error(await responseError(res, `Unable to ${action} team.`));
      setNotice(`${team.name} ${action === "deactivate" ? "deactivated" : "reactivated"}.`);
      await loadTeams();
    } catch (err) {
      setError(getMessage(err, `Unable to ${action} team.`));
    }
  }

  async function deleteTeam(team: Team) {
    if (!canManage) return;
    const reason = window.prompt(`Reason for removing ${team.name} (optional):`);
    if (reason === null) return;
    if (!window.confirm(`Move ${team.name} to the recycle bin?`)) return;
    setError(""); setNotice("");
    try {
      const res = await apiClient(
        `/campaigns/${campaignId}/teams/${team.id}`,
        { method: "DELETE", body: JSON.stringify({ reason: reason.trim() || undefined }) },
      );
      if (!res.ok) throw new Error(await responseError(res, "Unable to remove team."));
      setNotice(`${team.name} moved to the recycle bin.`);
      await loadTeams();
    } catch (err) {
      setError(getMessage(err, "Unable to remove team."));
    }
  }

  const stats = useMemo(() => {
    let active = 0, inactive = 0;
    for (const t of teams) {
      if (t.status === "ACTIVE") active++;
      else if (t.status === "INACTIVE") inactive++;
    }
    return { total: pagination.total, active, inactive };
  }, [teams, pagination.total]);

  const hasActiveFilters = Boolean(search.trim()) || statusFilter !== "ALL";

  if (authLoading) {
    return (
      <main className="personnel-page">
        <div className="personnel-loading-panel">
          <span className="personnel-loading-indicator" />
          <p>Preparing teams workspace...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="personnel-page">
        <div className="personnel-no-campaign">
          <div className="personnel-empty-icon" aria-hidden="true">◎</div>
          <h3>Sign in required</h3>
          <p>Please sign in to view teams.</p>
        </div>
      </main>
    );
  }

  if (permissionsLoaded && !canView) {
    return (
      <main className="personnel-page">
        <div className="personnel-no-campaign">
          <div className="personnel-empty-icon" aria-hidden="true">◈</div>
          <h3>Teams are not available</h3>
          <p>You don't have permission to view teams in this campaign.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="personnel-page">
      <header className="personnel-page-header">
        <div className="personnel-page-heading">
          <div className="personnel-breadcrumb">
            <Link
              href={`/dashboard/campaigns/${campaignId}`}
              className="personnel-breadcrumb-link"
            >
              CAMPAIGN
            </Link>
            <span className="personnel-breadcrumb-separator">/</span>
            <span>TEAMS</span>
          </div>

          <h1>Teams</h1>

          <p>
            {campaign
              ? `Organise ${campaign.name}'s personnel into operational teams.`
              : "Organise campaign personnel into operational teams."}
          </p>
        </div>

        <div className="personnel-page-actions">
          {canManage && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={showForm ? resetForm : startCreate}
            >
              <span aria-hidden="true">{showForm ? "×" : "+"}</span>
              {showForm ? "Close form" : "Create team"}
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="personnel-feedback personnel-feedback-error" role="alert">
          <span className="personnel-feedback-icon" aria-hidden="true">!</span>
          <p>{error}</p>
          <button type="button" className="personnel-feedback-dismiss" onClick={() => setError("")} aria-label="Dismiss error">×</button>
        </div>
      )}

      {notice && (
        <div className="personnel-feedback personnel-feedback-success" role="status">
          <span className="personnel-feedback-icon" aria-hidden="true">✓</span>
          <p>{notice}</p>
          <button type="button" className="personnel-feedback-dismiss" onClick={() => setNotice("")} aria-label="Dismiss notification">×</button>
        </div>
      )}

      <section className="personnel-workspace">
        <section className="personnel-overview">
          <div className="personnel-overview-heading">
            <div>
              <span className="personnel-section-kicker">TEAM MANAGEMENT</span>
              <h2>Teams overview</h2>
            </div>
            <span className="personnel-total-indicator">
              {pagination.total} {pagination.total === 1 ? "team" : "teams"}
            </span>
          </div>

          <div className="personnel-summary-row">
            <div className="personnel-summary">
              <div>
                <span className="personnel-summary-label">Total teams</span>
                <strong>{stats.total.toLocaleString()}</strong>
              </div>
              <div>
                <span className="personnel-summary-label">Active</span>
                <strong>{stats.active.toLocaleString()}</strong>
              </div>
              <div>
                <span className="personnel-summary-label">Inactive</span>
                <strong>{stats.inactive.toLocaleString()}</strong>
              </div>
            </div>
          </div>
        </section>

        {showForm && canManage && (
          <section className="personnel-form-section">
            <div className="personnel-section-heading">
              <div>
                <span className="personnel-section-kicker">TEAM DETAILS</span>
                <h2>{editingTeam ? "Edit team" : "Create team"}</h2>
                <p>Define the team and its operational purpose.</p>
              </div>
            </div>
            <TeamForm
              team={editingTeam}
              saving={saving}
              error={formError}
              onSubmit={handleSubmit}
              onCancel={resetForm}
            />
          </section>
        )}

        <section className="personnel-register-section">
          <div className="personnel-register-heading">
            <div>
              <span className="personnel-section-kicker">DIRECTORY</span>
              <h2>Campaign teams</h2>
              <p>
                Create and manage the teams that personnel can be assigned to.
                Membership is managed from the Personnel page.
              </p>
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                className="personnel-clear-filters"
                onClick={() => { setSearch(""); setStatusFilter("ALL"); setPage(1); }}
              >
                Clear filters <span aria-hidden="true">×</span>
              </button>
            )}
          </div>

          <div className="team-filters">
            <div className="team-filter">
              <label htmlFor="team-search">Search</label>
              <input
                id="team-search"
                type="search"
                placeholder="Search by team name"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              />
            </div>
            <div className="team-filter">
              <label htmlFor="team-status">Status</label>
              <select
                id="team-status"
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value as typeof statusFilter); setPage(1); }}
              >
                <option value="ALL">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="personnel-loading-panel">
              <span className="personnel-loading-indicator" />
              <p>Loading teams...</p>
            </div>
          ) : teams.length === 0 ? (
            <div className="team-empty-state">
              <div className="team-empty-icon" aria-hidden="true">◈</div>
              <h3>{hasActiveFilters ? "No teams match your filters" : "No teams yet"}</h3>
              <p>
                {hasActiveFilters
                  ? "Try adjusting your filters."
                  : "Create the first team to start organising personnel."}
              </p>
              {!hasActiveFilters && canManage && (
                <button type="button" className="btn btn-primary" onClick={startCreate}>
                  + Create first team
                </button>
              )}
            </div>
          ) : (
            <div className="team-grid">
              {teams.map((team) => {
                const isActive = team.status === "ACTIVE";
                return (
                  <article key={team.id} className="team-card">
                    <div className="team-card-header">
                      <div className="team-card-title">
                        <span
                          className={`team-status-dot ${isActive ? "team-status-dot-active" : "team-status-dot-inactive"}`}
                          aria-hidden="true"
                        />
                        <h3>{team.name}</h3>
                      </div>
                      <span className={`team-status ${isActive ? "team-status-active" : "team-status-inactive"}`}>
                        {isActive ? "Active" : "Inactive"}
                      </span>
                    </div>

                    <p className={`team-card-description ${!team.description ? "team-card-description-empty" : ""}`}>
                      {team.description || "No description provided."}
                    </p>

                    {canManage && (
                      <div className="team-card-actions">
                        <button type="button" className="team-action team-action-edit" onClick={() => startEdit(team)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          className={`team-action ${isActive ? "team-action-deactivate" : "team-action-activate"}`}
                          onClick={() => toggleStatus(team)}
                        >
                          {isActive ? "Deactivate" : "Activate"}
                        </button>
                        <button type="button" className="team-action team-action-delete" onClick={() => deleteTeam(team)}>
                          Remove
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {!loading && pagination.totalPages > 1 && (
            <div className="personnel-pagination-wrapper">
              <div className="personnel-pagination">
                <span>Page {pagination.page} of {pagination.totalPages}</span>
                <div>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={page >= pagination.totalPages}
                    onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>
      </section>
    </main>
  );
}

function TeamForm({
  team,
  saving,
  error,
  onSubmit,
  onCancel,
}: {
  team: Team | null;
  saving: boolean;
  error: string;
  onSubmit: (values: TeamFormValues) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(team?.name ?? "");
  const [description, setDescription] = useState(team?.description ?? "");

  useEffect(() => {
    setName(team?.name ?? "");
    setDescription(team?.description ?? "");
  }, [team?.id]);

  return (
    <form
      className="team-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ name, description });
      }}
    >
      {error && (
        <div className="personnel-feedback personnel-feedback-error" role="alert">
          <span className="personnel-feedback-icon" aria-hidden="true">!</span>
          <p>{error}</p>
        </div>
      )}

      <div className="team-form-grid">
        <div className="team-form-field">
          <label htmlFor="team-name">Team name</label>
          <input
            id="team-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={2}
            maxLength={100}
            placeholder="e.g. Ward Mobilisation Team"
          />
        </div>

        <div className="team-form-field team-form-field-full">
          <label htmlFor="team-description">Description (optional)</label>
          <textarea
            id="team-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Describe the team's operational purpose..."
          />
        </div>
      </div>

      <div className="team-form-actions">
        <button type="button" className="btn btn-outline" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Saving..." : team ? "Save changes" : "Create team"}
        </button>
      </div>
    </form>
  );
}