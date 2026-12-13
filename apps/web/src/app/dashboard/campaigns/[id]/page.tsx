"use client";

import { useAuth } from "@/providers/auth-provider";
import { apiClient } from "@/lib/api-client";
import { useEffect, useState, useCallback, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";

// ============================================================
// TYPES
// ============================================================

type Ward = {
    id: string;
    name: string;
};

type PollingCentre = {
    id: string;
    name: string;
};

type Personnel = {
    id: string;
    fullName: string;
    phone: string | null;
    status: "ACTIVE" | "INACTIVE" | string;
    ward: Ward | null;
    wardId?: string | null;
    deletedAt?: string | null;
    deletionReason?: string | null;
};

type PersonnelPagination = {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
};

type PersonnelListResponse = {
    data: Personnel[];
    pagination: PersonnelPagination;
};

type TeamMember = {
    id: string;
    personnelId: string;
    joinedAt: string;
    personnel: {
        id: string;
        fullName: string;
        phone: string | null;
        status: string;
    };
};

type Team = {
    id: string;
    name: string;
    description: string | null;
    status: "ACTIVE" | "INACTIVE" | string;
    memberships: TeamMember[];
    _count?: {
        memberships: number;
    };
    createdAt: string;
    updatedAt: string;
};

type TeamPagination = {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
};

type TeamListResponse = {
    data: Team[];
    pagination: TeamPagination;
};

type Campaign = {
    id: string;
    name: string;
    positionType: string;
    status: string;
    constituencyId: string | null;
    wardId: string | null;
    countyId?: string | null;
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
        personnel: {
            id: string;
            fullName: string;
            phone: string | null;
        };
    }>;
};

type County = { id: string; name: string; code?: string };
type Constituency = { id: string; name: string; code?: string };

// ============================================================
// SHARED HELPERS
// ============================================================

async function getApiError(
    response: Response,
    fallback: string,
): Promise<string> {
    try {
        const body = await response.json();

        if (Array.isArray(body.message)) {
            return body.message.join(", ");
        }

        return body.message || fallback;
    } catch {
        return fallback;
    }
}

const POSITION_OPTIONS = [
    { value: "MCA", label: "Member of County Assembly (MCA)" },
    { value: "MP", label: "Member of Parliament (MP)" },
    { value: "WOMAN_REPRESENTATIVE", label: "Woman Representative" },
    { value: "SENATOR", label: "Senator" },
    { value: "GOVERNOR", label: "Governor" },
    { value: "PRESIDENT", label: "President" },
];

function useCampaignWards(campaign: Campaign) {
    const [wards, setWards] = useState<Ward[]>([]);

    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            try {
                if (campaign.wardId) {
                    const response = await apiClient(
                        `/geography/wards/${campaign.wardId}`,
                    );

                    if (response.ok) {
                        const ward = await response.json();
                        if (!cancelled) setWards([ward]);
                    }

                    return;
                }

                if (campaign.constituencyId) {
                    const response = await apiClient(
                        `/geography/constituencies/${campaign.constituencyId}/wards`,
                    );

                    if (response.ok) {
                        const result = await response.json();
                        if (!cancelled) setWards(result);
                    }

                    return;
                }

                if (!cancelled) setWards([]);
            } catch (error) {
                console.error("Unable to load campaign wards:", error);
                if (!cancelled) setWards([]);
            }
        };

        void load();

        return () => {
            cancelled = true;
        };
    }, [campaign.wardId, campaign.constituencyId]);

    return wards;
}

// ============================================================
// EDIT CAMPAIGN MODAL
// ============================================================

function EditCampaignModal({
    campaign,
    onClose,
    onSaved,
}: {
    campaign: Campaign;
    onClose: () => void;
    onSaved: (updated: Campaign) => void;
}) {
    const [name, setName] = useState(campaign.name);
    const [positionType, setPositionType] = useState(campaign.positionType);
    const [selectedCounty, setSelectedCounty] = useState(
        campaign.countyId ?? "",
    );
    const [selectedConstituency, setSelectedConstituency] = useState(
        campaign.constituencyId ?? "",
    );
    const [selectedWard, setSelectedWard] = useState(campaign.wardId ?? "");

    const [counties, setCounties] = useState<County[]>([]);
    const [constituencies, setConstituencies] = useState<Constituency[]>([]);
    const [wards, setWards] = useState<Ward[]>([]);

    const [loadingCounties, setLoadingCounties] = useState(false);
    const [loadingConstituencies, setLoadingConstituencies] = useState(false);
    const [loadingWards, setLoadingWards] = useState(false);

    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    // Load counties once
    useEffect(() => {
        let cancelled = false;

        const load = async () => {
            setLoadingCounties(true);
            try {
                const res = await apiClient("/geography/counties");
                if (!res.ok) throw new Error("Unable to load counties.");
                const data: County[] = await res.json();
                if (!cancelled) setCounties(data);
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Unable to load counties.",
                    );
                }
            } finally {
                if (!cancelled) setLoadingCounties(false);
            }
        };

        void load();

        return () => {
            cancelled = true;
        };
    }, []);

    // Load constituencies when county changes
    useEffect(() => {
        if (!selectedCounty) {
            setConstituencies([]);
            return;
        }

        let cancelled = false;

        const load = async () => {
            setLoadingConstituencies(true);
            try {
                const res = await apiClient(
                    `/geography/counties/${selectedCounty}/constituencies`,
                );
                if (!res.ok) throw new Error("Unable to load constituencies.");
                const data: Constituency[] = await res.json();
                if (!cancelled) setConstituencies(data);
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Unable to load constituencies.",
                    );
                }
            } finally {
                if (!cancelled) setLoadingConstituencies(false);
            }
        };

        void load();

        return () => {
            cancelled = true;
        };
    }, [selectedCounty]);

    // Load wards when constituency changes
    useEffect(() => {
        if (!selectedConstituency) {
            setWards([]);
            return;
        }

        let cancelled = false;

        const load = async () => {
            setLoadingWards(true);
            try {
                const res = await apiClient(
                    `/geography/constituencies/${selectedConstituency}/wards`,
                );
                if (!res.ok) throw new Error("Unable to load wards.");
                const data: Ward[] = await res.json();
                if (!cancelled) setWards(data);
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Unable to load wards.",
                    );
                }
            } finally {
                if (!cancelled) setLoadingWards(false);
            }
        };

        void load();

        return () => {
            cancelled = true;
        };
    }, [selectedConstituency]);

    const handleCountyChange = (countyId: string) => {
        setSelectedCounty(countyId);
        setSelectedConstituency("");
        setSelectedWard("");
        setConstituencies([]);
        setWards([]);
    };

    const handleConstituencyChange = (constituencyId: string) => {
        setSelectedConstituency(constituencyId);
        setSelectedWard("");
        setWards([]);
    };

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError("");

        const trimmedName = name.trim();

        if (trimmedName.length < 2) {
            setError("Campaign name must contain at least 2 characters.");
            return;
        }

        if (trimmedName.length > 100) {
            setError("Campaign name cannot exceed 100 characters.");
            return;
        }

        setSubmitting(true);

        try {
            const payload: Record<string, unknown> = {
                name: trimmedName,
                positionType,
                constituencyId: selectedConstituency || null,
                wardId: selectedWard || null,
            };

            const res = await apiClient(`/campaigns/${campaign.id}`, {
                method: "PATCH",
                body: JSON.stringify(payload),
            });

            if (!res.ok) {
                throw new Error(
                    await getApiError(res, "Unable to update campaign."),
                );
            }

            const updated: Campaign = await res.json();
            onSaved(updated);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to update campaign.",
            );
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div
            className="campaign-modal-overlay"
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-campaign-title"
            onClick={onClose}
        >
            <div
                className="campaign-modal"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="campaign-modal-header">
                    <div>
                        <span className="campaign-modal-kicker">
                            EDIT CAMPAIGN
                        </span>
                        <h2 id="edit-campaign-title">{campaign.name}</h2>
                        <p>Update the campaign identity and coverage.</p>
                    </div>

                    <button
                        type="button"
                        className="campaign-modal-close"
                        onClick={onClose}
                        aria-label="Close"
                    >
                        ×
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="campaign-modal-form">
                    {error && (
                        <div className="alert-error" role="alert">
                            {error}
                        </div>
                    )}

                    <div className="campaign-modal-grid">
                        <div className="form-field">
                            <label htmlFor="edit-campaign-name">
                                Campaign name
                            </label>
                            <input
                                id="edit-campaign-name"
                                type="text"
                                value={name}
                                onChange={(event) =>
                                    setName(event.target.value)
                                }
                                required
                                minLength={2}
                                maxLength={100}
                                autoComplete="off"
                            />
                        </div>

                        <div className="form-field">
                            <label htmlFor="edit-campaign-position">
                                Elective position
                            </label>
                            <select
                                id="edit-campaign-position"
                                value={positionType}
                                onChange={(event) =>
                                    setPositionType(event.target.value)
                                }
                            >
                                {POSITION_OPTIONS.map((option) => (
                                    <option
                                        key={option.value}
                                        value={option.value}
                                    >
                                        {option.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="campaign-modal-section-title">
                        <span>Geographic coverage</span>
                        <p>
                            Leave constituency and ward blank to keep this
                            campaign at the organisation level.
                        </p>
                    </div>

                    <div className="campaign-modal-grid campaign-modal-grid-three">
                        <div className="form-field">
                            <label htmlFor="edit-campaign-county">
                                County
                            </label>
                            <select
                                id="edit-campaign-county"
                                value={selectedCounty}
                                onChange={(event) =>
                                    handleCountyChange(event.target.value)
                                }
                                disabled={loadingCounties}
                            >
                                <option value="">
                                    {loadingCounties
                                        ? "Loading counties..."
                                        : "— Select county —"}
                                </option>
                                {counties.map((county) => (
                                    <option
                                        key={county.id}
                                        value={county.id}
                                    >
                                        {county.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="form-field">
                            <label htmlFor="edit-campaign-constituency">
                                Constituency
                            </label>
                            <select
                                id="edit-campaign-constituency"
                                value={selectedConstituency}
                                onChange={(event) =>
                                    handleConstituencyChange(
                                        event.target.value,
                                    )
                                }
                                disabled={
                                    !selectedCounty || loadingConstituencies
                                }
                            >
                                <option value="">
                                    {loadingConstituencies
                                        ? "Loading..."
                                        : "— Select constituency —"}
                                </option>
                                {constituencies.map((constituency) => (
                                    <option
                                        key={constituency.id}
                                        value={constituency.id}
                                    >
                                        {constituency.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="form-field">
                            <label htmlFor="edit-campaign-ward">Ward</label>
                            <select
                                id="edit-campaign-ward"
                                value={selectedWard}
                                onChange={(event) =>
                                    setSelectedWard(event.target.value)
                                }
                                disabled={
                                    !selectedConstituency || loadingWards
                                }
                            >
                                <option value="">
                                    {loadingWards
                                        ? "Loading..."
                                        : "— All wards —"}
                                </option>
                                {wards.map((ward) => (
                                    <option key={ward.id} value={ward.id}>
                                        {ward.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="campaign-modal-actions">
                        <button
                            type="button"
                            className="btn btn-outline"
                            onClick={onClose}
                            disabled={submitting}
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={submitting}
                        >
                            {submitting ? "Saving..." : "Save changes"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

// ============================================================
// CAMPAIGN DETAIL PAGE
// ============================================================

export default function CampaignDetailPage() {
    const { user, isLoading: authLoading } = useAuth();
    const params = useParams();
    const router = useRouter();

    const campaignId = params.id as string;

    const [campaign, setCampaign] = useState<Campaign | null>(null);
    const [tab, setTab] = useState<"personnel" | "activities">("personnel");
    const [loading, setLoading] = useState(true);
    const [editing, setEditing] = useState(false);
    const [notice, setNotice] = useState("");
    const [loadError, setLoadError] = useState("");

    useEffect(() => {
        if (!user || !campaignId) return;

        let cancelled = false;

        const loadCampaign = async () => {
            try {
                setLoading(true);
                setLoadError("");

                const response = await apiClient(`/campaigns/${campaignId}`);

                if (!response.ok) {
                    throw new Error(
                        await getApiError(
                            response,
                            "Unable to load campaign.",
                        ),
                    );
                }

                const data = await response.json();

                if (!cancelled) {
                    setCampaign(data);
                }
            } catch (error) {
                console.error("Failed to load campaign:", error);
                if (!cancelled) {
                    setCampaign(null);
                    setLoadError(
                        error instanceof Error
                            ? error.message
                            : "Unable to load campaign.",
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        void loadCampaign();

        return () => {
            cancelled = true;
        };
    }, [user, campaignId]);

    if (authLoading || loading) {
        return (
            <div
                style={{
                    padding: 40,
                    color: "#6b7280",
                    textAlign: "center",
                }}
            >
                Loading campaign...
            </div>
        );
    }

    if (!campaign) {
        return (
            <div
                style={{
                    padding: 40,
                    color: "#6b7280",
                    textAlign: "center",
                }}
            >
                {loadError || "Campaign not found."}
            </div>
        );
    }

    return (
        <div className="campaign-detail-page">
            <main className="campaign-detail-container campaign-detail-main">
                <section className="campaign-detail-hero">
                    <div className="campaign-detail-hero-copy">
                        <div className="campaign-detail-title-row">
                            <button
                                onClick={() =>
                                    router.push("/dashboard/campaigns")
                                }
                                className="campaign-back-icon"
                                title="Back to Campaigns"
                                aria-label="Back to Campaigns"
                            >
                                ←
                            </button>

                            <h1>{campaign.name}</h1>

                            <span
                                className={`campaign-detail-status campaign-detail-status-${campaign.status.toLowerCase()}`}
                            >
                                <span className="status-dot" />
                                {campaign.status.replaceAll("_", " ")}
                            </span>

                            <button
                                type="button"
                                className="btn btn-outline campaign-detail-edit-btn"
                                onClick={() => setEditing(true)}
                                aria-label="Edit campaign"
                            >
                                ✎ Edit
                            </button>
                        </div>

                        <div className="campaign-detail-meta">
                            <span className="campaign-meta-badge">
                                {campaign.positionType.replaceAll("_", " ")}
                            </span>

                            {campaign.constituency && (
                                <>
                                    <span className="campaign-meta-separator">
                                        /
                                    </span>
                                    <span>{campaign.constituency.name}</span>
                                </>
                            )}

                            {campaign.ward && (
                                <>
                                    <span className="campaign-meta-separator">
                                        /
                                    </span>
                                    <span>{campaign.ward.name}</span>
                                </>
                            )}
                        </div>
                    </div>
                </section>

                {notice && (
                    <div
                        className="alert-success"
                        role="status"
                        style={{ marginBottom: 16 }}
                    >
                        <span>{notice}</span>
                        <button
                            type="button"
                            onClick={() => setNotice("")}
                            style={{
                                marginLeft: 12,
                                background: "transparent",
                                border: 0,
                                cursor: "pointer",
                                fontWeight: 600,
                                color: "#1d4b37",
                            }}
                        >
                            Dismiss
                        </button>
                    </div>
                )}

                <nav
                    className="campaign-detail-tabs"
                    aria-label="Campaign sections"
                >
                    {(["personnel", "activities"] as const).map((item) => (
                        <button
                            key={item}
                            className={`campaign-detail-tab ${
                                tab === item ? "active" : ""
                            }`}
                            onClick={() => setTab(item)}
                        >
                            {item === "personnel"
                                ? "Team & Personnel"
                                : "Activities"}
                        </button>
                    ))}
                </nav>

                {tab === "personnel" ? (
                    <PersonnelTab
                        campaignId={campaignId}
                        campaign={campaign}
                    />
                ) : (
                    <ActivitiesTab
                        campaignId={campaignId}
                        campaign={campaign}
                    />
                )}
            </main>

            {editing && (
                <EditCampaignModal
                    campaign={campaign}
                    onClose={() => setEditing(false)}
                    onSaved={(updated) => {
                        setCampaign((current) =>
                            current ? { ...current, ...updated } : updated,
                        );
                        setEditing(false);
                        setNotice("Campaign updated successfully.");
                    }}
                />
            )}
        </div>
    );
}

// ============================================================
// PERSONNEL & TEAMS WORKSPACE
// ============================================================

function PersonnelTab({
    campaignId,
    campaign,
}: {
    campaignId: string;
    campaign: Campaign;
}) {
    const [view, setView] = useState<"personnel" | "teams">("personnel");

    return (
        <div className="campaign-people-workspace">
            <div
                className="campaign-people-switch"
                role="tablist"
                aria-label="Personnel and teams"
            >
                <button
                    type="button"
                    role="tab"
                    aria-selected={view === "personnel"}
                    className={
                        view === "personnel"
                            ? "campaign-people-switch-button active"
                            : "campaign-people-switch-button"
                    }
                    onClick={() => setView("personnel")}
                >
                    Personnel
                </button>

                <button
                    type="button"
                    role="tab"
                    aria-selected={view === "teams"}
                    className={
                        view === "teams"
                            ? "campaign-people-switch-button active"
                            : "campaign-people-switch-button"
                    }
                    onClick={() => setView("teams")}
                >
                    Teams
                </button>
            </div>

            {view === "personnel" ? (
                <PersonnelRegister
                    campaignId={campaignId}
                    campaign={campaign}
                />
            ) : (
                <TeamsWorkspace campaignId={campaignId} />
            )}
        </div>
    );
}

// ============================================================
// PERSONNEL REGISTER
// ============================================================

function PersonnelRegister({
    campaignId,
    campaign,
}: {
    campaignId: string;
    campaign: Campaign;
}) {
    const wards = useCampaignWards(campaign);

    const [personnel, setPersonnel] = useState<Personnel[]>([]);

    const [pagination, setPagination] = useState<PersonnelPagination>({
        page: 1,
        limit: 25,
        total: 0,
        totalPages: 0,
    });

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [formError, setFormError] = useState("");

    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);

    const [fullName, setFullName] = useState("");
    const [phone, setPhone] = useState("");
    const [wardId, setWardId] = useState("");

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<
        "ALL" | "ACTIVE" | "INACTIVE"
    >("ALL");
    const [wardFilter, setWardFilter] = useState("");
    const [page, setPage] = useState(1);
    const [showDeleted, setShowDeleted] = useState(false);

    const loadPersonnel = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const query = new URLSearchParams({
                page: String(page),
                limit: "25",
            });

            if (search.trim()) {
                query.set("search", search.trim());
            }

            if (wardFilter) {
                query.set("wardId", wardFilter);
            }

            if (!showDeleted && statusFilter !== "ALL") {
                query.set("status", statusFilter);
            }

            const endpoint = showDeleted
                ? `/campaigns/${campaignId}/personnel/deleted?${query.toString()}`
                : `/campaigns/${campaignId}/personnel?${query.toString()}`;

            const response = await apiClient(endpoint);

            if (!response.ok) {
                throw new Error(
                    await getApiError(response, "Unable to load personnel."),
                );
            }

            const result: PersonnelListResponse = await response.json();

            setPersonnel(result.data ?? []);

            setPagination(
                result.pagination ?? {
                    page,
                    limit: 25,
                    total: result.data?.length ?? 0,
                    totalPages: 1,
                },
            );
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load personnel.",
            );
            setPersonnel([]);
        } finally {
            setLoading(false);
        }
    }, [campaignId, page, search, statusFilter, wardFilter, showDeleted]);

    useEffect(() => {
        void loadPersonnel();
    }, [loadPersonnel]);

    const resetForm = () => {
        setFullName("");
        setPhone("");
        setWardId("");
        setEditingId(null);
        setShowForm(false);
        setFormError("");
    };

    const startCreate = () => {
        resetForm();
        setShowForm(true);
    };

    const startEdit = (person: Personnel) => {
        setEditingId(person.id);
        setFullName(person.fullName);
        setPhone(person.phone ?? "");
        setWardId(person.wardId ?? person.ward?.id ?? "");
        setFormError("");
        setShowForm(true);
    };

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setFormError("");
        setSubmitting(true);

        try {
            const payload: {
                fullName: string;
                phone?: string;
                wardId?: string | null;
            } = {
                fullName: fullName.trim(),
                wardId: wardId || null,
            };

            if (phone.trim()) {
                payload.phone = phone.trim();
            }

            const endpoint = editingId
                ? `/campaigns/${campaignId}/personnel/${editingId}`
                : `/campaigns/${campaignId}/personnel`;

            const response = await apiClient(endpoint, {
                method: editingId ? "PATCH" : "POST",
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                throw new Error(
                    await getApiError(response, "Unable to save personnel."),
                );
            }

            resetForm();
            await loadPersonnel();
        } catch (err) {
            setFormError(
                err instanceof Error
                    ? err.message
                    : "Unable to save personnel.",
            );
        } finally {
            setSubmitting(false);
        }
    };

    const updateStatus = async (
        person: Personnel,
        action: "activate" | "deactivate",
    ) => {
        const message =
            action === "deactivate"
                ? `Deactivate ${person.fullName}? They will remain in the personnel register but won't be available for new operational assignments.`
                : `Reactivate ${person.fullName}?`;

        if (!window.confirm(message)) return;

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/personnel/${person.id}/${action}`,
                { method: "PATCH" },
            );

            if (!response.ok) {
                throw new Error(
                    await getApiError(
                        response,
                        `Unable to ${action} personnel.`,
                    ),
                );
            }

            await loadPersonnel();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : `Unable to ${action} personnel.`,
            );
        }
    };

    const deletePersonnel = async (person: Personnel) => {
        const reason = window.prompt(
            `Why are you removing ${person.fullName}? You may leave this blank.`,
        );

        if (reason === null) return;

        if (
            !window.confirm(
                `Move ${person.fullName} to the recycle bin? Their historical records will be retained.`,
            )
        ) {
            return;
        }

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/personnel/${person.id}`,
                {
                    method: "DELETE",
                    body: JSON.stringify({
                        reason: reason.trim() || undefined,
                    }),
                },
            );

            if (!response.ok) {
                throw new Error(
                    await getApiError(
                        response,
                        "Unable to remove personnel.",
                    ),
                );
            }

            await loadPersonnel();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to remove personnel.",
            );
        }
    };

    const restorePersonnel = async (person: Personnel) => {
        if (
            !window.confirm(
                `Restore ${person.fullName} to the personnel register?`,
            )
        ) {
            return;
        }

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/personnel/${person.id}/restore`,
                { method: "PATCH" },
            );

            if (!response.ok) {
                throw new Error(
                    await getApiError(
                        response,
                        "Unable to restore personnel.",
                    ),
                );
            }

            await loadPersonnel();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to restore personnel.",
            );
        }
    };

    const changePage = (nextPage: number) => {
        setPage(
            Math.max(1, Math.min(nextPage, pagination.totalPages || 1)),
        );
    };

    const toggleRecycleBin = () => {
        setShowDeleted((current) => !current);
        setPage(1);
        setStatusFilter("ALL");
        resetForm();
        setError("");
    };

    return (
        <div>
            <div className="section-header">
                <div>
                    <h2 className="section-title">
                        {showDeleted
                            ? "Personnel Recycle Bin"
                            : "Personnel"}
                    </h2>

                    <p className="section-subtitle">
                        {pagination.total}{" "}
                        {showDeleted ? "deleted record" : "personnel record"}
                        {pagination.total !== 1 ? "s" : ""}
                    </p>
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button
                        type="button"
                        onClick={toggleRecycleBin}
                        className="btn btn-outline"
                    >
                        {showDeleted ? "← Personnel Register" : "Recycle Bin"}
                    </button>

                    {!showDeleted && (
                        <button
                            type="button"
                            onClick={showForm ? resetForm : startCreate}
                            className={`btn ${
                                showForm ? "btn-secondary" : "btn-primary"
                            }`}
                        >
                            {showForm ? "Cancel" : "+ Add Personnel"}
                        </button>
                    )}
                </div>
            </div>

            {error && (
                <div className="alert-error" style={{ marginBottom: 16 }}>
                    {error}
                </div>
            )}

            {showForm && !showDeleted && (
                <div className="card form-card">
                    <h3 style={{ marginTop: 0 }}>
                        {editingId ? "Edit Personnel" : "Add Personnel"}
                    </h3>

                    {formError && (
                        <div
                            className="alert-error"
                            style={{ marginBottom: 16 }}
                        >
                            {formError}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="grid-form">
                        <div className="form-field">
                            <label htmlFor="personnel-full-name">
                                Full Name
                            </label>
                            <input
                                id="personnel-full-name"
                                type="text"
                                value={fullName}
                                onChange={(event) =>
                                    setFullName(event.target.value)
                                }
                                required
                                minLength={2}
                                placeholder="e.g. Jane Wanjiku"
                            />
                        </div>

                        <div className="form-field">
                            <label htmlFor="personnel-phone">Phone</label>
                            <input
                                id="personnel-phone"
                                type="tel"
                                value={phone}
                                onChange={(event) =>
                                    setPhone(event.target.value)
                                }
                                placeholder="+254..."
                            />
                        </div>

                        <div className="form-field">
                            <label htmlFor="personnel-ward">
                                Assigned Ward
                            </label>
                            <select
                                id="personnel-ward"
                                value={wardId}
                                onChange={(event) =>
                                    setWardId(event.target.value)
                                }
                            >
                                <option value="">Unassigned</option>
                                {wards.map((ward) => (
                                    <option key={ward.id} value={ward.id}>
                                        {ward.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="form-action">
                            <button
                                type="submit"
                                disabled={submitting}
                                className="btn btn-primary"
                            >
                                {submitting
                                    ? "Saving..."
                                    : editingId
                                      ? "Save Changes"
                                      : "Add Personnel"}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <div
                className="card"
                style={{
                    padding: 16,
                    marginBottom: 16,
                    display: "flex",
                    gap: 12,
                    flexWrap: "wrap",
                    alignItems: "end",
                }}
            >
                <div className="form-field" style={{ flex: "2 1 220px" }}>
                    <label htmlFor="personnel-search">
                        Search personnel
                    </label>
                    <input
                        id="personnel-search"
                        type="search"
                        value={search}
                        onChange={(event) => {
                            setSearch(event.target.value);
                            setPage(1);
                        }}
                        placeholder="Search by name or phone..."
                    />
                </div>

                <div className="form-field" style={{ flex: "1 1 160px" }}>
                    <label htmlFor="personnel-ward-filter">Ward</label>
                    <select
                        id="personnel-ward-filter"
                        value={wardFilter}
                        onChange={(event) => {
                            setWardFilter(event.target.value);
                            setPage(1);
                        }}
                    >
                        <option value="">All wards</option>
                        {wards.map((ward) => (
                            <option key={ward.id} value={ward.id}>
                                {ward.name}
                            </option>
                        ))}
                    </select>
                </div>

                {!showDeleted && (
                    <div className="form-field" style={{ flex: "1 1 150px" }}>
                        <label htmlFor="personnel-status-filter">
                            Status
                        </label>
                        <select
                            id="personnel-status-filter"
                            value={statusFilter}
                            onChange={(event) => {
                                setStatusFilter(
                                    event.target.value as typeof statusFilter,
                                );
                                setPage(1);
                            }}
                        >
                            <option value="ALL">All statuses</option>
                            <option value="ACTIVE">Active</option>
                            <option value="INACTIVE">Inactive</option>
                        </select>
                    </div>
                )}
            </div>

            {loading ? (
                <div style={{ color: "#6b7280", padding: 24 }}>
                    Loading personnel...
                </div>
            ) : personnel.length === 0 ? (
                <div className="empty-state">
                    <p>
                        {showDeleted
                            ? "The recycle bin is empty."
                            : "No personnel match your filters."}
                    </p>

                    {!showDeleted && (
                        <button
                            type="button"
                            onClick={startCreate}
                            className="btn btn-primary"
                        >
                            + Add Personnel
                        </button>
                    )}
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
                                {showDeleted && <th>Deleted</th>}
                                <th style={{ textAlign: "right" }}>Actions</th>
                            </tr>
                        </thead>

                        <tbody>
                            {personnel.map((person) => (
                                <tr key={person.id}>
                                    <td className="font-medium text-gray-900">
                                        {person.fullName}

                                        {showDeleted &&
                                            person.deletionReason && (
                                                <div className="text-muted text-sm">
                                                    Reason:{" "}
                                                    {person.deletionReason}
                                                </div>
                                            )}
                                    </td>

                                    <td className="text-gray-500">
                                        {person.phone || "—"}
                                    </td>

                                    <td className="text-gray-500">
                                        {person.ward?.name || "Unassigned"}
                                    </td>

                                    <td>
                                        <span
                                            className={`badge ${
                                                person.status === "ACTIVE"
                                                    ? "badge-green"
                                                    : "badge-gray"
                                            }`}
                                        >
                                            {person.status}
                                        </span>
                                    </td>

                                    {showDeleted && (
                                        <td className="text-gray-500">
                                            {person.deletedAt
                                                ? new Date(
                                                      person.deletedAt,
                                                  ).toLocaleDateString()
                                                : "—"}
                                        </td>
                                    )}

                                    <td style={{ textAlign: "right" }}>
                                        {showDeleted ? (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    restorePersonnel(person)
                                                }
                                                className="btn btn-outline btn-sm"
                                            >
                                                Restore
                                            </button>
                                        ) : (
                                            <div
                                                style={{
                                                    display: "flex",
                                                    justifyContent: "flex-end",
                                                    gap: 10,
                                                    flexWrap: "wrap",
                                                }}
                                            >
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        startEdit(person)
                                                    }
                                                    className="btn-text"
                                                >
                                                    Edit
                                                </button>

                                                {person.status === "ACTIVE" ? (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            updateStatus(
                                                                person,
                                                                "deactivate",
                                                            )
                                                        }
                                                        className="btn-text"
                                                    >
                                                        Deactivate
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            updateStatus(
                                                                person,
                                                                "activate",
                                                            )
                                                        }
                                                        className="btn-text"
                                                    >
                                                        Activate
                                                    </button>
                                                )}

                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        deletePersonnel(person)
                                                    }
                                                    className="btn-text-danger"
                                                >
                                                    Remove
                                                </button>
                                            </div>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {!loading && pagination.totalPages > 1 && (
                <div
                    style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                        marginTop: 16,
                        flexWrap: "wrap",
                    }}
                >
                    <span className="text-muted text-sm">
                        Page {pagination.page} of {pagination.totalPages}
                    </span>

                    <div style={{ display: "flex", gap: 8 }}>
                        <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={page <= 1}
                            onClick={() => changePage(page - 1)}
                        >
                            Previous
                        </button>

                        <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            disabled={page >= pagination.totalPages}
                            onClick={() => changePage(page + 1)}
                        >
                            Next
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

// ============================================================
// TEAMS WORKSPACE
// ============================================================

function TeamsWorkspace({ campaignId }: { campaignId: string }) {
    const [teams, setTeams] = useState<Team[]>([]);
    const [pagination, setPagination] = useState<TeamPagination>({
        page: 1,
        limit: 25,
        total: 0,
        totalPages: 0,
    });

    const [personnel, setPersonnel] = useState<Personnel[]>([]);
    const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);

    const [loading, setLoading] = useState(true);
    const [detailLoading, setDetailLoading] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const [error, setError] = useState("");
    const [formError, setFormError] = useState("");

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState<
        "ALL" | "ACTIVE" | "INACTIVE"
    >("ALL");
    const [page, setPage] = useState(1);

    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);

    const [teamName, setTeamName] = useState("");
    const [description, setDescription] = useState("");

    const [selectedPersonnel, setSelectedPersonnel] = useState("");
    const [memberError, setMemberError] = useState("");
    const [memberSubmitting, setMemberSubmitting] = useState(false);

    const [busyMemberId, setBusyMemberId] = useState<string | null>(null);

    const loadTeams = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const query = new URLSearchParams({
                page: String(page),
                limit: "25",
            });

            if (search.trim()) {
                query.set("search", search.trim());
            }

            if (statusFilter !== "ALL") {
                query.set("status", statusFilter);
            }

            const response = await apiClient(
                `/campaigns/${campaignId}/teams?${query.toString()}`,
            );

            if (!response.ok) {
                throw new Error(
                    await getApiError(response, "Unable to load teams."),
                );
            }

            const result: TeamListResponse = await response.json();

            setTeams(result.data ?? []);

            setPagination(
                result.pagination ?? {
                    page,
                    limit: 25,
                    total: result.data?.length ?? 0,
                    totalPages: 1,
                },
            );
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to load teams.",
            );
            setTeams([]);
        } finally {
            setLoading(false);
        }
    }, [campaignId, page, search, statusFilter]);

    const loadPersonnel = useCallback(async () => {
        try {
            const query = new URLSearchParams({
                page: "1",
                limit: "100",
                status: "ACTIVE",
            });

            const response = await apiClient(
                `/campaigns/${campaignId}/personnel?${query.toString()}`,
            );

            if (!response.ok) {
                throw new Error(
                    await getApiError(
                        response,
                        "Unable to load available personnel.",
                    ),
                );
            }

            const result: PersonnelListResponse = await response.json();

            setPersonnel(result.data ?? []);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load available personnel.",
            );
        }
    }, [campaignId]);

    useEffect(() => {
        void loadTeams();
    }, [loadTeams]);

    useEffect(() => {
        void loadPersonnel();
    }, [loadPersonnel]);

    const loadTeamDetail = async (teamId: string) => {
        setDetailLoading(true);
        setError("");

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/teams/${teamId}`,
            );

            if (!response.ok) {
                throw new Error(
                    await getApiError(
                        response,
                        "Unable to load team details.",
                    ),
                );
            }

            const team: Team = await response.json();
            setSelectedTeam(team);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load team details.",
            );
        } finally {
            setDetailLoading(false);
        }
    };

    const resetForm = () => {
        setTeamName("");
        setDescription("");
        setEditingId(null);
        setShowForm(false);
        setFormError("");
    };

    const startCreate = () => {
        resetForm();
        setShowForm(true);
    };

    const startEdit = (team: Team) => {
        setEditingId(team.id);
        setTeamName(team.name);
        setDescription(team.description ?? "");
        setFormError("");
        setShowForm(true);
    };

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setFormError("");

        if (teamName.trim().length < 2) {
            setFormError("Team name must contain at least two characters.");
            return;
        }

        setSubmitting(true);

        try {
            const payload = {
                name: teamName.trim(),
                description: description.trim() || undefined,
            };

            const endpoint = editingId
                ? `/campaigns/${campaignId}/teams/${editingId}`
                : `/campaigns/${campaignId}/teams`;

            const response = await apiClient(endpoint, {
                method: editingId ? "PATCH" : "POST",
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                throw new Error(
                    await getApiError(response, "Unable to save team."),
                );
            }

            const savedTeam: Team = await response.json();

            resetForm();
            await loadTeams();

            if (editingId) {
                await loadTeamDetail(savedTeam.id);
            } else {
                setSelectedTeam(savedTeam);
            }
        } catch (err) {
            setFormError(
                err instanceof Error ? err.message : "Unable to save team.",
            );
        } finally {
            setSubmitting(false);
        }
    };

    const updateTeamStatus = async (
        team: Team,
        status: "ACTIVE" | "INACTIVE",
    ) => {
        const action = status === "ACTIVE" ? "activate" : "deactivate";

        if (
            !window.confirm(
                `${status === "ACTIVE" ? "Reactivate" : "Deactivate"} ${team.name}?`,
            )
        ) {
            return;
        }

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/teams/${team.id}`,
                {
                    method: "PATCH",
                    body: JSON.stringify({ status }),
                },
            );

            if (!response.ok) {
                throw new Error(
                    await getApiError(response, `Unable to ${action} team.`),
                );
            }

            await loadTeams();

            if (selectedTeam?.id === team.id) {
                await loadTeamDetail(team.id);
            }
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : `Unable to ${action} team.`,
            );
        }
    };

    const deleteTeam = async (team: Team) => {
        const reason = window.prompt(
            `Why are you removing ${team.name}? You may leave this blank.`,
        );

        if (reason === null) return;

        if (
            !window.confirm(
                `Move ${team.name} out of the active teams register? Its membership history will be retained.`,
            )
        ) {
            return;
        }

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/teams/${team.id}`,
                {
                    method: "DELETE",
                    body: JSON.stringify({
                        reason: reason.trim() || undefined,
                    }),
                },
            );

            if (!response.ok) {
                throw new Error(
                    await getApiError(response, "Unable to remove team."),
                );
            }

            if (selectedTeam?.id === team.id) {
                setSelectedTeam(null);
            }

            await loadTeams();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to remove team.",
            );
        }
    };

    const addMember = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!selectedTeam || !selectedPersonnel) {
            return;
        }

        setMemberError("");
        setMemberSubmitting(true);

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/teams/${selectedTeam.id}/members`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        personnelId: selectedPersonnel,
                    }),
                },
            );

            if (!response.ok) {
                throw new Error(
                    await getApiError(
                        response,
                        "Unable to add team member.",
                    ),
                );
            }

            setSelectedPersonnel("");
            await loadTeamDetail(selectedTeam.id);
            await loadTeams();
        } catch (err) {
            setMemberError(
                err instanceof Error
                    ? err.message
                    : "Unable to add team member.",
            );
        } finally {
            setMemberSubmitting(false);
        }
    };

    const removeMember = async (member: TeamMember) => {
        if (!selectedTeam) return;

        if (
            !window.confirm(
                `Remove ${member.personnel.fullName} from ${selectedTeam.name}?`,
            )
        ) {
            return;
        }

        setBusyMemberId(member.personnelId);
        setMemberError("");

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/teams/${selectedTeam.id}/members/${member.personnelId}`,
                { method: "DELETE" },
            );

            if (!response.ok) {
                throw new Error(
                    await getApiError(
                        response,
                        "Unable to remove team member.",
                    ),
                );
            }

            await loadTeamDetail(selectedTeam.id);
            await loadTeams();
        } catch (err) {
            setMemberError(
                err instanceof Error
                    ? err.message
                    : "Unable to remove team member.",
            );
        } finally {
            setBusyMemberId(null);
        }
    };

    const changePage = (nextPage: number) => {
        setPage(
            Math.max(1, Math.min(nextPage, pagination.totalPages || 1)),
        );
    };

    const activeMemberIds = useMemo(
        () =>
            new Set(
                selectedTeam?.memberships?.map(
                    (membership) => membership.personnelId,
                ) ?? [],
            ),
        [selectedTeam],
    );

    const availablePersonnel = personnel.filter(
        (person) => !activeMemberIds.has(person.id),
    );

    return (
        <div className="teams-workspace">
            <div className="section-header">
                <div>
                    <h2 className="section-title">Campaign Teams</h2>
                    <p className="section-subtitle">
                        Organise campaign personnel into operational teams.
                        {` ${pagination.total} team${pagination.total !== 1 ? "s" : ""} registered.`}
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => (showForm ? resetForm() : startCreate())}
                    className={`btn ${
                        showForm ? "btn-secondary" : "btn-primary"
                    }`}
                >
                    {showForm ? "Cancel" : "+ Create Team"}
                </button>
            </div>

            {error && (
                <div className="alert-error" style={{ marginBottom: 16 }}>
                    {error}
                </div>
            )}

            {showForm && (
                <div className="card form-card teams-form-card">
                    <div className="teams-form-heading">
                        <div>
                            <h3>
                                {editingId ? "Edit Team" : "Create Campaign Team"}
                            </h3>
                            <p>Define the team and its operational purpose.</p>
                        </div>
                    </div>

                    {formError && (
                        <div
                            className="alert-error"
                            style={{ marginBottom: 16 }}
                        >
                            {formError}
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="teams-form">
                        <div className="form-field">
                            <label htmlFor="team-name">Team Name</label>
                            <input
                                id="team-name"
                                type="text"
                                value={teamName}
                                onChange={(event) =>
                                    setTeamName(event.target.value)
                                }
                                required
                                minLength={2}
                                maxLength={100}
                                placeholder="e.g. Ward Mobilisation Team"
                            />
                        </div>

                        <div className="form-field">
                            <label htmlFor="team-description">
                                Description
                            </label>
                            <textarea
                                id="team-description"
                                value={description}
                                onChange={(event) =>
                                    setDescription(event.target.value)
                                }
                                rows={3}
                                maxLength={500}
                                placeholder="Describe the team's responsibilities..."
                            />
                        </div>

                        <div className="teams-form-actions">
                            <button
                                type="button"
                                className="btn btn-outline"
                                onClick={resetForm}
                                disabled={submitting}
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                className="btn btn-primary"
                                disabled={submitting}
                            >
                                {submitting
                                    ? "Saving..."
                                    : editingId
                                      ? "Save Changes"
                                      : "Create Team"}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <div className="teams-layout">
                <section className="teams-list-panel">
                    <div className="teams-filter-bar">
                        <div className="form-field">
                            <label htmlFor="teams-search">
                                Search teams
                            </label>
                            <input
                                id="teams-search"
                                type="search"
                                value={search}
                                onChange={(event) => {
                                    setSearch(event.target.value);
                                    setPage(1);
                                }}
                                placeholder="Search by team name..."
                            />
                        </div>

                        <div className="form-field">
                            <label htmlFor="teams-status">Status</label>
                            <select
                                id="teams-status"
                                value={statusFilter}
                                onChange={(event) => {
                                    setStatusFilter(
                                        event.target
                                            .value as typeof statusFilter,
                                    );
                                    setPage(1);
                                }}
                            >
                                <option value="ALL">All statuses</option>
                                <option value="ACTIVE">Active</option>
                                <option value="INACTIVE">Inactive</option>
                            </select>
                        </div>
                    </div>

                    {loading ? (
                        <div className="teams-empty-state">
                            Loading teams...
                        </div>
                    ) : teams.length === 0 ? (
                        <div className="empty-state">
                            <p>
                                {search.trim() || statusFilter !== "ALL"
                                    ? "No teams match your filters."
                                    : "No teams have been created for this campaign yet."}
                            </p>

                            {!search.trim() && statusFilter === "ALL" && (
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={startCreate}
                                >
                                    Create your first team
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="teams-card-list">
                            {teams.map((team) => {
                                const memberCount =
                                    team._count?.memberships ??
                                    team.memberships?.length ??
                                    0;

                                return (
                                    <button
                                        type="button"
                                        key={team.id}
                                        className={`teams-list-card ${
                                            selectedTeam?.id === team.id
                                                ? "selected"
                                                : ""
                                        }`}
                                        onClick={() =>
                                            void loadTeamDetail(team.id)
                                        }
                                    >
                                        <div className="teams-list-card-top">
                                            <span className="teams-list-card-name">
                                                {team.name}
                                            </span>

                                            <span
                                                className={`badge ${
                                                    team.status === "ACTIVE"
                                                        ? "badge-green"
                                                        : "badge-gray"
                                                }`}
                                            >
                                                {team.status}
                                            </span>
                                        </div>

                                        {team.description && (
                                            <p className="teams-list-card-description">
                                                {team.description}
                                            </p>
                                        )}

                                        <div className="teams-list-card-meta">
                                            <span>
                                                {memberCount}{" "}
                                                {memberCount === 1
                                                    ? "member"
                                                    : "members"}
                                            </span>

                                            <span>View team details →</span>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {!loading && pagination.totalPages > 1 && (
                        <div className="personnel-pagination">
                            <span>
                                Page {pagination.page} of{" "}
                                {pagination.totalPages}
                            </span>

                            <div>
                                <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    disabled={page <= 1}
                                    onClick={() => changePage(page - 1)}
                                >
                                    Previous
                                </button>

                                <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    disabled={page >= pagination.totalPages}
                                    onClick={() => changePage(page + 1)}
                                >
                                    Next
                                </button>
                            </div>
                        </div>
                    )}
                </section>

                <section className="teams-detail-panel">
                    {detailLoading ? (
                        <div className="teams-empty-state">
                            Loading team details...
                        </div>
                    ) : !selectedTeam ? (
                        <div className="teams-detail-placeholder">
                            <div className="teams-placeholder-icon">◫</div>
                            <h3>Select a team</h3>
                            <p>
                                Choose a team from the list to view its members
                                and manage its composition.
                            </p>
                        </div>
                    ) : (
                        <div className="teams-detail-content">
                            <div className="teams-detail-heading">
                                <div>
                                    <span className="teams-detail-eyebrow">
                                        TEAM DETAILS
                                    </span>

                                    <h3>{selectedTeam.name}</h3>

                                    {selectedTeam.description && (
                                        <p>{selectedTeam.description}</p>
                                    )}
                                </div>

                                <span
                                    className={`badge ${
                                        selectedTeam.status === "ACTIVE"
                                            ? "badge-green"
                                            : "badge-gray"
                                    }`}
                                >
                                    {selectedTeam.status}
                                </span>
                            </div>

                            <div className="teams-detail-stats">
                                <div>
                                    <span>Current members</span>
                                    <strong>
                                        {selectedTeam.memberships?.length ??
                                            selectedTeam._count
                                                ?.memberships ??
                                            0}
                                    </strong>
                                </div>

                                <div>
                                    <span>Created</span>
                                    <strong>
                                        {new Date(
                                            selectedTeam.createdAt,
                                        ).toLocaleDateString()}
                                    </strong>
                                </div>
                            </div>

                            <div className="teams-detail-actions">
                                <button
                                    type="button"
                                    className="btn btn-outline btn-sm"
                                    onClick={() => startEdit(selectedTeam)}
                                >
                                    Edit Team
                                </button>

                                {selectedTeam.status === "ACTIVE" ? (
                                    <button
                                        type="button"
                                        className="btn btn-outline btn-sm"
                                        onClick={() =>
                                            updateTeamStatus(
                                                selectedTeam,
                                                "INACTIVE",
                                            )
                                        }
                                    >
                                        Deactivate
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        className="btn btn-outline btn-sm"
                                        onClick={() =>
                                            updateTeamStatus(
                                                selectedTeam,
                                                "ACTIVE",
                                            )
                                        }
                                    >
                                        Activate
                                    </button>
                                )}

                                <button
                                    type="button"
                                    className="btn-text-danger"
                                    onClick={() => deleteTeam(selectedTeam)}
                                >
                                    Remove Team
                                </button>
                            </div>

                            <div className="teams-members-section">
                                <div className="teams-members-heading">
                                    <div>
                                        <h4>Team Members</h4>
                                        <p>
                                            Manage the personnel assigned to
                                            this team.
                                        </p>
                                    </div>

                                    <span className="teams-member-count">
                                        {selectedTeam.memberships?.length ?? 0}
                                    </span>
                                </div>

                                {memberError && (
                                    <div
                                        className="alert-error"
                                        style={{ marginBottom: 14 }}
                                    >
                                        {memberError}
                                    </div>
                                )}

                                {selectedTeam.status === "ACTIVE" && (
                                    <form
                                        onSubmit={addMember}
                                        className="teams-add-member-form"
                                    >
                                        <div className="form-field">
                                            <label htmlFor="team-add-personnel">
                                                Add Personnel
                                            </label>

                                            <select
                                                id="team-add-personnel"
                                                value={selectedPersonnel}
                                                onChange={(event) =>
                                                    setSelectedPersonnel(
                                                        event.target.value,
                                                    )
                                                }
                                            >
                                                <option value="">
                                                    Select active personnel...
                                                </option>

                                                {availablePersonnel.map(
                                                    (person) => (
                                                        <option
                                                            key={person.id}
                                                            value={person.id}
                                                        >
                                                            {person.fullName}
                                                            {person.phone
                                                                ? ` · ${person.phone}`
                                                                : ""}
                                                        </option>
                                                    ),
                                                )}
                                            </select>
                                        </div>

                                        <button
                                            type="submit"
                                            className="btn btn-primary"
                                            disabled={
                                                !selectedPersonnel ||
                                                memberSubmitting ||
                                                availablePersonnel.length === 0
                                            }
                                        >
                                            {memberSubmitting
                                                ? "Adding..."
                                                : "+ Add Member"}
                                        </button>
                                    </form>
                                )}

                                {selectedTeam.memberships?.length ? (
                                    <div className="teams-members-list">
                                        {selectedTeam.memberships.map(
                                            (membership) => (
                                                <div
                                                    className="teams-member-row"
                                                    key={membership.id}
                                                >
                                                    <div className="teams-member-avatar">
                                                        {membership.personnel.fullName
                                                            .trim()
                                                            .charAt(0)
                                                            .toUpperCase()}
                                                    </div>

                                                    <div className="teams-member-info">
                                                        <strong>
                                                            {
                                                                membership
                                                                    .personnel
                                                                    .fullName
                                                            }
                                                        </strong>

                                                        <span>
                                                            {membership.personnel
                                                                .phone ||
                                                                "No phone number"}
                                                        </span>
                                                    </div>

                                                    <span
                                                        className={`badge ${
                                                            membership.personnel
                                                                .status ===
                                                            "ACTIVE"
                                                                ? "badge-green"
                                                                : "badge-gray"
                                                        }`}
                                                    >
                                                        {
                                                            membership
                                                                .personnel
                                                                .status
                                                        }
                                                    </span>

                                                    <button
                                                        type="button"
                                                        className="btn-text-danger"
                                                        disabled={
                                                            busyMemberId ===
                                                            membership.personnelId
                                                        }
                                                        onClick={() =>
                                                            void removeMember(
                                                                membership,
                                                            )
                                                        }
                                                    >
                                                        {busyMemberId ===
                                                        membership.personnelId
                                                            ? "Removing..."
                                                            : "Remove"}
                                                    </button>
                                                </div>
                                            ),
                                        )}
                                    </div>
                                ) : (
                                    <div className="teams-no-members">
                                        <p>
                                            This team does not have any members
                                            yet.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}

// ============================================================
// ACTIVITIES TAB
// ============================================================

function ActivitiesTab({
    campaignId,
    campaign,
}: {
    campaignId: string;
    campaign: Campaign;
}) {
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
        let cancelled = false;

        const load = async () => {
            try {
                const [activityResponse, personnelResponse] =
                    await Promise.all([
                        apiClient(`/campaigns/${campaignId}/activities`),
                        apiClient(`/campaigns/${campaignId}/personnel`),
                    ]);

                if (activityResponse.ok) {
                    const result = await activityResponse.json();
                    if (!cancelled) setActivities(result);
                }

                if (personnelResponse.ok) {
                    const result = await personnelResponse.json();
                    if (!cancelled) setPersonnel(result.data ?? []);
                }
            } catch (err) {
                console.error("Unable to load activities:", err);
                if (!cancelled) {
                    setError("Unable to load campaign activities.");
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        void load();

        return () => {
            cancelled = true;
        };
    }, [campaignId]);

    useEffect(() => {
        let cancelled = false;

        const loadPollingCentres = async () => {
            if (!selectedWard) {
                setPollingCentres([]);
                return;
            }

            try {
                const response = await apiClient(
                    `/geography/wards/${selectedWard}/polling-centres`,
                );

                if (!response.ok) {
                    throw new Error("Unable to load polling centres.");
                }

                const result = await response.json();

                if (!cancelled) setPollingCentres(result);
            } catch (err) {
                console.error("Unable to load polling centres:", err);
                if (!cancelled) setPollingCentres([]);
            }
        };

        void loadPollingCentres();

        return () => {
            cancelled = true;
        };
    }, [selectedWard]);

    const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError("");

        if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
            setError("End date must be after start date.");
            return;
        }

        setSubmitting(true);

        try {
            const payload: {
                title: string;
                description?: string;
                pollingCentreId?: string;
                startsAt?: string;
                endsAt?: string;
            } = {
                title: title.trim(),
            };

            if (description.trim()) {
                payload.description = description.trim();
            }

            if (pollingCentreId) {
                payload.pollingCentreId = pollingCentreId;
            }

            if (startsAt) {
                payload.startsAt = new Date(startsAt).toISOString();
            }

            if (endsAt) {
                payload.endsAt = new Date(endsAt).toISOString();
            }

            const response = await apiClient(
                `/campaigns/${campaignId}/activities`,
                {
                    method: "POST",
                    body: JSON.stringify(payload),
                },
            );

            if (!response.ok) {
                throw new Error(
                    await getApiError(
                        response,
                        "Unable to create activity.",
                    ),
                );
            }

            const created: Activity = await response.json();

            setActivities((previous) => [created, ...previous]);

            setTitle("");
            setDescription("");
            setStartsAt("");
            setEndsAt("");
            setSelectedWard(campaign.wardId || "");
            setPollingCentreId("");
            setShowForm(false);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to create activity.",
            );
        } finally {
            setSubmitting(false);
        }
    };

    const updateStatus = async (id: string, status: string) => {
        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/activities/${id}/status`,
                {
                    method: "PATCH",
                    body: JSON.stringify({ status }),
                },
            );

            if (!response.ok) {
                throw new Error(
                    await getApiError(
                        response,
                        "Unable to update activity status.",
                    ),
                );
            }

            const updated: Activity = await response.json();

            setActivities((previous) =>
                previous.map((activity) =>
                    activity.id === id ? updated : activity,
                ),
            );
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to update activity.",
            );
        }
    };

    const handleDelete = async (id: string) => {
        if (!window.confirm("Delete this activity?")) return;

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/activities/${id}`,
                { method: "DELETE" },
            );

            if (!response.ok) {
                throw new Error(
                    await getApiError(
                        response,
                        "Unable to delete activity.",
                    ),
                );
            }

            setActivities((previous) =>
                previous.filter((activity) => activity.id !== id),
            );
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to delete activity.",
            );
        }
    };

    const assignPersonnel = useCallback(
        async (activityId: string, personnelId: string) => {
            if (!personnelId) return;

            const key = `${activityId}:${personnelId}`;

            if (busyAssignment === key) return;

            setBusyAssignment(key);
            setAssignError("");

            try {
                const response = await apiClient(
                    `/campaigns/${campaignId}/activities/${activityId}/assign/${personnelId}`,
                    { method: "POST" },
                );

                if (!response.ok) {
                    throw new Error(
                        await getApiError(
                            response,
                            "Unable to assign personnel.",
                        ),
                    );
                }

                const assignment = await response.json();

                setActivities((previous) =>
                    previous.map((activity) =>
                        activity.id === activityId
                            ? {
                                  ...activity,
                                  assignments: [
                                      ...activity.assignments,
                                      assignment,
                                  ],
                              }
                            : activity,
                    ),
                );

                setAssigningTo(null);
                setSelectedPersonnel("");
            } catch (err) {
                setAssignError(
                    err instanceof Error
                        ? err.message
                        : "Unable to assign personnel.",
                );
            } finally {
                setBusyAssignment(null);
            }
        },
        [campaignId, busyAssignment],
    );

    const unassignPersonnel = async (
        activityId: string,
        personnelId: string,
    ) => {
        const key = `${activityId}:${personnelId}`;

        if (busyAssignment === key) return;

        setBusyAssignment(key);

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/activities/${activityId}/assign/${personnelId}`,
                { method: "DELETE" },
            );

            if (!response.ok) {
                throw new Error(
                    await getApiError(
                        response,
                        "Unable to unassign personnel.",
                    ),
                );
            }

            setActivities((previous) =>
                previous.map((activity) =>
                    activity.id === activityId
                        ? {
                              ...activity,
                              assignments: activity.assignments.filter(
                                  (assignment) =>
                                      assignment.personnel.id !== personnelId,
                              ),
                          }
                        : activity,
                ),
            );
        } catch (err) {
            setAssignError(
                err instanceof Error
                    ? err.message
                    : "Unable to unassign personnel.",
            );
        } finally {
            setBusyAssignment(null);
        }
    };

    const statusBadge = (status: string) => {
        const styles: Record<string, string> = {
            PLANNED: "badge-gray",
            ACTIVE: "badge-blue",
            COMPLETED: "badge-green",
            CANCELLED: "badge-red",
        };

        return styles[status] || "badge-gray";
    };

    if (loading) {
        return (
            <div style={{ color: "#6b7280", padding: 24 }}>
                Loading activities...
            </div>
        );
    }

    return (
        <div>
            <div className="section-header">
                <div>
                    <h2 className="section-title">Activities</h2>
                    <p className="section-subtitle">
                        {activities.length} planned event
                        {activities.length !== 1 ? "s" : ""}
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => {
                        setShowForm(!showForm);
                        setError("");
                    }}
                    className={`btn ${
                        showForm ? "btn-secondary" : "btn-primary"
                    }`}
                >
                    {showForm ? "Cancel" : "+ Add Activity"}
                </button>
            </div>

            {error && (
                <div className="alert-error" style={{ marginBottom: 16 }}>
                    {error}
                </div>
            )}

            {showForm && (
                <div className="card form-card">
                    <form onSubmit={handleSubmit}>
                        <div className="grid-form-2">
                            <div className="form-field">
                                <label htmlFor="activity-title">Title</label>
                                <input
                                    id="activity-title"
                                    type="text"
                                    value={title}
                                    onChange={(event) =>
                                        setTitle(event.target.value)
                                    }
                                    required
                                    minLength={2}
                                    placeholder="e.g. Community Mobilization"
                                />
                            </div>

                            <div className="form-field">
                                <label htmlFor="activity-ward">Ward</label>
                                <select
                                    id="activity-ward"
                                    value={selectedWard}
                                    onChange={(event) => {
                                        setSelectedWard(event.target.value);
                                        setPollingCentreId("");
                                    }}
                                    disabled={wards.length <= 1}
                                >
                                    <option value="">Select Ward...</option>

                                    {wards.map((ward) => (
                                        <option key={ward.id} value={ward.id}>
                                            {ward.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="grid-form-3">
                            <div className="form-field">
                                <label htmlFor="activity-polling-centre">
                                    Polling Centre
                                </label>
                                <select
                                    id="activity-polling-centre"
                                    value={pollingCentreId}
                                    onChange={(event) =>
                                        setPollingCentreId(event.target.value)
                                    }
                                    disabled={!selectedWard}
                                >
                                    <option value="">Unassigned</option>

                                    {pollingCentres.map((centre) => (
                                        <option
                                            key={centre.id}
                                            value={centre.id}
                                        >
                                            {centre.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="form-field">
                                <label htmlFor="activity-starts">
                                    Starts At
                                </label>
                                <input
                                    id="activity-starts"
                                    type="datetime-local"
                                    value={startsAt}
                                    onChange={(event) =>
                                        setStartsAt(event.target.value)
                                    }
                                />
                            </div>

                            <div className="form-field">
                                <label htmlFor="activity-ends">Ends At</label>
                                <input
                                    id="activity-ends"
                                    type="datetime-local"
                                    value={endsAt}
                                    onChange={(event) =>
                                        setEndsAt(event.target.value)
                                    }
                                />
                            </div>
                        </div>

                        <div
                            className="form-field"
                            style={{ marginTop: 16 }}
                        >
                            <label htmlFor="activity-description">
                                Description (optional)
                            </label>
                            <textarea
                                id="activity-description"
                                value={description}
                                onChange={(event) =>
                                    setDescription(event.target.value)
                                }
                                rows={3}
                                placeholder="Add context or objectives..."
                            />
                        </div>

                        <div className="form-action-row">
                            <button
                                type="submit"
                                disabled={submitting}
                                className="btn btn-primary"
                            >
                                {submitting
                                    ? "Creating..."
                                    : "Create Activity"}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {assignError && (
                <div className="alert-error" style={{ marginBottom: 16 }}>
                    {assignError}
                </div>
            )}

            {activities.length === 0 ? (
                <div className="empty-state">
                    <p>
                        No activities yet. Plan your first field event above.
                    </p>
                </div>
            ) : (
                <div className="activity-list">
                    {activities.map((activity) => {
                        const assignedIds = activity.assignments.map(
                            (assignment) => assignment.personnel.id,
                        );

                        const availablePersonnel = personnel.filter(
                            (person) =>
                                person.status === "ACTIVE" &&
                                !assignedIds.includes(person.id),
                        );

                        return (
                            <div
                                key={activity.id}
                                className="card activity-card"
                            >
                                <div className="activity-header">
                                    <div className="activity-title-group">
                                        <h3>{activity.title}</h3>
                                        <span
                                            className={`badge ${statusBadge(
                                                activity.status,
                                            )}`}
                                        >
                                            {activity.status}
                                        </span>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() =>
                                            handleDelete(activity.id)
                                        }
                                        className="btn-text-danger"
                                        title="Delete activity"
                                    >
                                        Delete
                                    </button>
                                </div>

                                {activity.description && (
                                    <p className="activity-desc">
                                        {activity.description}
                                    </p>
                                )}

                                <div className="activity-meta">
                                    {activity.pollingCentre && (
                                        <div className="meta-item">
                                            <span className="meta-icon">📍</span>
                                            <span>
                                                {activity.pollingCentre.name}
                                                {" ("}
                                                {
                                                    activity.pollingCentre.ward
                                                        .name
                                                }
                                                {")"}
                                            </span>
                                        </div>
                                    )}

                                    {activity.startsAt && (
                                        <div className="meta-item">
                                            <span className="meta-icon">🕒</span>
                                            <span>
                                                {new Date(
                                                    activity.startsAt,
                                                ).toLocaleString(undefined, {
                                                    dateStyle: "medium",
                                                    timeStyle: "short",
                                                })}
                                            </span>
                                        </div>
                                    )}
                                </div>

                                <div className="assignment-panel">
                                    <div className="assignment-header">
                                        <span className="assignment-label">
                                            Assigned Personnel (
                                            {activity.assignments.length})
                                        </span>

                                        <div className="assignment-controls">
                                            {assigningTo === activity.id ? (
                                                <>
                                                    <select
                                                        value={
                                                            selectedPersonnel
                                                        }
                                                        onChange={(event) =>
                                                            setSelectedPersonnel(
                                                                event.target
                                                                    .value,
                                                            )
                                                        }
                                                        className="input-compact"
                                                    >
                                                        <option value="">
                                                            Select...
                                                        </option>

                                                        {availablePersonnel.map(
                                                            (person) => (
                                                                <option
                                                                    key={
                                                                        person.id
                                                                    }
                                                                    value={
                                                                        person.id
                                                                    }
                                                                >
                                                                    {
                                                                        person.fullName
                                                                    }
                                                                </option>
                                                            ),
                                                        )}
                                                    </select>

                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            assignPersonnel(
                                                                activity.id,
                                                                selectedPersonnel,
                                                            )
                                                        }
                                                        disabled={
                                                            !selectedPersonnel ||
                                                            busyAssignment ===
                                                                `${activity.id}:${selectedPersonnel}`
                                                        }
                                                        className="btn btn-primary btn-sm"
                                                    >
                                                        {busyAssignment ===
                                                        `${activity.id}:${selectedPersonnel}`
                                                            ? "..."
                                                            : "Assign"}
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setAssigningTo(null);
                                                            setSelectedPersonnel(
                                                                "",
                                                            );
                                                        }}
                                                        className="btn btn-secondary btn-sm"
                                                    >
                                                        Cancel
                                                    </button>
                                                </>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setAssigningTo(
                                                            activity.id,
                                                        );
                                                        setAssignError("");
                                                    }}
                                                    disabled={
                                                        availablePersonnel.length ===
                                                        0
                                                    }
                                                    className="btn btn-outline btn-sm"
                                                >
                                                    + Assign
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    {activity.assignments.length === 0 ? (
                                        <p
                                            className="text-muted text-sm"
                                            style={{ margin: 0 }}
                                        >
                                            No one assigned yet.
                                        </p>
                                    ) : (
                                        <div className="chip-list">
                                            {activity.assignments.map(
                                                (assignment) => (
                                                    <div
                                                        key={assignment.id}
                                                        className="chip"
                                                    >
                                                        <span>
                                                            {
                                                                assignment
                                                                    .personnel
                                                                    .fullName
                                                            }
                                                        </span>

                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                unassignPersonnel(
                                                                    activity.id,
                                                                    assignment
                                                                        .personnel
                                                                        .id,
                                                                )
                                                            }
                                                            disabled={
                                                                busyAssignment ===
                                                                `${activity.id}:${assignment.personnel.id}`
                                                            }
                                                            title="Unassign"
                                                        >
                                                            ×
                                                        </button>
                                                    </div>
                                                ),
                                            )}
                                        </div>
                                    )}
                                </div>

                                <div className="activity-actions">
                                    {activity.status === "PLANNED" && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                updateStatus(
                                                    activity.id,
                                                    "ACTIVE",
                                                )
                                            }
                                            className="btn btn-primary btn-sm"
                                        >
                                            Start
                                        </button>
                                    )}

                                    {activity.status === "ACTIVE" && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                updateStatus(
                                                    activity.id,
                                                    "COMPLETED",
                                                )
                                            }
                                            className="btn btn-success btn-sm"
                                        >
                                            Complete
                                        </button>
                                    )}

                                    {(activity.status === "PLANNED" ||
                                        activity.status === "ACTIVE") && (
                                        <button
                                            type="button"
                                            onClick={() =>
                                                updateStatus(
                                                    activity.id,
                                                    "CANCELLED",
                                                )
                                            }
                                            className="btn btn-danger-ghost btn-sm"
                                        >
                                            Cancel
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
