"use client";

import Link from "next/link";
import type { Task } from "./types";

type Props = {
  task: Task;
  campaignId: string;
};

const STATUS_LABELS: Record<Task["status"], string> = {
  DRAFT: "Draft",
  OPEN: "Open",
  IN_PROGRESS: "In progress",
  SUBMITTED: "Submitted",
  VERIFIED: "Verified",
  CANCELLED: "Cancelled",
};

function formatDate(value: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function TaskDetailHeader({ task, campaignId }: Props) {
  return (
    <header className="task-detail-header">
      <div className="task-detail-header-main">
        <div className="task-detail-header-top">
          <span
            className={`task-detail-status-chip task-detail-status-chip--${task.status.toLowerCase()}`}
          >
            {STATUS_LABELS[task.status]}
          </span>
          {task.dueAt && (
            <span className="task-detail-due">
              Due {formatDate(task.dueAt)}
            </span>
          )}
        </div>

        <h1 className="task-detail-title">{task.title}</h1>

        {task.description && (
          <p className="task-detail-description">{task.description}</p>
        )}

        {task.activity && (
          <div className="task-detail-activity">
            <span className="task-detail-activity-label">Activity</span>
            <span className="task-detail-activity-title">
              {task.activity.title}
              {task.activity.deletedAt && (
                <span className="task-detail-activity-deleted"> (deleted)</span>
              )}
            </span>
          </div>
        )}
      </div>
    </header>
  );
}