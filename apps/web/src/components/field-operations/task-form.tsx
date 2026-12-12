"use client";

import { useEffect, useState, type FormEvent } from "react";
import { apiClient } from "@/lib/api-client";
import type { ActivityOption, Task, TaskFormValues } from "./types";

type Props = {
  campaignId: string;
  task: Task | null;
  saving: boolean;
  error: string;
  onSubmit: (values: TaskFormValues) => Promise<void> | void;
  onCancel: () => void;
};

export function TaskForm({
  campaignId,
  task,
  saving,
  error,
  onSubmit,
  onCancel,
}: Props) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [description, setDescription] = useState(task?.description ?? "");
  const [activityId, setActivityId] = useState(task?.activityId ?? "");
  const [dueAt, setDueAt] = useState(
    task?.dueAt ? task.dueAt.slice(0, 10) : "",
  );

  const [activities, setActivities] = useState<ActivityOption[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadActivities() {
      setLoadingActivities(true);
      try {
        const res = await apiClient(
          `/campaigns/${campaignId}/activities`,
        );
        if (!res.ok) return;
        const data = await res.json();
        const list = Array.isArray(data) ? data : data.data ?? [];
        if (!cancelled) {
          setActivities(
            list
              .filter((a: { deletedAt?: string | null }) => !a.deletedAt)
              .map((a: { id: string; title: string; status: string }) => ({
                id: a.id,
                title: a.title,
                status: a.status,
              })),
          );
        }
      } catch {
        // Non-fatal: activity selector just stays empty
      } finally {
        if (!cancelled) setLoadingActivities(false);
      }
    }

    void loadActivities();

    return () => {
      cancelled = true;
    };
  }, [campaignId]);

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    await onSubmit({ title, description, activityId, dueAt });
  }

  return (
    <form className="tasks-form" onSubmit={handleFormSubmit}>
      {error && (
        <div className="tasks-form-error" role="alert">
          {error}
        </div>
      )}

      <div className="tasks-form-row">
        <label htmlFor="task-title">Title</label>
        <input
          id="task-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          minLength={2}
          maxLength={200}
          disabled={saving}
        />
      </div>

      <div className="tasks-form-row">
        <label htmlFor="task-description">Description</label>
        <textarea
          id="task-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={4}
          maxLength={5000}
          disabled={saving}
        />
      </div>

      <div className="tasks-form-row">
        <label htmlFor="task-activity">Activity (optional)</label>
        <select
          id="task-activity"
          value={activityId}
          onChange={(e) => setActivityId(e.target.value)}
          disabled={saving || loadingActivities}
        >
          <option value="">
            {loadingActivities ? "Loading activities..." : "No activity"}
          </option>
          {activities.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title}
            </option>
          ))}
        </select>
      </div>

      <div className="tasks-form-row">
        <label htmlFor="task-due">Due date (optional)</label>
        <input
          id="task-due"
          type="date"
          value={dueAt}
          onChange={(e) => setDueAt(e.target.value)}
          disabled={saving}
        />
      </div>

      <div className="tasks-form-actions">
        <button
          type="button"
          className="btn btn-outline"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={saving || title.trim().length < 2}
        >
          {saving ? "Saving..." : task ? "Save changes" : "Create task"}
        </button>
      </div>
    </form>
  );
}