"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";

type Pref = {
  inAppEnabled: boolean;
  emailEnabled: boolean;
  mutedTypes: string[];
};

const ALL_TYPES = [
  "TASK_ASSIGNED",
  "TASK_DUE_SOON",
  "ACTIVITY_ASSIGNED",
  "ACTIVITY_STATUS_CHANGED",
  "FIELD_REPORT_SUBMITTED",
  "FIELD_REPORT_VERIFIED",
  "ROLE_ASSIGNED",
  "MENTION",
  "SYSTEM",
] as const;

const TYPE_LABELS: Record<string, string> = {
  TASK_ASSIGNED: "Task assigned",
  TASK_DUE_SOON: "Task due soon",
  ACTIVITY_ASSIGNED: "Activity assigned",
  ACTIVITY_STATUS_CHANGED: "Activity status changed",
  FIELD_REPORT_SUBMITTED: "Field report submitted",
  FIELD_REPORT_VERIFIED: "Field report verified",
  ROLE_ASSIGNED: "Role assigned",
  MENTION: "Mention",
  SYSTEM: "System",
};

export function NotificationPreferences() {
  const [pref, setPref] = useState<Pref | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await apiClient("/notifications/preferences");
        if (!res.ok) throw new Error("Unable to load preferences");
        const data = await res.json();
        setPref({
          inAppEnabled: data.inAppEnabled ?? true,
          emailEnabled: data.emailEnabled ?? false,
          mutedTypes: data.mutedTypes ?? [],
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Unable to load preferences");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const flash = (kind: "ok" | "err", text: string) => {
    setBanner({ kind, text });
    setTimeout(() => setBanner(null), 3000);
  };

  const toggleMute = (type: string) => {
    if (!pref) return;
    const next = pref.mutedTypes.includes(type)
      ? pref.mutedTypes.filter((t) => t !== type)
      : [...pref.mutedTypes, type];
    setPref({ ...pref, mutedTypes: next });
  };

  const save = async () => {
    if (!pref) return;
    try {
      const res = await apiClient("/notifications/preferences", {
        method: "PUT",
        body: JSON.stringify(pref),
      });
      if (!res.ok) throw new Error("Could not save preferences");
      flash("ok", "Preferences saved");
    } catch (e) {
      flash("err", e instanceof Error ? e.message : "Could not save preferences");
    }
  };

  if (loading) return <p className="page-hint">Loading preferences…</p>;
  if (error) return <div className="form-banner form-banner-err">{error}</div>;
  if (!pref) return null;

  return (
    <section className="preferences-panel">
      <h3>Notification preferences</h3>

      {banner && (
        <div
          className={`form-banner ${banner.kind === "ok" ? "form-banner-ok" : "form-banner-err"}`}
          role="status"
        >
          {banner.text}
        </div>
      )}

      <div className="form-row">
        <label className="form-check">
          <input
            type="checkbox"
            checked={pref.inAppEnabled}
            onChange={(e) =>
              setPref({ ...pref, inAppEnabled: e.target.checked })
            }
          />
          <span>
            <strong>In-app notifications</strong>
            <small>Show notifications in the bell and list.</small>
          </span>
        </label>
      </div>

      <div className="form-row">
        <label className="form-check form-check-disabled" title="Email delivery is not enabled yet">
          <input type="checkbox" checked={pref.emailEnabled} disabled />
          <span>
            <strong>Email notifications</strong>
            <small>Coming soon — email delivery isn&apos;t wired up yet.</small>
          </span>
        </label>
      </div>

      <div className="form-row">
        <label>Mute these types</label>
        <div className="mute-grid">
          {ALL_TYPES.map((t) => {
            const muted = pref.mutedTypes.includes(t);
            return (
              <button
                key={t}
                type="button"
                className={`mute-chip ${muted ? "muted" : ""}`}
                onClick={() => toggleMute(t)}
                aria-pressed={muted}
              >
                {TYPE_LABELS[t] ?? t}
              </button>
            );
          })}
        </div>
      </div>

      <div className="form-actions">
        <button type="button" className="btn btn-primary" onClick={save}>
          Save preferences
        </button>
      </div>
    </section>
  );
}