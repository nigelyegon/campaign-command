"use client";

import type { Task, TaskStatus } from "./types";

type Props = {
  task: Task;
  updating: boolean;
  onUpdate: (status: TaskStatus) => Promise<void> | void;
};

const NEXT_ACTIONS: Partial<
  Record<TaskStatus, Array<{ label: string; status: TaskStatus; primary?: boolean }>>
> = {
  DRAFT: [
    { label: "Publish (open)", status: "OPEN", primary: true },
    { label: "Cancel", status: "CANCELLED" },
  ],
  OPEN: [
    { label: "Start work", status: "IN_PROGRESS", primary: true },
    { label: "Cancel", status: "CANCELLED" },
  ],
  IN_PROGRESS: [
    { label: "Mark as submitted", status: "SUBMITTED", primary: true },
    { label: "Cancel", status: "CANCELLED" },
  ],
  SUBMITTED: [
    { label: "Mark as verified", status: "VERIFIED", primary: true },
    { label: "Reopen", status: "IN_PROGRESS" },
  ],
  VERIFIED: [],
  CANCELLED: [{ label: "Reopen", status: "OPEN", primary: true }],
};

export function TaskDetailStatusActions({ task, updating, onUpdate }: Props) {
  const actions = NEXT_ACTIONS[task.status] ?? [];

  if (actions.length === 0) return null;

  return (
    <section className="task-status-actions">
      <span className="task-status-actions-label">Actions</span>
      <div className="task-status-actions-buttons">
        {actions.map((action) => (
          <button
            key={action.status}
            type="button"
            className={
              action.primary
                ? "campaign-primary-button"
                : "campaign-secondary-button"
            }
            onClick={() => onUpdate(action.status)}
            disabled={updating}
          >
            {updating ? "Updating..." : action.label}
          </button>
        ))}
      </div>
    </section>
  );
}