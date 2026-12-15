"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";
import type {
  PersonnelOption,
  TeamOption,
  WardOption,
} from "./calendar-types";

type PersonnelRow = PersonnelOption & {
  teamMemberships?: Array<{ id: string; team: { id: string; name: string } }>;
  ward?: { id: string; name: string } | null;
  phone?: string | null;
};

type Props = {
  campaignId: string;
  wards: WardOption[];
  personnel: PersonnelOption[];
  teams: TeamOption[];
  onClose: () => void;
  onChanged: () => void;
};

export function CalendarCreateFormPersonnel({
  campaignId,
  wards,
  teams,
  onChanged,
}: Props) {
  const [mode, setMode] = useState<"list" | "create">("list");
  const [people, setPeople] = useState<PersonnelRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  // Create form state
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [wardId, setWardId] = useState("");
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await apiClient(`/campaigns/${campaignId}/personnel?limit=200`);
      if (!res.ok) throw new Error("Unable to load personnel.");
      const data = await res.json();
      setPeople(data.data ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load personnel.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [campaignId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      setError("Enter a full name containing at least two characters.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await apiClient(`/campaigns/${campaignId}/personnel`, {
        method: "POST",
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim() || null,
          wardId: wardId || null,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(
          Array.isArray(body?.message)
            ? body.message.join(", ")
            : body?.message || "Unable to create personnel.",
        );
      }
      setNotice(`Added ${fullName.trim()}.`);
      setFullName("");
      setPhone("");
      setWardId("");
      await load();
      onChanged();
      setMode("list");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to create personnel.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function assignTeam(person: PersonnelRow, teamId: string) {
    if (!teamId) return;
    setBusy(`assign-${person.id}`);
    setError("");
    try {
      const res = await apiClient(
        `/campaigns/${campaignId}/teams/${teamId}/members`,
        { method: "POST", body: JSON.stringify({ personnelId: person.id }) },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || "Unable to assign to team.");
      }
      await load();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to assign to team.");
    } finally {
      setBusy(null);
    }
  }

  async function removeTeam(person: PersonnelRow, teamId: string) {
    if (!window.confirm(`Remove ${person.fullName} from this team?`)) return;
    setBusy(`remove-${person.id}`);
    setError("");
    try {
      const res = await apiClient(
        `/campaigns/${campaignId}/teams/${teamId}/members/${person.id}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || "Unable to remove from team.");
      }
      await load();
      onChanged();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to remove from team.",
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
            ← Back to personnel list
          </button>
          <h3 className="cal-create-mode-title">Add personnel</h3>
        </div>

        {error && (
          <div className="cal-create-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleCreate}>
          <div className="cal-create-row">
            <label htmlFor="cal-person-name">Full name</label>
            <input
              id="cal-person-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              minLength={2}
              placeholder="e.g. Jane Wanjiku"
            />
          </div>

          <div className="cal-create-row cal-create-row-split">
            <div>
              <label htmlFor="cal-person-phone">Phone</label>
              <input
                id="cal-person-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+254..."
              />
            </div>
            <div>
              <label htmlFor="cal-person-ward">Ward</label>
              <select
                id="cal-person-ward"
                value={wardId}
                onChange={(e) => setWardId(e.target.value)}
              >
                <option value="">Unassigned</option>
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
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
              {saving ? "Saving..." : "Add personnel"}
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
            Campaign personnel ({people.length})
          </h3>
          <p className="cal-create-mode-sub">
            Manage existing personnel and team memberships, or add a new person.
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
          <p>Loading personnel…</p>
        </div>
      ) : people.length === 0 ? (
        <div className="cal-create-empty-block">
          <p>No personnel added to this campaign yet.</p>
          <button
            type="button"
            className="campaign-primary-button"
            onClick={() => setMode("create")}
          >
            + Add the first person
          </button>
        </div>
      ) : (
        <div className="cal-create-list">
          {people.map((person) => {
            const memberships = person.teamMemberships ?? [];
            const assignedTeamIds = new Set(memberships.map((m) => m.team.id));
            const available = teams.filter(
              (t) => t.status === "ACTIVE" && !assignedTeamIds.has(t.id),
            );
            const isActive = person.status === "ACTIVE";

            return (
              <div
                key={person.id}
                className={`cal-create-list-row ${
                  isActive ? "" : "cal-create-list-row-inactive"
                }`}
              >
                <div className="cal-create-list-main">
                  <strong className="cal-create-list-name">
                    {person.fullName}
                  </strong>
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
                    {person.ward?.name && (
                      <span className="cal-create-meta-chip">
                        ⌖ {person.ward.name}
                      </span>
                    )}
                    {person.phone && (
                      <span className="cal-create-meta-chip">
                        {person.phone}
                      </span>
                    )}
                  </div>
                </div>

                <div className="cal-create-list-teams">
                  {memberships.length > 0 ? (
                    memberships.map((m) => (
                      <span key={m.id} className="cal-create-team-chip">
                        <span className="cal-create-team-dot" />
                        {m.team.name}
                        <button
                          type="button"
                          className="cal-create-team-chip-remove"
                          onClick={() => removeTeam(person, m.team.id)}
                          disabled={busy === `remove-${person.id}`}
                          aria-label={`Remove ${person.fullName} from ${m.team.name}`}
                        >
                          ×
                        </button>
                      </span>
                    ))
                  ) : (
                    <span className="cal-create-no-team">No team</span>
                  )}

                  {available.length > 0 && (
                    <select
                      className="cal-create-team-select"
                      aria-label={`Assign ${person.fullName} to a team`}
                      value=""
                      onChange={(e) => assignTeam(person, e.target.value)}
                      disabled={busy === `assign-${person.id}`}
                    >
                      <option value="">+ Assign team</option>
                      {available.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}