"use client";

import { useCallback, useEffect, useState } from "react";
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

  const loadTask = useCallback(async () => {
    if (!campaignId || !taskId) return;

    setLoading(true);
    setError("");

    try {
      const res = await apiClient(`/campaigns/${campaignId}/tasks/${taskId}`);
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

  const updateStatus = useCallback(
    async (status: TaskStatus) => {
      if (!task) return;

      setUpdatingStatus(true);
      setError("");
      setNotice("");

      try {
        const res = await apiClient(`/campaigns/${campaignId}/tasks/${task.id}`, {
          method: "PATCH",
          body: JSON.stringify({ status }),
        });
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

  const refresh = useCallback(async () => {
    await loadTask();
  }, [loadTask]);

  // ─── Loading state ────────────────────────────────────────────

  if (authLoading || loading) {
    return (
      <main className="dashboard-overview">
        <div className="dashboard-overview-loading">
          <span className="campaign-loading-indicator" />
          <p>Loading task...</p>
        </div>
      </main>
    );
  }

  // ─── Auth gate ────────────────────────────────────────────────

  if (!user) {
    return (
      <main className="dashboard-overview">
        <div className="overview-empty-state">
          <div className="overview-empty-icon" aria-hidden="true">◎</div>
          <h3>Sign in required</h3>
          <p>Please sign in to view this task.</p>
        </div>
      </main>
    );
  }

  // ─── Not found ────────────────────────────────────────────────

  if (!task) {
    return (
      <main className="dashboard-overview">
        {error && (
          <div className="overview-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")}>
              Dismiss
            </button>
          </div>
        )}
        <div className="overview-empty-state">
          <div className="overview-empty-icon" aria-hidden="true">◈</div>
          <h3>Task not found</h3>
          <p>
            This task doesn&apos;t exist or you don&apos;t have permission to
            view it.
          </p>
          <Link
            href={`/dashboard/campaigns/${campaignId}/tasks`}
            className="campaign-secondary-button"
          >
            ← Back to tasks
          </Link>
        </div>
      </main>
    );
  }

  // ─── Page ─────────────────────────────────────────────────────

  return (
    <main className="dashboard-overview td-page">
     <nav className="td-breadcrumb" aria-label="Breadcrumb">
  <ol className="td-breadcrumb-list">
    <li className="td-breadcrumb-item">
      <Link href={`/dashboard/campaigns/${campaignId}`} className="td-breadcrumb-link">
        <span className="td-breadcrumb-icon" aria-hidden="true">▦</span>
        Campaign
      </Link>
    </li>
    <li className="td-breadcrumb-sep" aria-hidden="true">›</li>
    <li className="td-breadcrumb-item">
      <Link href={`/dashboard/campaigns/${campaignId}/tasks`} className="td-breadcrumb-link">
        Tasks
      </Link>
    </li>
    <li className="td-breadcrumb-sep" aria-hidden="true">›</li>
    <li className="td-breadcrumb-item">
      <span className="td-breadcrumb-current" aria-current="page">
        {task.title}
      </span>
    </li>
  </ol>
</nav>

      {error && (
        <div className="overview-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}

      {notice && (
        <div className="overview-success" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice("")}>
            Dismiss
          </button>
        </div>
      )}

      <TaskDetailHeader
        task={task}
        campaignId={campaignId}
        actions={
          can("tasks.update") ? (
            <TaskDetailStatusActions
              task={task}
              updating={updatingStatus}
              onUpdate={updateStatus}
            />
          ) : null
        }
      />

      <div className="td-grid">
        <div className="td-main">
          <TaskDetailFieldReports
            task={task}
            campaignId={campaignId}
            canSubmit={can("field_reports.submit")}
            canVerify={can("field_reports.verify")}
            onRefresh={refresh}
          />
        </div>

        <aside className="td-side">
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