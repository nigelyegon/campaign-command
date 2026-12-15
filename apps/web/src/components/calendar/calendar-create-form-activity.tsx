"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { LocationPicker } from "@/components/field-operations/location-picker";
import type {
    LocationValue,
    WardOption,
    PollingCentreOption,
} from "./calendar-types";

type Props = {
    campaignId: string;
    cursor: Date;
    wards: WardOption[];
    personnel: unknown[];
    onCancel: () => void;
    onCreated: () => void;
};

function toLocalInput(d: Date): string {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function CalendarCreateFormActivity({
    campaignId,
    cursor,
    wards,
    onCancel,
    onCreated,
}: Props) {
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [wardId, setWardId] = useState(wards[0]?.id ?? "");
    const [pollingCentreId, setPollingCentreId] = useState("");
    const [pollingCentres, setPollingCentres] = useState<PollingCentreOption[]>([]);
    const [startsAt, setStartsAt] = useState(toLocalInput(cursor));
    const [endsAt, setEndsAt] = useState("");
    const [location, setLocation] = useState<LocationValue | null>(null);
    const [showLocationPicker, setShowLocationPicker] = useState(false);

    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!wardId) {
            setPollingCentres([]);
            return;
        }
        let cancelled = false;
        async function load() {
            try {
                const res = await apiClient(
                    `/geography/wards/${wardId}/polling-centres`,
                );
                if (!res.ok) return;
                const data = await res.json();
                if (!cancelled) setPollingCentres(data ?? []);
            } catch {
                // silent
            }
        }
        void load();
        return () => {
            cancelled = true;
        };
    }, [wardId]);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        if (title.trim().length < 2) {
            setError("Activity title must contain at least 2 characters.");
            return;
        }
        if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
            setError("End date must be after start date.");
            return;
        }

        setSaving(true);
        setError("");

        try {
            const payload: Record<string, unknown> = {
                title: title.trim(),
                description: description.trim() || undefined,
                pollingCentreId: pollingCentreId || undefined,
                startsAt: startsAt ? new Date(startsAt).toISOString() : undefined,
                endsAt: endsAt ? new Date(endsAt).toISOString() : undefined,
            };

            if (location) {
                const loc: Record<string, unknown> = {};
                if (location.wardId) loc.wardId = location.wardId;
                if (location.point) loc.point = location.point;
                if (location.area) loc.area = location.area;
                payload.location = loc;
            }

            const res = await apiClient(`/campaigns/${campaignId}/activities`, {
                method: "POST",
                body: JSON.stringify(payload),
            });
            if (!res.ok) {
                const body = await res.json().catch(() => ({}));
                throw new Error(
                    Array.isArray(body?.message)
                        ? body.message.join(", ")
                        : body?.message || "Unable to create activity.",
                );
            }
            onCreated();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to create activity.",
            );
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
                <label htmlFor="cal-act-title">Title</label>
                <input
                    id="cal-act-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    minLength={2}
                    placeholder="e.g. Community mobilisation"
                />
            </div>

            <div className="cal-create-row cal-create-row-split">
                <div>
                    <label htmlFor="cal-act-starts">Starts at</label>
                    <input
                        id="cal-act-starts"
                        type="datetime-local"
                        value={startsAt}
                        onChange={(e) => setStartsAt(e.target.value)}
                    />
                </div>
                <div>
                    <label htmlFor="cal-act-ends">Ends at</label>
                    <input
                        id="cal-act-ends"
                        type="datetime-local"
                        value={endsAt}
                        onChange={(e) => setEndsAt(e.target.value)}
                    />
                </div>
            </div>

            <div className="cal-create-row cal-create-row-split">
                <div>
                    <label htmlFor="cal-act-ward">Ward</label>
                    <select
                        id="cal-act-ward"
                        value={wardId}
                        onChange={(e) => {
                            setWardId(e.target.value);
                            setPollingCentreId("");
                        }}
                        disabled={wards.length === 0}
                    >
                        <option value="">Select a ward</option>
                        {wards.map((w) => (
                            <option key={w.id} value={w.id}>
                                {w.name}
                            </option>
                        ))}
                    </select>
                </div>
                <div>
                    <label htmlFor="cal-act-centre">Polling centre</label>
                    <select
                        id="cal-act-centre"
                        value={pollingCentreId}
                        onChange={(e) => setPollingCentreId(e.target.value)}
                        disabled={!wardId}
                    >
                        <option value="">Unassigned</option>
                        {pollingCentres.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            <div className="cal-create-row">
                <label htmlFor="cal-act-description">Description</label>
                <textarea
                    id="cal-act-description"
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
                            {location.wardId && (
                                <span>
                                    ⌖ {wards.find((w) => w.id === location.wardId)?.name ?? "Ward"}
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
                                className="cal-create-location-add"
                                onClick={() => setShowLocationPicker(true)}
                            >
                                + Add location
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
                            disabled={wards.length === 0}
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
                    {saving ? "Creating..." : "Create activity"}
                </button>
            </div>

            {showLocationPicker && (
                <LocationPicker
                    campaignId={campaignId}
                    wards={wards}
                    initialWardId={location?.wardId ?? wardId}
                    initialValue={location}
                    onConfirm={(value) => {
                        setLocation(value);
                        if (value?.wardId) setWardId(value.wardId);
                        setShowLocationPicker(false);
                    }}
                    onCancel={() => setShowLocationPicker(false)}
                />
            )}
        </form>
    );
}