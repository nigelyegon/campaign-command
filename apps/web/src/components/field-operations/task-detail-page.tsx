"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import { TaskDetailHeader } from "./task-detail-header";
import { TaskDetailStatusActions } from "./task-detail-status-actions";
import { TaskDetailAssignments } from "./task-detail-assignments";
import { TaskDetailFieldReports } from "./task-detail-field-reports";
import type {
  CampaignPermissionsResponse,
  Task,
  TaskStatus,
} from "./types";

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
  taskId: string;
};

export function TaskDetailPage({ campaignId, taskId }: Props) {
  const { user, isLoading: authLoading } = useAuth();

  const [task, setTask] = useState<Task | null>(null);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const can = useCallback(
    (code: string) => permissions.has(code),
    [permissions],
  );

  // Permissions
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

  // Task
  const loadTask = useCallback(async () => {
    if (!campaignId || !taskId) return;

    setLoading(true);
    setError("");

    try {
      const res = await apiClient(
        `/campaigns/${campaignId}/tasks/${taskId}`,
      );
      if (!res.ok) {
        throw new Error(await parseError(res, "Unable to load task."));
      }
      const data: Task = await res.json();
      setTask(data);
    } catch (err) {
      setTask(null);
      setError(getMessage(err, "Unable to load task."));
    } finally {
      setLoading(false);
    }
  }, [campaignId, taskId]);

  useEffect(() => {
    if (authLoading || !user) return;
    void loadTask();
  }, [authLoading, user, loadTask]);

  // Status update
  const updateStatus = useCallback(
    async (status: TaskStatus) => {
      if (!task) return;

      setUpdatingStatus(true);
      setError("");
      setNotice("");

      try {
        const res = await apiClient(
          `/campaigns/${campaignId}/tasks/${task.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({ status }),
          },
        );
        if (!res.ok) {
          throw new Error(await parseError(res, "Unable to update status."));
        }
        setNotice(`Task marked as ${status.toLowerCase().replaceAll("_", " ")}.`);
        await loadTask();
      } catch (err) {
        setError(getMessage(err, "Unable to update status."));
      } finally {
        setUpdatingStatus(false);
      }
    },
    [campaignId, task, loadTask],
  );

  // Refresh callback passed to children
  const refresh = useCallback(async () => {
    await loadTask();
  }, [loadTask]);

  // ─── Render ────────────────────────────────────────────────────

  if (authLoading || loading) {
    return (
      <main className="task-detail-page">
        <div className="task-detail-loading-panel">
          <span className="task-detail-loading-indicator" />
          <p>Loading task...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="task-detail-page">
        <div className="task-detail-empty-state">
          <div className="task-detail-empty-icon" aria-hidden="true">◎</div>
          <h3>Sign in required</h3>
          <p>Please sign in to view this task.</p>
        </div>
      </main>
    );
  }

  if (!task) {
    return (
      <main className="task-detail-page">
        {error && (
          <div className="task-detail-feedback task-detail-feedback-error" role="alert">
            <p>{error}</p>
          </div>
        )}
        <div className="task-detail-empty-state">
          <div className="task-detail-empty-icon" aria-hidden="true">◈</div>
          <h3>Task not found</h3>
          <p>
            This task doesn't exist or you don't have permission to view it.
          </p>
          <Link
            href={`/dashboard/campaigns/${campaignId}/tasks`}
            className="btn btn-outline"
          >
            ← Back to tasks
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="task-detail-page">
      <nav className="task-detail-breadcrumb">
        <Link href={`/dashboard/campaigns/${campaignId}`}>CAMPAIGN</Link>
        <span className="task-detail-breadcrumb-separator">/</span>
        <Link href={`/dashboard/campaigns/${campaignId}/tasks`}>TASKS</Link>
        <span className="task-detail-breadcrumb-separator">/</span>
        <span className="task-detail-breadcrumb-current">
          {task.title.slice(0, 40)}
          {task.title.length > 40 ? "…" : ""}
        </span>
      </nav>

      {error && (
        <div className="task-detail-feedback task-detail-feedback-error" role="alert">
          <span className="task-detail-feedback-icon" aria-hidden="true">!</span>
          <p>{error}</p>
          <button
            type="button"
            className="task-detail-feedback-dismiss"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {notice && (
        <div className="task-detail-feedback task-detail-feedback-success" role="status">
          <span className="task-detail-feedback-icon" aria-hidden="true">✓</span>
          <p>{notice}</p>
          <button
            type="button"
            className="task-detail-feedback-dismiss"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}

      <TaskDetailHeader task={task} campaignId={campaignId} />

      {can("tasks.update") && (
        <TaskDetailStatusActions
          task={task}
          updating={updatingStatus}
          onUpdate={updateStatus}
        />
      )}

      <div className="task-detail-grid">
        <div className="task-detail-main">
          <TaskDetailFieldReports
            task={task}
            campaignId={campaignId}
            canSubmit={can("field_reports.submit")}
            canVerify={can("field_reports.verify")}
            onRefresh={refresh}
          />
        </div>

        <aside className="task-detail-sidebar">
          <TaskDetailAssignments
            task={task}
            campaignId={campaignId}
            canAssign={can("tasks.assign")}
            onRefresh={refresh}
          />
        </aside>
      </div>
    </main>
  );
}