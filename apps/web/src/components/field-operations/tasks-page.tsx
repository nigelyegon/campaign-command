"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";

import { TasksHeader } from "./tasks-header";
import { TasksStatCards } from "./tasks-stat-cards";
import { TasksFilters } from "./tasks-filters";
import { TasksTable } from "./tasks-table";
import { TasksEmptyState } from "./tasks-empty-state";
import { TaskForm } from "./task-form";

import type {
  CampaignPermissionsResponse,
  Task,
  TaskFormValues,
  MapWard,
  LocationValue,
} from "./map-types";

const INITIAL_FILTERS = {
  search: "",
  status: "ALL" as const,
  includeDeleted: false,
};

type Filters = {
  search: string;
  status: "ALL" | Task["status"];
  includeDeleted: boolean;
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

export function TasksPage({ campaignId }: Props) {
  const { user, isLoading: authLoading } = useAuth();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [mapWards, setMapWards] = useState<MapWard[]>([]);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [filters, setFilters] = useState<Filters>(INITIAL_FILTERS);
  const [showForm, setShowForm] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [formError, setFormError] = useState("");

  const can = useCallback(
    (code: string) => permissions.has(code),
    [permissions],
  );

  // ─── Load permissions ────────────────────────────────────────────

  useEffect(() => {
    if (authLoading || !user || !campaignId) return;

    let cancelled = false;

    async function loadPermissions() {
      try {
        const res = await apiClient(`/campaigns/${campaignId}/permissions`);
        if (!res.ok) {
          throw new Error(await parseError(res, "Unable to load permissions."));
        }
        const body: CampaignPermissionsResponse = await res.json();
        if (!cancelled) {
          setPermissions(new Set(body.permissions ?? []));
        }
      } catch (err) {
        if (!cancelled) {
          setError(getMessage(err, "Unable to load permissions."));
        }
      }
    }

    void loadPermissions();

    return () => {
      cancelled = true;
    };
  }, [authLoading, user, campaignId]);

  // ─── Load wards (for location picker) ────────────────────────────

  useEffect(() => {
    if (authLoading || !user || !campaignId) return;

    let cancelled = false;

    async function loadWards() {
      try {
        const res = await apiClient(
          `/campaigns/${campaignId}/field-operations/map`,
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) {
          setMapWards(data.wards ?? []);
        }
      } catch {
        // non-fatal — the picker will just have no ward polygons
      }
    }

    void loadWards();

    return () => {
      cancelled = true;
    };
  }, [authLoading, user, campaignId]);

  // ─── Load tasks ──────────────────────────────────────────────────

  const loadTasks = useCallback(async () => {
    if (!campaignId) return;

    setLoading(true);
    setError("");

    try {
      const query = new URLSearchParams();
      if (filters.includeDeleted) query.set("deleted", "true");

      const endpoint = `/campaigns/${campaignId}/tasks${
        query.toString() ? `?${query.toString()}` : ""
      }`;

      const res = await apiClient(endpoint);
      if (!res.ok) {
        throw new Error(await parseError(res, "Unable to load tasks."));
      }
      const data: Task[] = await res.json();
      setTasks(data);
    } catch (err) {
      setTasks([]);
      setError(getMessage(err, "Unable to load tasks."));
    } finally {
      setLoading(false);
    }
  }, [campaignId, filters.includeDeleted]);

  useEffect(() => {
    if (authLoading || !user) return;
    void loadTasks();
  }, [authLoading, user, loadTasks]);

  // ─── Filtered tasks (client-side) ───────────────────────────────

  const filteredTasks = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return tasks.filter((task) => {
      if (filters.status !== "ALL" && task.status !== filters.status) {
        return false;
      }
      if (q) {
        const haystack = `${task.title} ${task.description ?? ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, filters]);

  // ─── Derived stats ──────────────────────────────────────────────

  const stats = useMemo(() => {
    const counts = {
      OPEN: 0,
      IN_PROGRESS: 0,
      SUBMITTED: 0,
      VERIFIED: 0,
    };
    for (const task of tasks) {
      if (task.deletedAt) continue;
      if (task.status in counts) {
        counts[task.status as keyof typeof counts] += 1;
      }
    }
    return counts;
  }, [tasks]);

  // ─── Actions ────────────────────────────────────────────────────

  const resetForm = useCallback(() => {
    setShowForm(false);
    setEditingTask(null);
    setFormError("");
  }, []);

  const startCreate = useCallback(() => {
    setEditingTask(null);
    setFormError("");
    setShowForm(true);
  }, []);

  const startEdit = useCallback((task: Task) => {
    setEditingTask(task);
    setFormError("");
    setShowForm(true);
  }, []);

  const handleSubmit = useCallback(
    async (values: TaskFormValues) => {
      setSaving(true);
      setFormError("");
      setNotice("");

      try {
        const payload: Record<string, unknown> = {
          title: values.title.trim(),
          description: values.description.trim() || undefined,
          activityId: values.activityId || undefined,
          dueAt: values.dueAt || undefined,
        };

        // Location:
        //  - null   → explicit clear (send empty object)
        //  - object → send it
        if (values.location === null) {
          payload.location = {};
        } else if (values.location) {
          const loc: LocationValue = {};
          if (values.location.wardId) loc.wardId = values.location.wardId;
          if (values.location.constituencyId)
            loc.constituencyId = values.location.constituencyId;
          if (values.location.point) loc.point = values.location.point;
          if (values.location.area) loc.area = values.location.area;
          payload.location = loc;
        }

        const endpoint = editingTask
          ? `/campaigns/${campaignId}/tasks/${editingTask.id}`
          : `/campaigns/${campaignId}/tasks`;

        const res = await apiClient(endpoint, {
          method: editingTask ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          throw new Error(await parseError(res, "Unable to save task."));
        }

        const wasEditing = Boolean(editingTask);
        resetForm();
        setNotice(wasEditing ? "Task updated successfully." : "Task created.");
        await loadTasks();
      } catch (err) {
        setFormError(getMessage(err, "Unable to save task."));
      } finally {
        setSaving(false);
      }
    },
    [campaignId, editingTask, loadTasks, resetForm],
  );

  // Sync `(task: Task) => void` handlers. The async body is still awaited
  // internally; we just don't expose a Promise to callers (matches the
  // `TasksTable` prop type and avoids unhandled-rejection warnings).
  const softDelete = useCallback(
    (task: Task): void => {
      void (async () => {
        const reason = window.prompt(
          `Reason for deleting "${task.title}" (optional):`,
        );
        if (reason === null) return;

        const confirmed = window.confirm(
          `Move "${task.title}" to the recycle bin?`,
        );
        if (!confirmed) return;

        setError("");
        setNotice("");

        try {
          const res = await apiClient(
            `/campaigns/${campaignId}/tasks/${task.id}`,
            {
              method: "DELETE",
              body: JSON.stringify({ reason: reason.trim() || undefined }),
            },
          );
          if (!res.ok) {
            throw new Error(await parseError(res, "Unable to delete task."));
          }
          setNotice(`"${task.title}" moved to the recycle bin.`);
          await loadTasks();
        } catch (err) {
          setError(getMessage(err, "Unable to delete task."));
        }
      })();
    },
    [campaignId, loadTasks],
  );

  const restore = useCallback(
    (task: Task): void => {
      void (async () => {
        const confirmed = window.confirm(
          `Restore "${task.title}" to the task list?`,
        );
        if (!confirmed) return;

        setError("");
        setNotice("");

        try {
          const res = await apiClient(
            `/campaigns/${campaignId}/tasks/${task.id}/restore`,
            { method: "PATCH" },
          );
          if (!res.ok) {
            throw new Error(await parseError(res, "Unable to restore task."));
          }
          setNotice(`"${task.title}" restored.`);
          await loadTasks();
        } catch (err) {
          setError(getMessage(err, "Unable to restore task."));
        }
      })();
    },
    [campaignId, loadTasks],
  );

  // ─── Auth gate ──────────────────────────────────────────────────

  if (authLoading) {
    return (
      <main className="tasks-page">
        <div className="tasks-loading-panel">
          <span className="tasks-loading-indicator" />
          <p>Preparing your task workspace...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="tasks-page">
        <div className="tasks-no-campaign">
          <div className="tasks-empty-icon" aria-hidden="true">◎</div>
          <h3>Sign in required</h3>
          <p>Please sign in to view campaign tasks.</p>
        </div>
      </main>
    );
  }

  // ─── Page ───────────────────────────────────────────────────────

  return (
    <main className="tasks-page">
      <TasksHeader
        campaignId={campaignId}
        includeDeleted={filters.includeDeleted}
        canCreate={can("tasks.create")}
        onToggleDeleted={() =>
          setFilters({
            ...INITIAL_FILTERS,
            includeDeleted: !filters.includeDeleted,
          })
        }
        onCreate={startCreate}
        showForm={showForm}
        onCloseForm={resetForm}
      />

      {error && (
        <div className="tasks-feedback tasks-feedback-error" role="alert">
          <span className="tasks-feedback-icon" aria-hidden="true">!</span>
          <p>{error}</p>
          <button
            type="button"
            className="tasks-feedback-dismiss"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {notice && (
        <div className="tasks-feedback tasks-feedback-success" role="status">
          <span className="tasks-feedback-icon" aria-hidden="true">✓</span>
          <p>{notice}</p>
          <button
            type="button"
            className="tasks-feedback-dismiss"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}

      {!filters.includeDeleted && <TasksStatCards stats={stats} />}

      {showForm && (
        <section className="tasks-form-section">
          <div className="tasks-section-heading">
            <span className="tasks-section-kicker">TASK DETAILS</span>
            <h2>{editingTask ? "Edit task" : "New task"}</h2>
          </div>
          <TaskForm
            campaignId={campaignId}
            task={editingTask}
            wards={mapWards}
            saving={saving}
            error={formError}
            onSubmit={handleSubmit}
            onCancel={resetForm}
          />
        </section>
      )}

      <section className="tasks-register-section">
        <div className="tasks-register-heading">
          <div>
            <span className="tasks-section-kicker">
              {filters.includeDeleted ? "ARCHIVE" : "DIRECTORY"}
            </span>
            <h2>{filters.includeDeleted ? "Deleted tasks" : "Tasks"}</h2>
            <p>
              {filters.includeDeleted
                ? "Restore tasks when they need to return to the active list."
                : "Create, assign and track work across the campaign."}
            </p>
          </div>
          <span className="tasks-total-indicator">
            {filteredTasks.length}{" "}
            {filteredTasks.length === 1 ? "task" : "tasks"}
          </span>
        </div>

        {!filters.includeDeleted && (
          <TasksFilters filters={filters} onChange={setFilters} />
        )}

        {loading ? (
          <div className="tasks-loading-panel">
            <span className="tasks-loading-indicator" />
            <p>Loading tasks...</p>
          </div>
        ) : filteredTasks.length === 0 ? (
          <TasksEmptyState
            deleted={filters.includeDeleted}
            canCreate={can("tasks.create")}
            onCreate={startCreate}
          />
        ) : (
          <TasksTable
            campaignId={campaignId}
            tasks={filteredTasks}
            canEdit={can("tasks.update")}
            canDelete={can("tasks.delete")}
            onEdit={startEdit}
            onSoftDelete={softDelete}
            onRestore={restore}
            deleted={filters.includeDeleted}
          />
        )}
      </section>
    </main>
  );
}