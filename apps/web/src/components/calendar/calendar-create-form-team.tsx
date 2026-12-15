"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";
import type { PersonnelOption, TeamOption } from "./calendar-types";

type TeamRow = TeamOption & {
  description?: string | null;
  _count?: { memberships: number };
  memberships?: Array<{
    id: string;
    personnelId: string;
    personnel: { id: string; fullName: string; status: string };
  }>;
};

type Props = {
  campaignId: string;
  teams: TeamOption[];
  personnel: PersonnelOption[];
  onClose: () => void;
  onChanged: () => void;
};

export function CalendarCreateFormTeam({
  campaignId,
  personnel,
  onChanged,
}: Props) {
  const [mode, setMode] = useState<"list" | "create">("list");
  const [rows, setRows] = useState<TeamRow[]>([]);
  const [expandedTeamId, setExpandedTeamId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  // Create form state
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient(`/campaigns/${campaignId}/teams?limit=200`);
      if (!res.ok) throw new Error("Unable to load teams.");
      const data = await res.json();
      setRows(data.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load teams.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  async function loadTeamDetail(teamId: string) {
    try {
      const res = await apiClient(`/campaigns/${campaignId}/teams/${teamId}`);
      if (!res.ok) return;
      const detail: TeamRow = await res.json();
      setRows((prev) =>
        prev.map((r) => (r.id === teamId ? { ...r, ...detail } : r)),
      );
    } catch {
      // silent
    }
  }

  async function toggleExpand(teamId: string) {
    if (expandedTeamId === teamId) {
      setExpandedTeamId(null);
      return;
    }
    setExpandedTeamId(teamId);
    await loadTeamDetail(teamId);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError("Team name must contain at least two characters.");
      return;
    }
    setSaving(true);
    setError("");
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
        const body = await res.json().catch(() => ({}));
        throw new Error(
          Array.isArray(body?.message)
            ? body.message.join(", ")
            : body?.message || "Unable to create team.",
        );
      }
      setNotice(`Created team "${name.trim()}".`);
      setName("");
      setDescription("");
      await load();
      onChanged();
      setMode("list");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create team.");
    } finally {
      setSaving(false);
    }
  }

  async function addMember(teamId: string, personnelId: string) {
    if (!personnelId) return;
    setBusy(`add-${teamId}`);
    setError("");
    try {
      const res = await apiClient(
        `/campaigns/${campaignId}/teams/${teamId}/members`,
        { method: "POST", body: JSON.stringify({ personnelId }) },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || "Unable to add member.");
      }
      await loadTeamDetail(teamId);
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add member.");
    } finally {
      setBusy(null);
    }
  }

  async function removeMember(teamId: string, membership: NonNullable<TeamRow["memberships"]>[number]) {
    if (!window.confirm(`Remove ${membership.personnel.fullName} from this team?`))
      return;
    setBusy(`remove-${teamId}-${membership.personnelId}`);
    setError("");
    try {
      const res = await apiClient(
        `/campaigns/${campaignId}/teams/${teamId}/members/${membership.personnelId}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || "Unable to remove member.");
      }
      await loadTeamDetail(teamId);
      await load();
      onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to remove member.",
      );
    } finally {
      setBusy(null);
    }
  }

  // ── CREATE MODE ─────────────────────────────────────────────
  if (mode === "create") {
    return (
      <div className="cal-create-form">
        <div className="cal-create-mode-header">
          <button
            type="button"
            className="cal-create-back"
            onClick={() => {
              setMode("list");
              setError("");
            }}
          >
            ← Back to teams list
          </button>
          <h3 className="cal-create-mode-title">Create team</h3>
        </div>

        {error && (
          <div className="cal-create-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleCreate}>
          <div className="cal-create-row">
            <label htmlFor="cal-team-name">Team name</label>
            <input
              id="cal-team-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
              maxLength={100}
              placeholder="e.g. Ward Mobilisation Team"
            />
          </div>

          <div className="cal-create-row">
            <label htmlFor="cal-team-description">Description</label>
            <textarea
              id="cal-team-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="Optional"
            />
          </div>

          <div className="cal-create-actions">
            <button
              type="button"
              className="campaign-secondary-button"
              onClick={() => {
                setMode("list");
                setError("");
              }}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="campaign-primary-button"
              disabled={saving}
            >
              {saving ? "Creating..." : "Create team"}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // ── LIST MODE (default) ──────────────────────────────────────
  return (
    <div className="cal-create-form">
      <div className="cal-create-mode-header">
        <div>
          <h3 className="cal-create-mode-title">
            Campaign teams ({rows.length})
          </h3>
          <p className="cal-create-mode-sub">
            Manage existing teams and memberships, or create a new team.
          </p>
        </div>
        <button
          type="button"
          className="campaign-primary-button"
          onClick={() => setMode("create")}
        >
          + Add new
        </button>
      </div>

      {error && (
        <div className="cal-create-error" role="alert">
          {error}
        </div>
      )}

      {notice && (
        <div className="cal-create-notice" role="status">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="cal-create-loading">
          <span className="campaign-loading-indicator" />
          <p>Loading teams…</p>
        </div>
      ) : rows.length === 0 ? (
        <div className="cal-create-empty-block">
          <p>No teams created for this campaign yet.</p>
          <button
            type="button"
            className="campaign-primary-button"
            onClick={() => setMode("create")}
          >
            + Create the first team
          </button>
        </div>
      ) : (
        <div className="cal-create-list">
          {rows.map((team) => {
            const expanded = expandedTeamId === team.id;
            const memberships = team.memberships ?? [];
            const memberCount =
              memberships.length ?? team._count?.memberships ?? 0;
            const memberIds = new Set(memberships.map((m) => m.personnelId));
            const isActive = team.status === "ACTIVE";
            return (
              <div key={team.id} className="cal-create-team-block">
                <button
                  type="button"
                  className="cal-create-team-row"
                  onClick={() => toggleExpand(team.id)}
                  aria-expanded={expanded}
                >
                  <div className="cal-create-team-main">
                    <strong className="cal-create-list-name">{team.name}</strong>
                    <div className="cal-create-list-meta">
                      <span
                        className={`cal-create-status ${
                          isActive
                            ? "cal-create-status-active"
                            : "cal-create-status-inactive"
                        }`}
                      >
                        {isActive ? "Active" : "Inactive"}
                      </span>
                      <span className="cal-create-meta-chip">
                        {memberCount}{" "}
                        {memberCount === 1 ? "member" : "members"}
                      </span>
                    </div>
                    {team.description && (
                      <p className="cal-create-team-desc">{team.description}</p>
                    )}
                  </div>
                  <span className="cal-create-team-chevron" aria-hidden="true">
                    {expanded ? "▾" : "▸"}
                  </span>
                </button>

                {expanded && (
                  <div className="cal-create-team-body">
                    {memberships.length === 0 ? (
                      <p className="cal-create-empty-inline">
                        No members yet. Add one below.
                      </p>
                    ) : (
                      <ul className="cal-create-member-list">
                        {memberships.map((m) => (
                          <li key={m.id} className="cal-create-member-row">
                            <span className="cal-create-member-avatar">
                              {m.personnel.fullName
                                .trim()
                                .charAt(0)
                                .toUpperCase()}
                            </span>
                            <span className="cal-create-member-name">
                              {m.personnel.fullName}
                            </span>
                            <button
                              type="button"
                              className="cal-create-member-remove"
                              onClick={() => removeMember(team.id, m)}
                              disabled={
                                busy ===
                                `remove-${team.id}-${m.personnelId}`
                              }
                            >
                              Remove
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {personnel.length > 0 && (
                      <select
                        className="cal-create-member-select"
                        aria-label={`Add a person to ${team.name}`}
                        value=""
                        onChange={(e) => addMember(team.id, e.target.value)}
                        disabled={busy === `add-${team.id}`}
                      >
                        <option value="">+ Add member</option>
                        {personnel
                          .filter((p) => !memberIds.has(p.id))
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.fullName}
                            </option>
                          ))}
                      </select>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}