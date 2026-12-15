"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";

type CampaignPermissionsResponse = {
  campaignId: string;
  permissions: string[];
};

type Activity = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  startsAt: string | null;
  endsAt: string | null;
  pollingCentreId: string | null;
  pollingCentre?: { id: string; name: string } | null;
  deletedAt: string | null;
  createdAt: string;
};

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

function formatDate(value: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

type Props = {
  campaignId: string;
};

export function CampaignActivitiesPage({ campaignId }: Props) {
  const { user, isLoading: authLoading } = useAuth();

  const [activities, setActivities] = useState<Activity[]>([]);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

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

  const loadActivities = useCallback(async () => {
    if (!campaignId) return;
    setLoading(true);
    setError("");

    try {
      const res = await apiClient(`/campaigns/${campaignId}/activities`);
      if (!res.ok) {
        throw new Error(await parseError(res, "Unable to load activities."));
      }
      const body = await res.json();
      const list = Array.isArray(body) ? body : body.data ?? [];
      setActivities(list.filter((a: Activity) => !a.deletedAt));
    } catch (err) {
      setActivities([]);
      setError(getMessage(err, "Unable to load activities."));
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    if (authLoading || !user) return;
    void loadActivities();
  }, [authLoading, user, loadActivities]);

  const stats = useMemo(() => {
    const counts = { PLANNED: 0, ACTIVE: 0, COMPLETED: 0, CANCELLED: 0 };
    for (const a of activities) {
      if (a.status in counts) counts[a.status as keyof typeof counts]++;
    }
    return counts;
  }, [activities]);

  const handleCreate = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      setSaving(true);
      setFormError("");
      setNotice("");

      try {
        const res = await apiClient(`/campaigns/${campaignId}/activities`, {
          method: "POST",
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim() || undefined,
            startsAt: startsAt || undefined,
            endsAt: endsAt || undefined,
          }),
        });
        if (!res.ok) {
          throw new Error(await parseError(res, "Unable to create activity."));
        }
        setTitle("");
        setDescription("");
        setStartsAt("");
        setEndsAt("");
        setShowForm(false);
        setNotice("Activity created.");
        await loadActivities();
      } catch (err) {
        setFormError(getMessage(err, "Unable to create activity."));
      } finally {
        setSaving(false);
      }
    },
    [campaignId, title, description, startsAt, endsAt, loadActivities],
  );

  if (authLoading || loading) {
    return (
      <main className="cmp-page">
        <div className="cmp-loading-panel">
          <span className="cmp-loading-indicator" />
          <p>Loading activities...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="cmp-page">
        <div className="cmp-empty-state">
          <div className="cmp-empty-icon" aria-hidden="true">◎</div>
          <h3>Sign in required</h3>
          <p>Please sign in to view activities.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="cmp-page">
      <header className="cmp-page-header">
        <div>
          <div className="cmp-breadcrumb">
            <span>CAMPAIGN</span>
            <span className="cmp-breadcrumb-sep">/</span>
            <span>ACTIVITIES</span>
          </div>
          <h1>Activities</h1>
          <p>Plan and coordinate campaign events, outreach and operations.</p>
        </div>
        {can("activities.create") && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setShowForm((v) => !v)}
          >
            <span aria-hidden="true">{showForm ? "×" : "+"}</span>
            {showForm ? "Close form" : "New activity"}
          </button>
        )}
      </header>

      {error && (
        <div className="cmp-feedback cmp-feedback-error" role="alert">
          <span aria-hidden="true">!</span>
          <p>{error}</p>
          <button type="button" className="cmp-feedback-dismiss" onClick={() => setError("")}>×</button>
        </div>
      )}

      {notice && (
        <div className="cmp-feedback cmp-feedback-success" role="status">
          <span aria-hidden="true">✓</span>
          <p>{notice}</p>
          <button type="button" className="cmp-feedback-dismiss" onClick={() => setNotice("")}>×</button>
        </div>
      )}

      <section className="cmp-stats">
        <div className="cmp-stat-card"><span className="cmp-stat-label">Planned</span><strong className="cmp-stat-value">{stats.PLANNED}</strong></div>
        <div className="cmp-stat-card cmp-stat-card--info"><span className="cmp-stat-label">Active</span><strong className="cmp-stat-value">{stats.ACTIVE}</strong></div>
        <div className="cmp-stat-card cmp-stat-card--success"><span className="cmp-stat-label">Completed</span><strong className="cmp-stat-value">{stats.COMPLETED}</strong></div>
        <div className="cmp-stat-card"><span className="cmp-stat-label">Cancelled</span><strong className="cmp-stat-value">{stats.CANCELLED}</strong></div>
      </section>

      {showForm && (
        <section className="cmp-form-section">
          <div className="cmp-section-heading">
            <span className="cmp-section-kicker">ACTIVITY DETAILS</span>
            <h2>Create activity</h2>
          </div>
          <form className="cmp-form" onSubmit={handleCreate}>
            {formError && <div className="cmp-form-error">{formError}</div>}
            <div className="cmp-form-row">
              <label htmlFor="act-title">Title</label>
              <input id="act-title" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={2} disabled={saving} />
            </div>
            <div className="cmp-form-row">
              <label htmlFor="act-desc">Description</label>
              <textarea id="act-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} disabled={saving} />
            </div>
            <div className="cmp-form-row cmp-form-row--split">
              <div>
                <label htmlFor="act-start">Starts at</label>
                <input id="act-start" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} disabled={saving} />
              </div>
              <div>
                <label htmlFor="act-end">Ends at</label>
                <input id="act-end" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} disabled={saving} />
              </div>
            </div>
            <div className="cmp-form-actions">
              <button type="button" className="btn btn-outline" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={saving || title.trim().length < 2}>
                {saving ? "Creating..." : "Create activity"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="cmp-register">
        <div className="cmp-register-heading">
          <div>
            <span className="cmp-section-kicker">TIMELINE</span>
            <h2>Campaign activities</h2>
          </div>
          <span className="cmp-total-indicator">{activities.length} {activities.length === 1 ? "activity" : "activities"}</span>
        </div>

        {activities.length === 0 ? (
          <div className="cmp-empty-state">
            <div className="cmp-empty-icon" aria-hidden="true">◷</div>
            <h3>No activities yet</h3>
            <p>Create the first activity to plan campaign work.</p>
          </div>
        ) : (
          <div className="cmp-table-wrapper">
            <table className="cmp-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Status</th>
                  <th>Starts</th>
                  <th>Ends</th>
                </tr>
              </thead>
              <tbody>
                {activities.map((a) => (
                  <tr key={a.id}>
                    <td><strong>{a.title}</strong></td>
                    <td>
                      <span className={`cmp-status-chip cmp-status-chip--${a.status.toLowerCase()}`}>
                        {a.status.charAt(0) + a.status.slice(1).toLowerCase()}
                      </span>
                    </td>
                    <td>{formatDate(a.startsAt)}</td>
                    <td>{formatDate(a.endsAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}