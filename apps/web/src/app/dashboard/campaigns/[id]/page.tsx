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

// ============================================================
// MAIN PAGE
// ============================================================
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

                if (!res.ok) {
                    throw new Error("Unable to load this campaign.");
                }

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

        return () => {
            cancelled = true;
        };
    }, [user, campaignId]);

    if (authLoading || loading) {
        return <div style={{ padding: 40, color: "#6b7280" }}>Loading...</div>;
    }
    if (!campaign) {
        return <div style={{ padding: 40, color: "#6b7280" }}>Campaign not found.</div>;
    }

    return (
        // <div style={{ minHeight: "100vh", background: "#f9fafb", fontFamily: "Inter, system-ui, sans-serif" }}>
        <div className="campaign-detail-page">
            <header className="campaign-detail-topbar">
                <div className="campaign-detail-container">
                    <button
                        type="button"
                        className="campaign-back-button"
                        onClick={() => router.push("/dashboard")}
                    >
                        <span aria-hidden="true">←</span>
                        Back to campaigns
                    </button>
                </div>
            </header>

            <main className="campaign-detail-container campaign-detail-main">
                <section className="campaign-detail-hero">
                    <div className="campaign-detail-hero-copy">
                        <span className="campaign-eyebrow">CAMPAIGN WORKSPACE</span>

                        <div className="campaign-detail-title-row">
                            <h1>{campaign.name}</h1>
                            <span className={`campaign-detail-status campaign-detail-status-${campaign.status.toLowerCase()}`}>
                                <span />
                                {campaign.status.replaceAll("_", " ")}
                            </span>
                        </div>

                        <div className="campaign-detail-meta">
                            <span>{campaign.positionType.replaceAll("_", " ")}</span>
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

                    <div className="campaign-detail-hero-mark" aria-hidden="true">
                        C
                    </div>
                </section>

                <nav className="campaign-detail-tabs" aria-label="Campaign sections">
                    {(["personnel", "activities"] as const).map((t) => (
                        <button
                            key={t}
                            type="button"
                            className={`campaign-detail-tab ${tab === t ? "active" : ""}`}
                            onClick={() => setTab(t)}
                        >
                            {t === "personnel" ? "Team & personnel" : "Activities"}
                        </button>
                    ))}
                </nav>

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
// SHARED HELPER: load wards for a campaign
// ============================================================
function useCampaignWards(campaign: Campaign) {
    const [wards, setWards] = useState<Ward[]>([]);

    useEffect(() => {
        const load = async () => {
            // MCA: campaign has a fixed ward
            if (campaign.wardId) {
                const res = await apiClient(`/geography/wards/${campaign.wardId}`);
                if (res.ok) {
                    const ward = await res.json();
                    setWards([ward]);
                }
                return;
            }
            // MP / Woman Rep: fetch all wards in constituency
            if (campaign.constituencyId) {
                const res = await apiClient(`/geography/constituencies/${campaign.constituencyId}/wards`);
                if (res.ok) setWards(await res.json());
                return;
            }
            // Governor / Senator / President: no ward scope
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
                const message = Array.isArray(err.message) ? err.message.join(", ") : err.message;
                throw new Error(message || "Failed to add personnel");
            }
            const created = await res.json();
            setPersonnel([created, ...personnel]);
            setFullName("");
            setPhone("");
            setWardId("");
            setShowForm(false);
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

    if (loading) return <div style={{ color: "#6b7280" }}>Loading personnel...</div>;

    return (
        <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
                <div>
                    <h2 style={{ fontSize: 20, fontWeight: 600, color: "#111827", margin: "0 0 4px 0" }}>Personnel</h2>
                    <p style={{ color: "#6b7280", fontSize: 14, margin: 0 }}>
                        {personnel.length} team member{personnel.length !== 1 ? "s" : ""}
                    </p>
                </div>
                <button
                    onClick={() => { setShowForm(!showForm); setError(""); }}
                    style={{ padding: "10px 20px", background: showForm ? "#f3f4f6" : "#111827", color: showForm ? "#4b5563" : "white", borderRadius: 8, border: "none", cursor: "pointer", fontWeight: 500, fontSize: 14 }}
                >
                    {showForm ? "Cancel" : "+ Add Personnel"}
                </button>
            </div>

            {showForm && (
                <div style={{ background: "white", padding: 32, borderRadius: 16, border: "1px solid #e5e7eb", marginBottom: 32, boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                    {error && (
                        <div style={{ marginBottom: 16, padding: 12, background: "#fef2f2", color: "#dc2626", borderRadius: 8, fontSize: 14 }}>
                            {error}
                        </div>
                    )}
                    <form onSubmit={handleSubmit} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr auto", gap: 16, alignItems: "end" }}>
                        <div>
                            <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#374151", marginBottom: 6 }}>Full Name</label>
                            <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} required minLength={2} style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", boxSizing: "border-box", fontSize: 14 }} />
                        </div>
                        <div>
                            <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#374151", marginBottom: 6 }}>Phone</label>
                            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+254..." style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", boxSizing: "border-box", fontSize: 14 }} />
                        </div>
                        <div>
                            <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#374151", marginBottom: 6 }}>Ward</label>
                            <select
                                value={wardId}
                                onChange={(e) => setWardId(e.target.value)}
                                disabled={wards.length === 0}
                                style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", boxSizing: "border-box", fontSize: 14, background: wards.length === 0 ? "#f3f4f6" : "white" }}
                            >
                                <option value="">Unassigned</option>
                                {wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                            </select>
                        </div>
                        <button type="submit" disabled={submitting} style={{ padding: "10px 20px", background: "#111827", color: "white", borderRadius: 8, border: "none", cursor: submitting ? "not-allowed" : "pointer", fontWeight: 500, fontSize: 14, height: 42, opacity: submitting ? 0.7 : 1 }}>
                            {submitting ? "Adding..." : "Add"}
                        </button>
                    </form>
                </div>
            )}

            {personnel.length === 0 ? (
                <div style={{ textAlign: "center", padding: 64, background: "white", borderRadius: 16, border: "1px dashed #d1d5db" }}>
                    <p style={{ color: "#6b7280", margin: 0 }}>No personnel yet. Add your first team member above.</p>
                </div>
            ) : (
                <div style={{ background: "white", borderRadius: 16, border: "1px solid #e5e7eb", overflow: "hidden" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                        <thead>
                            <tr style={{ background: "#f9fafb", borderBottom: "1px solid #e5e7eb" }}>
                                <th style={{ textAlign: "left", padding: "16px 24px", fontWeight: 500, color: "#6b7280", fontSize: 13 }}>Name</th>
                                <th style={{ textAlign: "left", padding: "16px 24px", fontWeight: 500, color: "#6b7280", fontSize: 13 }}>Phone</th>
                                <th style={{ textAlign: "left", padding: "16px 24px", fontWeight: 500, color: "#6b7280", fontSize: 13 }}>Ward</th>
                                <th style={{ textAlign: "left", padding: "16px 24px", fontWeight: 500, color: "#6b7280", fontSize: 13 }}>Status</th>
                                <th style={{ textAlign: "right", padding: "16px 24px" }}></th>
                            </tr>
                        </thead>
                        <tbody>
                            {personnel.map((p) => (
                                <tr key={p.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                                    <td style={{ padding: "16px 24px", fontWeight: 500, color: "#111827" }}>{p.fullName}</td>
                                    <td style={{ padding: "16px 24px", color: "#6b7280" }}>{p.phone || "—"}</td>
                                    <td style={{ padding: "16px 24px", color: "#6b7280" }}>{p.ward?.name || "Unassigned"}</td>
                                    <td style={{ padding: "16px 24px" }}>
                                        <span style={{ fontSize: 12, background: "#dcfce7", color: "#15803d", padding: "4px 10px", borderRadius: 20, fontWeight: 500 }}>{p.status}</span>
                                    </td>
                                    <td style={{ padding: "16px 24px", textAlign: "right" }}>
                                        <button onClick={() => handleDelete(p.id)} style={{ background: "transparent", border: "none", color: "#ef4444", cursor: "pointer", fontSize: 13, fontWeight: 500 }}>Remove</button>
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

    // Auto-load polling centres for MCA campaigns (where ward is fixed)
    useEffect(() => {
        if (!selectedWard) {
            setPollingCentres([]);
            return;
        }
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
                const message = Array.isArray(err.message) ? err.message.join(", ") : err.message;
                throw new Error(message || "Failed to create activity");
            }

            const created = await res.json();
            setActivities([created, ...activities]);
            setTitle("");
            setDescription("");
            setStartsAt("");
            setEndsAt("");
            setSelectedWard(campaign.wardId || "");
            setPollingCentreId("");
            setShowForm(false);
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

    const assignPersonnel = useCallback(
        async (activityId: string, personnelId: string) => {
            if (!personnelId) return;

            // Guard: prevent double-submission from rapid clicks
            const assignmentKey = `${activityId}:${personnelId}`;
            if (busyAssignment === assignmentKey) return;
            setBusyAssignment(assignmentKey);
            setAssignError("");

            try {
                const res = await apiClient(`/campaigns/${campaignId}/activities/${activityId}/assign/${personnelId}`, {
                    method: "POST",
                });
                if (!res.ok) {
                    const err = await res.json();
                    const message = Array.isArray(err.message) ? err.message.join(", ") : err.message;
                    throw new Error(message || "Failed to assign personnel");
                }
                const assignment = await res.json();
                setActivities((prev) =>
                    prev.map((a) =>
                        a.id === activityId
                            ? { ...a, assignments: [...a.assignments, assignment] }
                            : a
                    )
                );
                setAssigningTo(null);
                setSelectedPersonnel("");
            } catch (err: any) {
                setAssignError(err.message);
            } finally {
                setBusyAssignment(null);
            }
        },
        [campaignId, busyAssignment]
    );

    const unassignPersonnel = async (activityId: string, personnelId: string) => {
        const assignmentKey = `${activityId}:${personnelId}`;
        if (busyAssignment === assignmentKey) return;
        setBusyAssignment(assignmentKey);
        try {
            const res = await apiClient(`/campaigns/${campaignId}/activities/${activityId}/assign/${personnelId}`, {
                method: "DELETE",
            });
            if (res.ok) {
                setActivities((prev) =>
                    prev.map((a) =>
                        a.id === activityId
                            ? { ...a, assignments: a.assignments.filter((x) => x.personnel.id !== personnelId) }
                            : a
                    )
                );
            }
        } finally {
            setBusyAssignment(null);
        }
    };

    const statusColor = (s: string) => {
        if (s === "PLANNED") return { bg: "#f3f4f6", color: "#4b5563" };
        if (s === "ACTIVE") return { bg: "#dbeafe", color: "#1d4ed8" };
        if (s === "COMPLETED") return { bg: "#dcfce7", color: "#15803d" };
        if (s === "CANCELLED") return { bg: "#fee2e2", color: "#b91c1c" };
        return { bg: "#f3f4f6", color: "#4b5563" };
    };

    if (loading) return <div style={{ color: "#6b7280" }}>Loading activities...</div>;

    return (
        <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
                <div>
                    <h2 style={{ fontSize: 20, fontWeight: 600, color: "#111827", margin: "0 0 4px 0" }}>Activities</h2>
                    <p style={{ color: "#6b7280", fontSize: 14, margin: 0 }}>
                        {activities.length} activit{activities.length === 1 ? "y" : "ies"}
                    </p>
                </div>
                <button
                    onClick={() => { setShowForm(!showForm); setError(""); }}
                    style={{ padding: "10px 20px", background: showForm ? "#f3f4f6" : "#111827", color: showForm ? "#4b5563" : "white", borderRadius: 8, border: "none", cursor: "pointer", fontWeight: 500, fontSize: 14 }}
                >
                    {showForm ? "Cancel" : "+ Add Activity"}
                </button>
            </div>

            {showForm && (
                <div style={{ background: "white", padding: 32, borderRadius: 16, border: "1px solid #e5e7eb", marginBottom: 32, boxShadow: "0 1px 3px rgba(0,0,0,0.05)" }}>
                    {error && (
                        <div style={{ marginBottom: 16, padding: 12, background: "#fef2f2", color: "#dc2626", borderRadius: 8, fontSize: 14 }}>
                            {error}
                        </div>
                    )}
                    <form onSubmit={handleSubmit}>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 16 }}>
                            <div>
                                <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#374151", marginBottom: 6 }}>Title</label>
                                <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={2} style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", boxSizing: "border-box", fontSize: 14 }} />
                            </div>
                            <div>
                                <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#374151", marginBottom: 6 }}>Ward</label>
                                <select
                                    value={selectedWard}
                                    onChange={(e) => { setSelectedWard(e.target.value); setPollingCentreId(""); }}
                                    disabled={wards.length <= 1}
                                    style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", boxSizing: "border-box", fontSize: 14, background: wards.length <= 1 ? "#f3f4f6" : "white" }}
                                >
                                    <option value="">Select Ward...</option>
                                    {wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                                </select>
                            </div>
                        </div>

                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 16 }}>
                            <div>
                                <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#374151", marginBottom: 6 }}>Polling Centre</label>
                                <select value={pollingCentreId} onChange={(e) => setPollingCentreId(e.target.value)} disabled={!selectedWard} style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", boxSizing: "border-box", fontSize: 14, background: !selectedWard ? "#f3f4f6" : "white" }}>
                                    <option value="">Unassigned</option>
                                    {pollingCentres.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#374151", marginBottom: 6 }}>Starts At</label>
                                <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", boxSizing: "border-box", fontSize: 14 }} />
                            </div>
                            <div>
                                <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#374151", marginBottom: 6 }}>Ends At</label>
                                <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", boxSizing: "border-box", fontSize: 14 }} />
                            </div>
                        </div>

                        <div style={{ marginBottom: 16 }}>
                            <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: "#374151", marginBottom: 6 }}>Description (optional)</label>
                            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: "1px solid #d1d5db", boxSizing: "border-box", fontSize: 14, resize: "vertical", fontFamily: "inherit" }} />
                        </div>

                        <button type="submit" disabled={submitting} style={{ padding: "10px 20px", background: "#111827", color: "white", borderRadius: 8, border: "none", cursor: submitting ? "not-allowed" : "pointer", fontWeight: 500, fontSize: 14, opacity: submitting ? 0.7 : 1 }}>
                            {submitting ? "Creating..." : "Create Activity"}
                        </button>
                    </form>
                </div>
            )}

            {assignError && (
                <div style={{ marginBottom: 16, padding: 12, background: "#fef2f2", color: "#dc2626", borderRadius: 8, fontSize: 14 }}>
                    {assignError}
                </div>
            )}

            {activities.length === 0 ? (
                <div style={{ textAlign: "center", padding: 64, background: "white", borderRadius: 16, border: "1px dashed #d1d5db" }}>
                    <p style={{ color: "#6b7280", margin: 0 }}>No activities yet. Plan your first field event above.</p>
                </div>
            ) : (
                <div style={{ display: "grid", gap: 12 }}>
                    {activities.map((a) => {
                        const sc = statusColor(a.status);
                        const assignedIds = a.assignments.map((x) => x.personnel.id);
                        const availablePersonnel = personnel.filter((p) => !assignedIds.includes(p.id));

                        return (
                            <div key={a.id} style={{ background: "white", borderRadius: 16, border: "1px solid #e5e7eb", padding: 24 }}>
                                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12, gap: 16 }}>
                                    <div style={{ minWidth: 0 }}>
                                        <h3 style={{ fontSize: 16, fontWeight: 600, color: "#111827", margin: "0 0 6px 0" }}>{a.title}</h3>
                                        {a.description && <p style={{ color: "#6b7280", fontSize: 14, margin: "0 0 8px 0" }}>{a.description}</p>}
                                        <div style={{ display: "flex", gap: 12, fontSize: 13, color: "#6b7280", flexWrap: "wrap" }}>
                                            {a.pollingCentre && <span>📍 {a.pollingCentre.name} ({a.pollingCentre.ward.name})</span>}
                                            {a.startsAt && <span>🕒 {new Date(a.startsAt).toLocaleString()}</span>}
                                        </div>
                                    </div>
                                    <span style={{ fontSize: 12, background: sc.bg, color: sc.color, padding: "4px 10px", borderRadius: 20, fontWeight: 600, whiteSpace: "nowrap" }}>{a.status}</span>
                                </div>

                                <div style={{ marginTop: 16, padding: 16, background: "#f9fafb", borderRadius: 12 }}>
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
                                        <span style={{ fontSize: 13, fontWeight: 600, color: "#374151" }}>Assigned Personnel ({a.assignments.length})</span>
                                        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                                            {assigningTo === a.id ? (
                                                <>
                                                    <select
                                                        value={selectedPersonnel}
                                                        onChange={(e) => setSelectedPersonnel(e.target.value)}
                                                        style={{ padding: "6px 10px", borderRadius: 6, border: "1px solid #d1d5db", fontSize: 13 }}
                                                    >
                                                        <option value="">Select...</option>
                                                        {availablePersonnel.map((p) => (
                                                            <option key={p.id} value={p.id}>{p.fullName}</option>
                                                        ))}
                                                    </select>
                                                    <button
                                                        onClick={() => assignPersonnel(a.id, selectedPersonnel)}
                                                        disabled={!selectedPersonnel || busyAssignment === `${a.id}:${selectedPersonnel}`}
                                                        style={{ padding: "6px 12px", background: "#111827", color: "white", border: "none", borderRadius: 6, cursor: selectedPersonnel ? "pointer" : "not-allowed", fontSize: 12, fontWeight: 500, opacity: selectedPersonnel ? 1 : 0.5 }}
                                                    >
                                                        {busyAssignment === `${a.id}:${selectedPersonnel}` ? "..." : "Assign"}
                                                    </button>
                                                    <button
                                                        onClick={() => { setAssigningTo(null); setSelectedPersonnel(""); }}
                                                        style={{ padding: "6px 12px", background: "transparent", border: "1px solid #d1d5db", borderRadius: 6, cursor: "pointer", fontSize: 12, fontWeight: 500 }}
                                                    >
                                                        Cancel
                                                    </button>
                                                </>
                                            ) : (
                                                <button
                                                    onClick={() => { setAssigningTo(a.id); setAssignError(""); }}
                                                    disabled={availablePersonnel.length === 0}
                                                    style={{ padding: "6px 12px", background: "white", border: "1px solid #d1d5db", borderRadius: 6, cursor: availablePersonnel.length === 0 ? "not-allowed" : "pointer", fontSize: 12, fontWeight: 500, opacity: availablePersonnel.length === 0 ? 0.5 : 1 }}
                                                >
                                                    + Assign Personnel
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {a.assignments.length === 0 ? (
                                        <p style={{ color: "#9ca3af", fontSize: 13, margin: 0 }}>No one assigned yet.</p>
                                    ) : (
                                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                                            {a.assignments.map((assignment) => (
                                                <div
                                                    key={assignment.id}
                                                    style={{ display: "flex", alignItems: "center", gap: 6, background: "white", border: "1px solid #e5e7eb", borderRadius: 20, padding: "4px 6px 4px 12px" }}
                                                >
                                                    <span style={{ fontSize: 13, fontWeight: 500, color: "#111827" }}>{assignment.personnel.fullName}</span>
                                                    <button
                                                        onClick={() => unassignPersonnel(a.id, assignment.personnel.id)}
                                                        disabled={busyAssignment === `${a.id}:${assignment.personnel.id}`}
                                                        style={{ width: 20, height: 20, borderRadius: "50%", background: "#f3f4f6", border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "#6b7280", fontSize: 12, lineHeight: 1, padding: 0, opacity: busyAssignment === `${a.id}:${assignment.personnel.id}` ? 0.5 : 1 }}
                                                        title="Unassign"
                                                    >
                                                        ×
                                                    </button>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>

                                <div style={{ display: "flex", gap: 8, marginTop: 16, paddingTop: 16, borderTop: "1px solid #f3f4f6", flexWrap: "wrap" }}>
                                    {a.status === "PLANNED" && (
                                        <button onClick={() => updateStatus(a.id, "ACTIVE")} style={{ padding: "6px 12px", background: "#dbeafe", color: "#1d4ed8", border: "none", borderRadius: 6, cursor: "pointer", fontSize: 13, fontWeight: 500 }}>Start</button>
                                    )}
                                    {a.status === "ACTIVE" && (
                                        <button onClick={() => updateStatus(a.id, "COMPLETED")} style={{ padding: "6px 12px", background: "#dcfce7", color: "#15803d", border: "none", borderRadius: 6, cursor: "pointer", fontSize: 13, fontWeight: 500 }}>Complete</button>
                                    )}
                                    {(a.status === "PLANNED" || a.status === "ACTIVE") && (
                                        <button onClick={() => updateStatus(a.id, "CANCELLED")} style={{ padding: "6px 12px", background: "#fee2e2", color: "#b91c1c", border: "none", borderRadius: 6, cursor: "pointer", fontSize: 13, fontWeight: 500 }}>Cancel</button>
                                    )}
                                    <button onClick={() => handleDelete(a.id)} style={{ marginLeft: "auto", background: "transparent", border: "none", color: "#ef4444", cursor: "pointer", fontSize: 13, fontWeight: 500 }}>Delete</button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
