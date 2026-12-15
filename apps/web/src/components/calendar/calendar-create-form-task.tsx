"use client";

import { useState } from "react";
import { apiClient } from "@/lib/api-client";
import { LocationPicker } from "@/components/field-operations/location-picker";
import type {
  ActivityOption,
  LocationValue,
  PersonnelOption,
  TeamOption,
  WardOption,
} from "./calendar-types";

type Props = {
  campaignId: string;
  cursor: Date;
  wards: WardOption[];
  activities: ActivityOption[];
  personnel: PersonnelOption[];
  teams: TeamOption[];
  onCancel: () => void;
  onCreated: () => void;
};

function defaultDueAt(cursor: Date): string {
  const d = new Date(cursor);
  d.setHours(9, 0, 0, 0);
  // datetime-local format: YYYY-MM-DDTHH:mm
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CalendarCreateFormTask({
  campaignId,
  cursor,
  wards,
  activities,
  onCancel,
  onCreated,
}: Props) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [activityId, setActivityId] = useState("");
  const [dueAt, setDueAt] = useState(defaultDueAt(cursor));
  const [location, setLocation] = useState<LocationValue | null>(null);
  const [showLocationPicker, setShowLocationPicker] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 2) {
      setError("Task title must contain at least 2 characters.");
      return;
    }
    setSaving(true);
    setError("");

    try {
      const payload: Record<string, unknown> = {
        title: title.trim(),
        description: description.trim() || undefined,
        activityId: activityId || undefined,
        dueAt: dueAt ? new Date(dueAt).toISOString() : undefined,
      };

      if (location) {
        const loc: Record<string, unknown> = {};
        if (location.wardId) loc.wardId = location.wardId;
        if (location.point) loc.point = location.point;
        if (location.area) loc.area = location.area;
        payload.location = loc;
      }

      const res = await apiClient(`/campaigns/${campaignId}/tasks`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(
          Array.isArray(body?.message)
            ? body.message.join(", ")
            : body?.message || "Unable to create task.",
        );
      }
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create task.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="cal-create-form">
      {error && (
        <div className="cal-create-error" role="alert">
          {error}
        </div>
      )}

      <div className="cal-create-row">
        <label htmlFor="cal-task-title">Title</label>
        <input
          id="cal-task-title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          minLength={2}
          placeholder="e.g. Ward mobilisation review"
        />
      </div>

      <div className="cal-create-row cal-create-row-split">
        <div>
          <label htmlFor="cal-task-due">Due date</label>
          <input
            id="cal-task-due"
            type="datetime-local"
            value={dueAt}
            onChange={(e) => setDueAt(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="cal-task-activity">Linked activity</label>
          <select
            id="cal-task-activity"
            value={activityId}
            onChange={(e) => setActivityId(e.target.value)}
          >
            <option value="">None</option>
            {activities.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="cal-create-row">
        <label htmlFor="cal-task-description">Description</label>
        <textarea
          id="cal-task-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
          placeholder="Optional"
        />
      </div>

     <div className="cal-create-row">
  <label>Location</label>
  <div className="cal-create-location">
    {location ? (
      <div className="cal-create-location-set">
        {location.wardId && wards.find((w) => w.id === location.wardId) && (
          <span>
            ⌖ {wards.find((w) => w.id === location.wardId)!.name}
          </span>
        )}
        {location.point && (
          <span>
            Pin: {location.point.coordinates[1].toFixed(4)},{" "}
            {location.point.coordinates[0].toFixed(4)}
          </span>
        )}
        {location.area && <span>Custom area</span>}
        <button
          type="button"
          onClick={() => setShowLocationPicker(true)}
          className="cal-create-location-edit"
        >
          Change
        </button>
        <button
          type="button"
          onClick={() => setLocation(null)}
          className="cal-create-location-clear"
        >
          Clear
        </button>
      </div>
    ) : (
      <button
        type="button"
        className="cal-create-location-add"
        onClick={() => setShowLocationPicker(true)}
      >
        + Add location
      </button>
    )}
  </div>
</div>

      <div className="cal-create-actions">
        <button
          type="button"
          className="campaign-secondary-button"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="campaign-primary-button"
          disabled={saving}
        >
          {saving ? "Creating..." : "Create task"}
        </button>
      </div>

      {showLocationPicker && (
        <LocationPicker
          campaignId={campaignId}
          wards={wards}
          initialWardId={location?.wardId}
          initialValue={location}
          onConfirm={(value) => {
            setLocation(value);
            setShowLocationPicker(false);
          }}
          onCancel={() => setShowLocationPicker(false)}
        />
      )}
    </form>
  );
}