"use client";

import Link from "next/link";
import type { Task } from "./map-types";

type Props = {
  campaignId: string;
  tasks: Task[];
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (task: Task) => void;
  onSoftDelete: (task: Task) => void;
  onRestore: (task: Task) => void;
  deleted: boolean;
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

function assigneeLabel(task: Task): string {
  if (!task.assignments || task.assignments.length === 0) {
    return "Unassigned";
  }
  const labels = task.assignments.map((a) => {
    if (a.targetType === "PERSONNEL" && a.personnel) {
      return a.personnel.fullName;
    }
    if (a.targetType === "TEAM" && a.team) {
      return `Team · ${a.team.name}`;
    }
    return "—";
  });
  if (labels.length === 1) return labels[0];
  return `${labels[0]} +${labels.length - 1}`;
}

export function TasksTable({
  campaignId,
  tasks,
  canEdit,
  canDelete,
  onEdit,
  onSoftDelete,
  onRestore,
  deleted,
}: Props) {
  return (
    <div className="tasks-table-wrapper">
      <table className="tasks-table">
        <thead>
          <tr>
            <th>Task</th>
            <th>Status</th>
            <th>Assignees</th>
            <th>Due</th>
            <th className="tasks-table-actions-header">Actions</th>
          </tr>
        </thead>
        <tbody>
          {tasks.map((task) => (
            <tr key={task.id} className="tasks-row">
              <td>
                <Link
                  href={`/dashboard/campaigns/${campaignId}/tasks/${task.id}`}
                  className="tasks-row-link"
                >
                  {task.title}
                </Link>
                {task.description && (
                  <div className="tasks-row-description">
                    {task.description}
                  </div>
                )}
                {task.activity && (
                  <div className="tasks-row-activity">
                    Activity · {task.activity.title}
                  </div>
                )}
              </td>
              <td>
                <span
                  className={`tasks-status-chip tasks-status-chip--${task.status.toLowerCase()}`}
                >
                  {STATUS_LABELS[task.status]}
                </span>
              </td>
              <td>{assigneeLabel(task)}</td>
              <td>{formatDate(task.dueAt)}</td>
              <td className="tasks-row-actions">
                {deleted ? (
                  canDelete && (
                    <button
                      type="button"
                      className="btn btn-sm btn-outline"
                      onClick={() => onRestore(task)}
                    >
                      Restore
                    </button>
                  )
                ) : (
                  <>
                    {canEdit && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => onEdit(task)}
                      >
                        Edit
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() => onSoftDelete(task)}
                      >
                        Delete
                      </button>
                    )}
                  </>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}