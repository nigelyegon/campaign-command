"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import type { CampaignPermissionsResponse } from "./types";

type TeamMember = {
  id: string;
  personnelId: string;
  joinedAt: string;
  personnel: { id: string; fullName: string; status: string };
};

type Team = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  memberships: TeamMember[];
  _count?: { memberships?: number };
  createdAt: string;
  updatedAt: string;
};

type TeamResponse = {
  data: Team[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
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

export function CampaignTeamsPage({ campaignId }: Props) {
  const { user, isLoading: authLoading } = useAuth();

  const [teams, setTeams] = useState<Team[]>([]);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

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

  const loadTeams = useCallback(async () => {
    if (!campaignId) return;
    setLoading(true);
    setError("");

    try {
      const res = await apiClient(`/campaigns/${campaignId}/teams?limit=100`);
      if (!res.ok) {
        throw new Error(await parseError(res, "Unable to load teams."));
      }
      const body: TeamResponse = await res.json();
      setTeams(body.data ?? []);
    } catch (err) {
      setTeams([]);
      setError(getMessage(err, "Unable to load teams."));
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    if (authLoading || !user) return;
    void loadTeams();
  }, [authLoading, user, loadTeams]);

  const activeCount = useMemo(
    () => teams.filter((t) => t.status === "ACTIVE").length,
    [teams],
  );

  const handleCreate = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      setSaving(true);
      setFormError("");
      setNotice("");

      try {
        const res = await apiClient(`/campaigns/${campaignId}/teams`, {
          method: "POST",
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim() || undefined,
          }),
        });
        if (!res.ok) {
          throw new Error(await parseError(res, "Unable to create team."));
        }
        setName("");
        setDescription("");
        setShowForm(false);
        setNotice("Team created.");
        await loadTeams();
      } catch (err) {
        setFormError(getMessage(err, "Unable to create team."));
      } finally {
        setSaving(false);
      }
    },
    [campaignId, name, description, loadTeams],
  );

  if (authLoading || loading) {
    return (
      <main className="cmp-page">
        <div className="cmp-loading-panel">
          <span className="cmp-loading-indicator" />
          <p>Loading teams...</p>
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
          <p>Please sign in to view teams.</p>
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
            <span>TEAMS</span>
          </div>
          <h1>Teams</h1>
          <p>Group personnel into teams for collaborative work assignments.</p>
        </div>
        {can("teams.create") && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowForm((v) => !v)}
          >
            <span aria-hidden="true">{showForm ? "×" : "+"}</span>
            {showForm ? "Close form" : "New team"}
          </button>
        )}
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
          <strong className="cmp-stat-value">{teams.length}</strong>
        </div>
        <div className="cmp-stat-card cmp-stat-card--success">
          <span className="cmp-stat-label">Active</span>
          <strong className="cmp-stat-value">{activeCount}</strong>
        </div>
      </section>

      {showForm && (
        <section className="cmp-form-section">
          <div className="cmp-section-heading">
            <span className="cmp-section-kicker">TEAM DETAILS</span>
            <h2>Create team</h2>
          </div>
          <form className="cmp-form" onSubmit={handleCreate}>
            {formError && <div className="cmp-form-error">{formError}</div>}
            <div className="cmp-form-row">
              <label htmlFor="team-name">Name</label>
              <input
                id="team-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                disabled={saving}
              />
            </div>
            <div className="cmp-form-row">
              <label htmlFor="team-desc">Description</label>
              <textarea
                id="team-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                disabled={saving}
              />
            </div>
            <div className="cmp-form-actions">
              <button type="button" className="btn btn-outline" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={saving || name.trim().length < 2}>
                {saving ? "Creating..." : "Create team"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="cmp-register">
        <div className="cmp-register-heading">
          <div>
            <span className="cmp-section-kicker">DIRECTORY</span>
            <h2>Campaign teams</h2>
          </div>
          <span className="cmp-total-indicator">{teams.length} {teams.length === 1 ? "team" : "teams"}</span>
        </div>

        {teams.length === 0 ? (
          <div className="cmp-empty-state">
            <div className="cmp-empty-icon" aria-hidden="true">▤</div>
            <h3>No teams yet</h3>
            <p>Create the first team to organise campaign personnel.</p>
          </div>
        ) : (
          <div className="cmp-card-grid">
            {teams.map((team) => (
              <div key={team.id} className="cmp-card">
                <div className="cmp-card-header">
                  <div>
                    <h3>{team.name}</h3>
                    {team.description && <p className="cmp-card-meta">{team.description}</p>}
                  </div>
                  <span className={`cmp-status-chip cmp-status-chip--${team.status.toLowerCase()}`}>
                    {team.status.charAt(0) + team.status.slice(1).toLowerCase()}
                  </span>
                </div>
                <div className="cmp-card-stats">
                  <div>
                    <span className="cmp-stat-label">Members</span>
                    <strong>{team._count?.memberships ?? team.memberships?.length ?? 0}</strong>
                  </div>
                </div>
                <div className="cmp-card-members">
                  {(team.memberships ?? []).slice(0, 5).map((m) => (
                    <span key={m.id} className="cmp-card-member-chip">
                      {m.personnel.fullName}
                    </span>
                  ))}
                  {(team.memberships ?? []).length > 5 && (
                    <span className="cmp-card-member-chip">+{(team.memberships ?? []).length - 5}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}