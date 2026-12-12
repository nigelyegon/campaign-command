"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";
import { apiClient } from "@/lib/api-client";
import type {
  Task,
  PersonnelOption,
  TeamOption,
  AssignmentTargetType,
} from "./types";

type Props = {
  task: Task;
  campaignId: string;
  canAssign: boolean;
  onRefresh: () => Promise<void> | void;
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

export function TaskDetailAssignments({
  task,
  campaignId,
  canAssign,
  onRefresh,
}: Props) {
  const [personnel, setPersonnel] = useState<PersonnelOption[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [targetType, setTargetType] = useState<AssignmentTargetType>("PERSONNEL");
  const [selectedId, setSelectedId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Load personnel + teams
  useEffect(() => {
    if (!campaignId) return;

    let cancelled = false;

    async function loadOptions() {
      setLoadingOptions(true);
      try {
        const [pRes, tRes] = await Promise.all([
          apiClient(`/campaigns/${campaignId}/personnel?limit=100&status=ACTIVE`),
          apiClient(`/campaigns/${campaignId}/teams?limit=100&status=ACTIVE`),
        ]);

        if (!cancelled) {
          if (pRes.ok) {
            const pBody = await pRes.json();
            const pData = Array.isArray(pBody) ? pBody : pBody.data ?? [];
            setPersonnel(
              pData
                .filter((p: { deletedAt?: string | null; status: string }) => !p.deletedAt && p.status === "ACTIVE")
                .map((p: { id: string; fullName: string; status: string }) => ({
                  id: p.id,
                  fullName: p.fullName,
                  status: p.status,
                })),
            );
          }
          if (tRes.ok) {
            const tBody = await tRes.json();
            const tData = Array.isArray(tBody) ? tBody : tBody.data ?? [];
            setTeams(
              tData
                .filter((t: { deletedAt?: string | null; status: string }) => !t.deletedAt && t.status === "ACTIVE")
                .map((t: { id: string; name: string; status: string }) => ({
                  id: t.id,
                  name: t.name,
                  status: t.status,
                })),
            );
          }
        }
      } catch {
        // silent
      } finally {
        if (!cancelled) setLoadingOptions(false);
      }
    }

    void loadOptions();

    return () => {
      cancelled = true;
    };
  }, [campaignId]);

  const submitAssignment = useCallback(async () => {
    if (!selectedId) return;
    setSaving(true);
    setError("");

    try {
      const body =
        targetType === "PERSONNEL"
          ? { targetType: "PERSONNEL", personnelId: selectedId }
          : { targetType: "TEAM", teamId: selectedId };

      const res = await apiClient(
        `/campaigns/${campaignId}/tasks/${task.id}/assignments`,
        {
          method: "POST",
          body: JSON.stringify(body),
        },
      );
      if (!res.ok) {
        throw new Error(await parseError(res, "Unable to assign."));
      }
      setShowForm(false);
      setSelectedId("");
      await onRefresh();
    } catch (err) {
      setError(getMessage(err, "Unable to assign."));
    } finally {
      setSaving(false);
    }
  }, [campaignId, task.id, targetType, selectedId, onRefresh]);

  const removeAssignment = useCallback(
    async (assignmentId: string, label: string) => {
      const confirmed = window.confirm(
        `Remove ${label} from this task?`,
      );
      if (!confirmed) return;

      setError("");

      try {
        const res = await apiClient(
          `/campaigns/${campaignId}/tasks/${task.id}/assignments/${assignmentId}`,
          { method: "DELETE" },
        );
        if (!res.ok) {
          throw new Error(await parseError(res, "Unable to remove assignment."));
        }
        await onRefresh();
      } catch (err) {
        setError(getMessage(err, "Unable to remove assignment."));
      }
    },
    [campaignId, task.id, onRefresh],
  );

  const assignments = task.assignments ?? [];

  return (
    <section className="task-detail-section">
      <div className="task-detail-section-heading">
        <h2>Assignments</h2>
        {canAssign && !showForm && (
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setShowForm(true)}
          >
            + Assign
          </button>
        )}
      </div>

      {error && (
        <div className="task-detail-section-error" role="alert">
          {error}
        </div>
      )}

      {assignments.length === 0 ? (
        <p className="task-detail-section-empty">
          No one is assigned to this task yet.
        </p>
      ) : (
        <ul className="task-assignment-list">
          {assignments.map((a) => {
            const label =
              a.targetType === "PERSONNEL"
                ? a.personnel?.fullName ?? "Personnel"
                : `Team · ${a.team?.name ?? "Team"}`;
            return (
              <li key={a.id} className="task-assignment-item">
                <div className="task-assignment-item-main">
                  <span
                    className={`task-assignment-type task-assignment-type--${a.targetType.toLowerCase()}`}
                  >
                    {a.targetType === "PERSONNEL" ? "Person" : "Team"}
                  </span>
                  <span className="task-assignment-label">{label}</span>
                  <span
                    className={`task-assignment-status task-assignment-status--${a.status.toLowerCase()}`}
                  >
                    {a.status}
                  </span>
                </div>
                {canAssign && (
                  <button
                    type="button"
                    className="task-assignment-remove"
                    onClick={() => removeAssignment(a.id, label)}
                    aria-label={`Remove ${label}`}
                  >
                    ×
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {showForm && (
        <div className="task-assignment-form">
          <div className="task-assignment-form-row">
            <label>Assign to</label>
            <div className="task-assignment-tabs">
              <button
                type="button"
                className={`task-assignment-tab ${
                  targetType === "PERSONNEL" ? "active" : ""
                }`}
                onClick={() => {
                  setTargetType("PERSONNEL");
                  setSelectedId("");
                }}
              >
                Personnel
              </button>
              <button
                type="button"
                className={`task-assignment-tab ${
                  targetType === "TEAM" ? "active" : ""
                }`}
                onClick={() => {
                  setTargetType("TEAM");
                  setSelectedId("");
                }}
              >
                Team
              </button>
            </div>
          </div>

          <div className="task-assignment-form-row">
            <label htmlFor="assignment-target">
              {targetType === "PERSONNEL" ? "Personnel" : "Team"}
            </label>
            <select
              id="assignment-target"
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
              disabled={saving || loadingOptions}
            >
              <option value="">
                {loadingOptions
                  ? "Loading..."
                  : targetType === "PERSONNEL"
                    ? "Select a person"
                    : "Select a team"}
              </option>
              {targetType === "PERSONNEL"
                ? personnel.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName}
                    </option>
                  ))
                : teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
            </select>
          </div>

          <div className="task-assignment-form-actions">
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => {
                setShowForm(false);
                setSelectedId("");
                setError("");
              }}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={submitAssignment}
              disabled={saving || !selectedId}
            >
              {saving ? "Assigning..." : "Assign"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}