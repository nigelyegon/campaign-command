"use client";

import { useEffect, useState, type FormEvent } from "react";
import { apiClient } from "@/lib/api-client";
import { LocationPicker } from "./location-picker";
import type {
  ActivityOption,
  LocationValue,
  MapWard,
  Task,
  TaskFormValues,
} from "./map-types";

type Props = {
  campaignId: string;
  task: Task | null;
  wards: MapWard[];
  saving: boolean;
  error: string;
  onSubmit: (values: TaskFormValues) => Promise<void> | void;
  onCancel: () => void;
};

export function TaskForm({
  campaignId,
  task,
  wards,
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

  const [location, setLocation] = useState<LocationValue | null>(
    task?.locationPoint || task?.locationArea
      ? {
          wardId: task.wardId ?? undefined,
          constituencyId: task.constituencyId ?? undefined,
          point: task.locationPoint ?? undefined,
          area: task.locationArea ?? undefined,
        }
      : null,
  );
  const [showPicker, setShowPicker] = useState(false);

  const [activities, setActivities] = useState<ActivityOption[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoadingActivities(true);
      try {
        const res = await apiClient(`/campaigns/${campaignId}/activities`);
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
        // ignore
      } finally {
        if (!cancelled) setLoadingActivities(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [campaignId]);

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    await onSubmit({
      title,
      description,
      activityId,
      dueAt,
      location,
    });
  }

  const locationSummary = (() => {
    if (!location) return "No location set";
    const parts: string[] = [];
    if (location.wardId) {
      const ward = wards.find((w) => w.id === location.wardId);
      parts.push(ward?.name ?? "Ward");
    }
    if (location.point) {
      parts.push(
        `pin (${location.point.coordinates[1].toFixed(4)}, ${location.point.coordinates[0].toFixed(4)})`,
      );
    }
    if (location.area) {
      parts.push("drawn area");
    }
    return parts.length > 0 ? parts.join(" · ") : "No location set";
  })();

  return (
    <>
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

        <div className="tasks-form-row">
          <label>Location</label>
          <div className="location-summary">
            <span>{locationSummary}</span>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => setShowPicker(true)}
              disabled={saving}
            >
              {location ? "Change location" : "Set location"}
            </button>
          </div>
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

      {showPicker && (
        <LocationPicker
          campaignId={campaignId}
          wards={wards}
          initialWardId={location?.wardId}
          initialValue={location}
          onCancel={() => setShowPicker(false)}
          onConfirm={(value) => {
            setLocation(value);
            setShowPicker(false);
          }}
        />
      )}
    </>
  );
}