"use client";

import { useAuth } from "@/providers/auth-provider";
import { apiClient } from "@/lib/api-client";
import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";

type Ward = { id: string; name: string };
type PollingCentre = { id: string; name: string };
type Personnel = {
    id: string;
    fullName: string;
    phone: string | null;
    status: string;
    ward: Ward | null;
};
type Campaign = {
    id: string;
    name: string;
    positionType: string;
    status: string;
    constituencyId: string | null;
    wardId: string | null;
    constituency: { name: string } | null;
    ward: { name: string } | null;
};
type Activity = {
    id: string;
    title: string;
    description: string | null;
    status: string;
    startsAt: string | null;
    endsAt: string | null;
    pollingCentre: (PollingCentre & { ward: { name: string } }) | null;
    assignments: Array<{
        id: string;
        personnel: { id: string; fullName: string; phone: string | null };
    }>;
};

export default function CampaignDetailPage() {
    const { user, isLoading: authLoading } = useAuth();
    const params = useParams();
    const router = useRouter();
    const campaignId = params.id as string;

    const [campaign, setCampaign] = useState<Campaign | null>(null);
    const [tab, setTab] = useState<"personnel" | "activities">("personnel");
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (!user || !campaignId) return;
        let cancelled = false;

        const loadCampaign = async () => {
            try {
                setLoading(true);
                const res = await apiClient(`/campaigns/${campaignId}`);
                if (!res.ok) throw new Error("Unable to load campaign.");
                const data = await res.json();
                if (!cancelled) setCampaign(data);
            } catch (error) {
                console.error("Failed to load campaign", error);
                if (!cancelled) setCampaign(null);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        loadCampaign();
        return () => { cancelled = true; };
    }, [user, campaignId]);

    if (authLoading || loading) {
        return <div style={{ padding: 40, color: "#6b7280", textAlign: "center" }}>Loading campaign...</div>;
    }
    if (!campaign) {
        return <div style={{ padding: 40, color: "#6b7280", textAlign: "center" }}>Campaign not found.</div>;
    }

    return (
        <div className="campaign-detail-page">
            <main className="campaign-detail-container campaign-detail-main">
                {/* HERO HEADER */}
                <section className="campaign-detail-hero">
                    <div className="campaign-detail-hero-copy">
                        <div className="campaign-detail-title-row">
                            <button
                                onClick={() => router.push("/dashboard")}
                                className="campaign-back-icon"
                                title="Back to Campaigns"
                                aria-label="Back to Campaigns"
                            >
                                ←
                            </button>
                            <h1>{campaign.name}</h1>
                            <span className={`campaign-detail-status campaign-detail-status-${campaign.status.toLowerCase()}`}>
                                <span className="status-dot" />
                                {campaign.status.replaceAll("_", " ")}
                            </span>
                        </div>

                        <div className="campaign-detail-meta">
                            <span className="campaign-meta-badge">{campaign.positionType.replaceAll("_", " ")}</span>
                            {campaign.constituency && (
                                <>
                                    <span className="campaign-meta-separator">/</span>
                                    <span>{campaign.constituency.name}</span>
                                </>
                            )}
                            {campaign.ward && (
                                <>
                                    <span className="campaign-meta-separator">/</span>
                                    <span>{campaign.ward.name}</span>
                                </>
                            )}
                        </div>
                    </div>
                </section>

                {/* TABS */}
                <nav className="campaign-detail-tabs" aria-label="Campaign sections">
                    {(["personnel", "activities"] as const).map((t) => (
                        <button
                            key={t}
                            className={`campaign-detail-tab ${tab === t ? "active" : ""}`}
                            onClick={() => setTab(t)}
                        >
                            {t === "personnel" ? "Team & Personnel" : "Activities"}
                        </button>
                    ))}
                </nav>

                {/* CONTENT */}
                {tab === "personnel" ? (
                    <PersonnelTab campaignId={campaignId} campaign={campaign} />
                ) : (
                    <ActivitiesTab campaignId={campaignId} campaign={campaign} />
                )}
            </main>
        </div>
    );
}

// ============================================================
// SHARED HELPER
// ============================================================
function useCampaignWards(campaign: Campaign) {
    const [wards, setWards] = useState<Ward[]>([]);

    useEffect(() => {
        const load = async () => {
            if (campaign.wardId) {
                const res = await apiClient(`/geography/wards/${campaign.wardId}`);
                if (res.ok) setWards([await res.json()]);
                return;
            }
            if (campaign.constituencyId) {
                const res = await apiClient(`/geography/constituencies/${campaign.constituencyId}/wards`);
                if (res.ok) setWards(await res.json());
                return;
            }
            setWards([]);
        };
        load();
    }, [campaign]);

    return wards;
}

// ============================================================
// PERSONNEL TAB
// ============================================================
function PersonnelTab({ campaignId, campaign }: { campaignId: string; campaign: Campaign }) {
    const wards = useCampaignWards(campaign);
    const [personnel, setPersonnel] = useState<Personnel[]>([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [fullName, setFullName] = useState("");
    const [phone, setPhone] = useState("");
    const [wardId, setWardId] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        const load = async () => {
            try {
                const res = await apiClient(`/campaigns/${campaignId}/personnel`);
                if (res.ok) setPersonnel(await res.json());
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [campaignId]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        setSubmitting(true);
        try {
            const payload: any = { fullName: fullName.trim() };
            if (phone.trim()) payload.phone = phone.trim();
            if (wardId) payload.wardId = wardId;

            const res = await apiClient(`/campaigns/${campaignId}/personnel`, {
                method: "POST",
                body: JSON.stringify(payload),
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(Array.isArray(err.message) ? err.message.join(", ") : err.message);
            }
            const created = await res.json();
            setPersonnel([created, ...personnel]);
            setFullName(""); setPhone(""); setWardId(""); setShowForm(false);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Remove this person?")) return;
        const res = await apiClient(`/campaigns/${campaignId}/personnel/${id}`, { method: "DELETE" });
        if (res.ok) setPersonnel(personnel.filter((p) => p.id !== id));
    };

    if (loading) return <div style={{ color: "#6b7280", padding: 24 }}>Loading personnel...</div>;

    return (
        <div>
            <div className="section-header">
                <div>
                    <h2 className="section-title">Personnel</h2>
                    <p className="section-subtitle">{personnel.length} active team member{personnel.length !== 1 ? "s" : ""}</p>
                </div>
                <button
                    onClick={() => { setShowForm(!showForm); setError(""); }}
                    className={`btn ${showForm ? "btn-secondary" : "btn-primary"}`}
                >
                    {showForm ? "Cancel" : "+ Add Personnel"}
                </button>
            </div>

            {showForm && (
                <div className="card form-card">
                    {error && <div className="alert-error">{error}</div>}
                    <form onSubmit={handleSubmit} className="grid-form">
                        <div className="form-field">
                            <label>Full Name</label>
                            <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} required minLength={2} placeholder="e.g. Jane Wanjiku" />
                        </div>
                        <div className="form-field">
                            <label>Phone</label>
                            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+254..." />
                        </div>
                        <div className="form-field">
                            <label>Assigned Ward</label>
                            <select value={wardId} onChange={(e) => setWardId(e.target.value)} disabled={wards.length === 0}>
                                <option value="">Unassigned</option>
                                {wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                            </select>
                        </div>
                        <div className="form-action">
                            <button type="submit" disabled={submitting} className="btn btn-primary">
                                {submitting ? "Adding..." : "Add"}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {personnel.length === 0 ? (
                <div className="empty-state">
                    <p>No personnel yet. Add your first team member above.</p>
                </div>
            ) : (
                <div className="card table-card">
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Name</th>
                                <th>Phone</th>
                                <th>Ward</th>
                                <th>Status</th>
                                <th style={{ textAlign: "right" }}></th>
                            </tr>
                        </thead>
                        <tbody>
                            {personnel.map((p) => (
                                <tr key={p.id}>
                                    <td className="font-medium text-gray-900">{p.fullName}</td>
                                    <td className="text-gray-500">{p.phone || "—"}</td>
                                    <td className="text-gray-500">{p.ward?.name || "Unassigned"}</td>
                                    <td>
                                        <span className="badge badge-green">{p.status}</span>
                                    </td>
                                    <td style={{ textAlign: "right" }}>
                                        <button onClick={() => handleDelete(p.id)} className="btn-text-danger">Remove</button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

// ============================================================
// ACTIVITIES TAB
// ============================================================
function ActivitiesTab({ campaignId, campaign }: { campaignId: string; campaign: Campaign }) {
    const wards = useCampaignWards(campaign);
    const [activities, setActivities] = useState<Activity[]>([]);
    const [personnel, setPersonnel] = useState<Personnel[]>([]);
    const [pollingCentres, setPollingCentres] = useState<PollingCentre[]>([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);

    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [startsAt, setStartsAt] = useState("");
    const [endsAt, setEndsAt] = useState("");
    const [selectedWard, setSelectedWard] = useState(campaign.wardId || "");
    const [pollingCentreId, setPollingCentreId] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    const [assigningTo, setAssigningTo] = useState<string | null>(null);
    const [selectedPersonnel, setSelectedPersonnel] = useState("");
    const [busyAssignment, setBusyAssignment] = useState<string | null>(null);
    const [assignError, setAssignError] = useState("");

    useEffect(() => {
        const load = async () => {
            try {
                const [actRes, persRes] = await Promise.all([
                    apiClient(`/campaigns/${campaignId}/activities`),
                    apiClient(`/campaigns/${campaignId}/personnel`),
                ]);
                if (actRes.ok) setActivities(await actRes.json());
                if (persRes.ok) setPersonnel(await persRes.json());
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [campaignId]);

    useEffect(() => {
        if (!selectedWard) { setPollingCentres([]); return; }
        apiClient(`/geography/wards/${selectedWard}/polling-centres`)
            .then((r) => r.json())
            .then(setPollingCentres);
    }, [selectedWard]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError("");
        if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
            setError("End date must be after start date");
            return;
        }
        setSubmitting(true);
        try {
            const payload: any = { title: title.trim() };
            if (description.trim()) payload.description = description.trim();
            if (pollingCentreId) payload.pollingCentreId = pollingCentreId;
            if (startsAt) payload.startsAt = new Date(startsAt).toISOString();
            if (endsAt) payload.endsAt = new Date(endsAt).toISOString();

            const res = await apiClient(`/campaigns/${campaignId}/activities`, {
                method: "POST",
                body: JSON.stringify(payload),
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(Array.isArray(err.message) ? err.message.join(", ") : err.message);
            }
            const created = await res.json();
            setActivities([created, ...activities]);
            setTitle(""); setDescription(""); setStartsAt(""); setEndsAt("");
            setSelectedWard(campaign.wardId || ""); setPollingCentreId(""); setShowForm(false);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSubmitting(false);
        }
    };

    const updateStatus = async (id: string, status: string) => {
        const res = await apiClient(`/campaigns/${campaignId}/activities/${id}/status`, {
            method: "PATCH",
            body: JSON.stringify({ status }),
        });
        if (res.ok) {
            const updated = await res.json();
            setActivities(activities.map((a) => (a.id === id ? updated : a)));
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm("Delete this activity?")) return;
        const res = await apiClient(`/campaigns/${campaignId}/activities/${id}`, { method: "DELETE" });
        if (res.ok) setActivities(activities.filter((a) => a.id !== id));
    };

    const assignPersonnel = useCallback(async (activityId: string, personnelId: string) => {
        if (!personnelId) return;
        const key = `${activityId}:${personnelId}`;
        if (busyAssignment === key) return;
        setBusyAssignment(key);
        setAssignError("");
        try {
            const res = await apiClient(`/campaigns/${campaignId}/activities/${activityId}/assign/${personnelId}`, {
                method: "POST",
            });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(Array.isArray(err.message) ? err.message.join(", ") : err.message);
            }
            const assignment = await res.json();
            setActivities((prev) => prev.map((a) => a.id === activityId ? { ...a, assignments: [...a.assignments, assignment] } : a));
            setAssigningTo(null); setSelectedPersonnel("");
        } catch (err: any) {
            setAssignError(err.message);
        } finally {
            setBusyAssignment(null);
        }
    }, [campaignId, busyAssignment]);

    const unassignPersonnel = async (activityId: string, personnelId: string) => {
        const key = `${activityId}:${personnelId}`;
        if (busyAssignment === key) return;
        setBusyAssignment(key);
        try {
            const res = await apiClient(`/campaigns/${campaignId}/activities/${activityId}/assign/${personnelId}`, { method: "DELETE" });
            if (res.ok) {
                setActivities((prev) => prev.map((a) => a.id === activityId ? { ...a, assignments: a.assignments.filter((x) => x.personnel.id !== personnelId) } : a));
            }
        } finally {
            setBusyAssignment(null);
        }
    };

    const statusBadge = (s: string) => {
        const styles: Record<string, string> = {
            PLANNED: "badge-gray",
            ACTIVE: "badge-blue",
            COMPLETED: "badge-green",
            CANCELLED: "badge-red",
        };
        return styles[s] || "badge-gray";
    };

    if (loading) return <div style={{ color: "#6b7280", padding: 24 }}>Loading activities...</div>;

    return (
        <div>
            <div className="section-header">
                <div>
                    <h2 className="section-title">Activities</h2>
                    <p className="section-subtitle">{activities.length} planned event{activities.length !== 1 ? "s" : ""}</p>
                </div>
                <button
                    onClick={() => { setShowForm(!showForm); setError(""); }}
                    className={`btn ${showForm ? "btn-secondary" : "btn-primary"}`}
                >
                    {showForm ? "Cancel" : "+ Add Activity"}
                </button>
            </div>

            {showForm && (
                <div className="card form-card">
                    {error && <div className="alert-error">{error}</div>}
                    <form onSubmit={handleSubmit}>
                        <div className="grid-form-2">
                            <div className="form-field">
                                <label>Title</label>
                                <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={2} placeholder="e.g. Community Mobilization" />
                            </div>
                            <div className="form-field">
                                <label>Ward</label>
                                <select value={selectedWard} onChange={(e) => { setSelectedWard(e.target.value); setPollingCentreId(""); }} disabled={wards.length <= 1}>
                                    <option value="">Select Ward...</option>
                                    {wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                                </select>
                            </div>
                        </div>

                        <div className="grid-form-3">
                            <div className="form-field">
                                <label>Polling Centre</label>
                                <select value={pollingCentreId} onChange={(e) => setPollingCentreId(e.target.value)} disabled={!selectedWard}>
                                    <option value="">Unassigned</option>
                                    {pollingCentres.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                                </select>
                            </div>
                            <div className="form-field">
                                <label>Starts At</label>
                                <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
                            </div>
                            <div className="form-field">
                                <label>Ends At</label>
                                <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
                            </div>
                        </div>

                        <div className="form-field" style={{ marginTop: 16 }}>
                            <label>Description (optional)</label>
                            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Add context or objectives..." />
                        </div>

                        <div className="form-action-row">
                            <button type="submit" disabled={submitting} className="btn btn-primary">
                                {submitting ? "Creating..." : "Create Activity"}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {assignError && <div className="alert-error" style={{ marginBottom: 16 }}>{assignError}</div>}

            {activities.length === 0 ? (
                <div className="empty-state">
                    <p>No activities yet. Plan your first field event above.</p>
                </div>
            ) : (
                <div className="activity-list">
                    {activities.map((a) => {
                        const assignedIds = a.assignments.map((x) => x.personnel.id);
                        const availablePersonnel = personnel.filter((p) => !assignedIds.includes(p.id));

                        return (
                            <div key={a.id} className="card activity-card">
                                <div className="activity-header">
                                    <div className="activity-title-group">
                                        <h3>{a.title}</h3>
                                        <span className={`badge ${statusBadge(a.status)}`}>{a.status}</span>
                                    </div>
                                    <button onClick={() => handleDelete(a.id)} className="btn-text-danger" title="Delete activity">Delete</button>
                                </div>

                                {a.description && <p className="activity-desc">{a.description}</p>}

                                <div className="activity-meta">
                                    {a.pollingCentre && (
                                        <div className="meta-item">
                                            <span className="meta-icon">📍</span>
                                            <span>{a.pollingCentre.name} ({a.pollingCentre.ward.name})</span>
                                        </div>
                                    )}
                                    {a.startsAt && (
                                        <div className="meta-item">
                                            <span className="meta-icon">🕒</span>
                                            <span>{new Date(a.startsAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                                        </div>
                                    )}
                                </div>

                                {/* ASSIGNMENTS */}
                                <div className="assignment-panel">
                                    <div className="assignment-header">
                                        <span className="assignment-label">Assigned Personnel ({a.assignments.length})</span>
                                        <div className="assignment-controls">
                                            {assigningTo === a.id ? (
                                                <>
                                                    <select value={selectedPersonnel} onChange={(e) => setSelectedPersonnel(e.target.value)} className="input-compact">
                                                        <option value="">Select...</option>
                                                        {availablePersonnel.map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
                                                    </select>
                                                    <button onClick={() => assignPersonnel(a.id, selectedPersonnel)} disabled={!selectedPersonnel || busyAssignment === `${a.id}:${selectedPersonnel}`} className="btn btn-primary btn-sm">
                                                        {busyAssignment === `${a.id}:${selectedPersonnel}` ? "..." : "Assign"}
                                                    </button>
                                                    <button onClick={() => { setAssigningTo(null); setSelectedPersonnel(""); }} className="btn btn-secondary btn-sm">Cancel</button>
                                                </>
                                            ) : (
                                                <button onClick={() => { setAssigningTo(a.id); setAssignError(""); }} disabled={availablePersonnel.length === 0} className="btn btn-outline btn-sm">
                                                    + Assign
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {a.assignments.length === 0 ? (
                                        <p className="text-muted text-sm" style={{ margin: 0 }}>No one assigned yet.</p>
                                    ) : (
                                        <div className="chip-list">
                                            {a.assignments.map((assignment) => (
                                                <div key={assignment.id} className="chip">
                                                    <span>{assignment.personnel.fullName}</span>
                                                    <button onClick={() => unassignPersonnel(a.id, assignment.personnel.id)} disabled={busyAssignment === `${a.id}:${assignment.personnel.id}`} title="Unassign">×</button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                {/* ACTIONS */}
                                <div className="activity-actions">
                                    {a.status === "PLANNED" && <button onClick={() => updateStatus(a.id, "ACTIVE")} className="btn btn-primary btn-sm">Start</button>}
                                    {a.status === "ACTIVE" && <button onClick={() => updateStatus(a.id, "COMPLETED")} className="btn btn-success btn-sm">Complete</button>}
                                    {(a.status === "PLANNED" || a.status === "ACTIVE") && <button onClick={() => updateStatus(a.id, "CANCELLED")} className="btn btn-danger-ghost btn-sm">Cancel</button>}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
