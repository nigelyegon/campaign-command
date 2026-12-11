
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


type Campaign = {
    id: string;
    name: string;
    status: string;
    organization?: { name: string } | null;
    constituency?: { name: string } | null;
    wards?: Array<{
        ward: {
            id: string;
            name: string;
        };
    }>;
};

type Personnel = {
    id: string;
    fullName: string;
    phone?: string | null;
    status?: string;
};

type Assignment = {
    id: string;
    personnelId: string;
    personnel: {
        id: string;
        fullName: string;
        phone?: string | null;
    };
    attendance?: Array<unknown>;
};

type ActivityStatus = "PLANNED" | "ACTIVE" | "COMPLETED" | "CANCELLED";

type Activity = {
    id: string;
    title: string;
    description?: string | null;
    status: ActivityStatus;
    startsAt?: string | null;
    endsAt?: string | null;
    createdAt: string;
    deletedAt?: string | null;
    deletionReason?: string | null;
    pollingCentre?: {
        id: string;
        name: string;
        ward?: { name: string } | null;
    } | null;
    assignments: Assignment[];
};

type ApiError = {
    message?: string | string[];
};

const STATUSES: ActivityStatus[] = [
    "PLANNED",
    "ACTIVE",
    "COMPLETED",
    "CANCELLED",
];

function getErrorMessage(body: ApiError, fallback: string) {
    if (Array.isArray(body.message)) return body.message.join(", ");
    return body.message || fallback;
}

async function responseError(response: Response, fallback: string) {
    try {
        const body = (await response.json()) as ApiError;
        return getErrorMessage(body, fallback);
    } catch {
        return fallback;
    }
}

function formatDate(value?: string | null) {
    if (!value) return "Not scheduled";

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Invalid date";

    return new Intl.DateTimeFormat("en-KE", {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(date);
}

function statusLabel(status: string) {
    return status.charAt(0) + status.slice(1).toLowerCase();
}

export default function ActivitiesPage() {
    const { user, isLoading: authLoading } = useAuth();

    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [campaignId, setCampaignId] = useState("");
    const [personnel, setPersonnel] = useState<Personnel[]>([]);
    const [activities, setActivities] = useState<Activity[]>([]);

    const [loadingCampaigns, setLoadingCampaigns] = useState(true);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);

    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const [showDeleted, setShowDeleted] = useState(false);
    const [showForm, setShowForm] = useState(false);

    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [startsAt, setStartsAt] = useState("");
    const [endsAt, setEndsAt] = useState("");

    const [assigningActivityId, setAssigningActivityId] = useState("");
    const [selectedPersonnelId, setSelectedPersonnelId] = useState("");
    const [busyAction, setBusyAction] = useState("");

    const selectedCampaign = useMemo(
        () => campaigns.find((campaign) => campaign.id === campaignId) ?? null,
        [campaigns, campaignId]
    );

    const loadCampaigns = useCallback(async () => {
        setLoadingCampaigns(true);
        setError("");

        try {
            const response = await apiClient("/campaigns");

            if (!response.ok) {
                throw new Error(
                    await responseError(response, "Unable to load campaigns.")
                );
            }

            const result = (await response.json()) as Campaign[];
            setCampaigns(result);

            setCampaignId((current) => {
                if (current && result.some((item) => item.id === current)) {
                    return current;
                }
                return result[0]?.id ?? "";
            });
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to load campaigns."
            );
        } finally {
            setLoadingCampaigns(false);
        }
    }, []);

    const loadWorkspace = useCallback(async () => {
        if (!campaignId) {
            setActivities([]);
            setPersonnel([]);
            return;
        }

        setLoading(true);
        setError("");

        try {
            const activityPath = showDeleted ? "deleted" : "";
            const activityEndpoint =
                `/campaigns/${campaignId}/activities` +
                (activityPath ? `/${activityPath}` : "");

            const [activityResponse, personnelResponse] = await Promise.all([
                apiClient(activityEndpoint),
                apiClient(`/campaigns/${campaignId}/personnel`),
            ]);

            if (!activityResponse.ok) {
                throw new Error(
                    await responseError(
                        activityResponse,
                        "Unable to load campaign activities."
                    )
                );
            }

            if (!personnelResponse.ok) {
                throw new Error(
                    await responseError(
                        personnelResponse,
                        "Unable to load campaign personnel."
                    )
                );
            }

            const [activityResult, personnelResult] = await Promise.all([
                activityResponse.json(),
                personnelResponse.json(),
            ]);

            setActivities(
                Array.isArray(activityResult) ? activityResult : []
            );

            setPersonnel(
                Array.isArray(personnelResult)
                    ? personnelResult
                    : Array.isArray(personnelResult?.data)
                        ? personnelResult.data
                        : []
            );
        } finally {
            setLoading(false);
        }
    }, [campaignId, showDeleted]);

    useEffect(() => {
        if (authLoading) return;

        if (!user) {
            setLoadingCampaigns(false);
            return;
        }

        void loadCampaigns();
    }, [authLoading, user, loadCampaigns]);

    useEffect(() => {
        if (campaignId) {
            void loadWorkspace();
        } else if (!loadingCampaigns) {
            setActivities([]);
            setPersonnel([]);
        }
    }, [campaignId, showDeleted, loadingCampaigns, loadWorkspace]);

    const resetForm = () => {
        setTitle("");
        setDescription("");
        setStartsAt("");
        setEndsAt("");
        setShowForm(false);
    };

    const createActivity = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!campaignId) return;

        if (title.trim().length < 2) {
            setError("Activity title must contain at least 2 characters.");
            return;
        }

        if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
            setError("The end date must be later than the start date.");
            return;
        }

        setSaving(true);
        setError("");
        setNotice("");

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/activities`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        title: title.trim(),
                        description: description.trim() || undefined,
                        startsAt: startsAt
                            ? new Date(startsAt).toISOString()
                            : undefined,
                        endsAt: endsAt ? new Date(endsAt).toISOString() : undefined,
                    }),
                }
            );

            if (!response.ok) {
                throw new Error(
                    await responseError(response, "Unable to create activity.")
                );
            }

            resetForm();
            setNotice("Activity created successfully.");
            await loadWorkspace();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to create activity."
            );
        } finally {
            setSaving(false);
        }
    };

    const updateStatus = async (
        activity: Activity,
        status: ActivityStatus
    ) => {
        if (!campaignId || status === activity.status) return;

        const actionKey = `status-${activity.id}`;
        setBusyAction(actionKey);
        setError("");
        setNotice("");

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/activities/${activity.id}/status`,
                {
                    method: "PATCH",
                    body: JSON.stringify({ status }),
                }
            );

            if (!response.ok) {
                throw new Error(
                    await responseError(response, "Unable to update activity status.")
                );
            }

            setNotice("Activity status updated.");
            await loadWorkspace();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to update activity status."
            );
        } finally {
            setBusyAction("");
        }
    };

    const assignPersonnel = async (activityId: string) => {
        if (!campaignId || !selectedPersonnelId) return;

        const actionKey = `assign-${activityId}`;
        setBusyAction(actionKey);
        setError("");
        setNotice("");

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/activities/${activityId}/assign/${selectedPersonnelId}`,
                { method: "POST" }
            );

            if (!response.ok) {
                throw new Error(
                    await responseError(response, "Unable to assign personnel.")
                );
            }

            setSelectedPersonnelId("");
            setAssigningActivityId("");
            setNotice("Personnel member assigned.");
            await loadWorkspace();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to assign personnel."
            );
        } finally {
            setBusyAction("");
        }
    };

    const unassignPersonnel = async (
        activityId: string,
        personnelId: string
    ) => {
        if (!campaignId) return;

        const actionKey = `unassign-${activityId}-${personnelId}`;
        setBusyAction(actionKey);
        setError("");
        setNotice("");

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/activities/${activityId}/assign/${personnelId}`,
                { method: "DELETE" }
            );

            if (!response.ok) {
                throw new Error(
                    await responseError(
                        response,
                        "Unable to remove this personnel assignment."
                    )
                );
            }

            setNotice("Personnel assignment removed.");
            await loadWorkspace();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to remove this personnel assignment."
            );
        } finally {
            setBusyAction("");
        }
    };

    const deleteActivity = async (activity: Activity) => {
        if (!campaignId) return;

        const confirmed = window.confirm(
            `Move "${activity.title}" to deleted activities? Its assignments and attendance history will be retained.`
        );

        if (!confirmed) return;

        setBusyAction(`delete-${activity.id}`);
        setError("");
        setNotice("");

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/activities/${activity.id}`,
                { method: "DELETE" }
            );

            if (!response.ok) {
                throw new Error(
                    await responseError(response, "Unable to delete activity.")
                );
            }

            setNotice("Activity moved to deleted activities.");
            await loadWorkspace();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to delete activity."
            );
        } finally {
            setBusyAction("");
        }
    };

    const restoreActivity = async (activity: Activity) => {
        if (!campaignId) return;

        setBusyAction(`restore-${activity.id}`);
        setError("");
        setNotice("");

        try {
            const response = await apiClient(
                `/campaigns/${campaignId}/activities/${activity.id}/restore`,
                { method: "PATCH" }
            );

            if (!response.ok) {
                throw new Error(
                    await responseError(response, "Unable to restore activity.")
                );
            }

            setNotice("Activity restored successfully.");
            await loadWorkspace();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to restore activity."
            );
        } finally {
            setBusyAction("");
        }
    };

    const counts = useMemo(
        () => ({
            total: activities.length,
            planned: activities.filter((item) => item.status === "PLANNED").length,
            active: activities.filter((item) => item.status === "ACTIVE").length,
            completed: activities.filter((item) => item.status === "COMPLETED").length,
        }),
        [activities]
    );

    const availablePersonnel = (activity: Activity) =>
        personnel.filter(
            (person) =>
                person.status !== "INACTIVE" &&
                !activity.assignments.some(
                    (assignment) => assignment.personnelId === person.id
                )
        );

    return (
        <div className="activities-page">
            <header className="page-header">
                <div>
                    <p className="page-eyebrow">CAMPAIGN OPERATIONS</p>
                    <h1>Activities</h1>
                    <p className="page-description">
                        Plan campaign activities, coordinate personnel and track progress.
                    </p>
                </div>

                <div className="page-header-actions">
                    {!showDeleted && (
                        <button
                            type="button"
                            className="btn btn-primary"
                            disabled={!campaignId}
                            onClick={() => setShowForm((current) => !current)}
                        >
                            {showForm ? "Close form" : "+ New activity"}
                        </button>
                    )}
                </div>
            </header>

            <section className="activities-workspace">
                <div className="activities-campaign-select">
                    <div>
                        <label htmlFor="activities-campaign">Campaign</label>
                        <select
                            id="activities-campaign"
                            value={campaignId}
                            disabled={loadingCampaigns || campaigns.length === 0}
                            onChange={(event) => {
                                setCampaignId(event.target.value);
                                setNotice("");
                                setError("");
                                setShowForm(false);
                            }}
                        >
                            {campaigns.length === 0 && (
                                <option value="">No campaigns available</option>
                            )}
                            {campaigns.map((campaign) => (
                                <option key={campaign.id} value={campaign.id}>
                                    {campaign.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    {selectedCampaign && (
                        <div className="activities-campaign-context">
                            <span className="status-dot" />
                            <span>{selectedCampaign.status.replaceAll("_", " ")}</span>
                            {selectedCampaign.constituency?.name && (
                                <span>· {selectedCampaign.constituency.name}</span>
                            )}
                        </div>
                    )}
                </div>

                <div className="activities-toolbar">
                    <div>
                        <h2>{showDeleted ? "Deleted activities" : "Activity register"}</h2>
                        <p>
                            {showDeleted
                                ? "Restore activities that were previously removed."
                                : "Manage scheduled and ongoing campaign activities."}
                        </p>
                    </div>

                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => {
                            setShowDeleted((current) => !current);
                            setShowForm(false);
                            setNotice("");
                            setError("");
                        }}
                        disabled={!campaignId}
                    >
                        {showDeleted ? "← Active activities" : "View deleted"}
                    </button>
                </div>

                {error && (
                    <div className="activities-alert activities-alert-error" role="alert">
                        {error}
                    </div>
                )}

                {notice && (
                    <div className="activities-alert activities-alert-success" role="status">
                        {notice}
                    </div>
                )}

                {!showDeleted && (
                    <div className="activities-summary">
                        <div>
                            <span>Total activities</span>
                            <strong>{counts.total}</strong>
                        </div>
                        <div>
                            <span>Planned</span>
                            <strong>{counts.planned}</strong>
                        </div>
                        <div>
                            <span>Active</span>
                            <strong>{counts.active}</strong>
                        </div>
                        <div>
                            <span>Completed</span>
                            <strong>{counts.completed}</strong>
                        </div>
                    </div>
                )}

                {showForm && !showDeleted && (
                    <form className="activities-form" onSubmit={createActivity}>
                        <div className="activities-form-heading">
                            <div>
                                <h3>Create activity</h3>
                                <p>Add an activity to the selected campaign.</p>
                            </div>
                        </div>

                        <div className="activities-form-grid">
                            <div className="form-field activities-field-wide">
                                <label htmlFor="activity-title">Activity title *</label>
                                <input
                                    id="activity-title"
                                    value={title}
                                    onChange={(event) => setTitle(event.target.value)}
                                    minLength={2}
                                    maxLength={150}
                                    required
                                    placeholder="e.g. Ward mobilisation meeting"
                                />
                            </div>

                            <div className="form-field activities-field-wide">
                                <label htmlFor="activity-description">Description</label>
                                <textarea
                                    id="activity-description"
                                    value={description}
                                    onChange={(event) => setDescription(event.target.value)}
                                    maxLength={500}
                                    rows={3}
                                    placeholder="Purpose, agenda or other useful details..."
                                />
                            </div>

                            <div className="form-field">
                                <label htmlFor="activity-start">Start date and time</label>
                                <input
                                    id="activity-start"
                                    type="datetime-local"
                                    value={startsAt}
                                    onChange={(event) => setStartsAt(event.target.value)}
                                />
                            </div>

                            <div className="form-field">
                                <label htmlFor="activity-end">End date and time</label>
                                <input
                                    id="activity-end"
                                    type="datetime-local"
                                    value={endsAt}
                                    onChange={(event) => setEndsAt(event.target.value)}
                                    min={startsAt || undefined}
                                />
                            </div>
                        </div>

                        <div className="activities-form-actions">
                            <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={resetForm}
                                disabled={saving}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="btn btn-primary"
                                disabled={saving}
                            >
                                {saving ? "Creating..." : "Create activity"}
                            </button>
                        </div>
                    </form>
                )}

                {loadingCampaigns ? (
                    <div className="activities-loading">Loading campaigns...</div>
                ) : !campaignId ? (
                    <div className="activities-empty">
                        <h3>No campaign available</h3>
                        <p>Create or join a campaign to manage its activities.</p>
                    </div>
                ) : loading ? (
                    <div className="activities-loading">Loading activities...</div>
                ) : activities.length === 0 ? (
                    <div className="activities-empty">
                        <h3>
                            {showDeleted ? "No deleted activities" : "No activities yet"}
                        </h3>
                        <p>
                            {showDeleted
                                ? "Deleted activities for this campaign will appear here."
                                : "Create the first activity to begin organising campaign work."}
                        </p>
                    </div>
                ) : (
                    <div className="activities-list">
                        {activities.map((activity) => (
                            <article className="activity-card" key={activity.id}>
                                <div className="activity-card-main">
                                    <div className="activity-card-heading">
                                        <div>
                                            <h3>{activity.title}</h3>
                                            <span className={`activity-status status-${activity.status.toLowerCase()}`}>
                                                {statusLabel(activity.status)}
                                            </span>
                                        </div>

                                        {!showDeleted && (
                                            <button
                                                type="button"
                                                className="activity-delete-button"
                                                disabled={busyAction === `delete-${activity.id}`}
                                                onClick={() => void deleteActivity(activity)}
                                            >
                                                {busyAction === `delete-${activity.id}`
                                                    ? "Moving..."
                                                    : "Delete"}
                                            </button>
                                        )}

                                        {showDeleted && (
                                            <button
                                                type="button"
                                                className="btn btn-secondary"
                                                disabled={busyAction === `restore-${activity.id}`}
                                                onClick={() => void restoreActivity(activity)}
                                            >
                                                {busyAction === `restore-${activity.id}`
                                                    ? "Restoring..."
                                                    : "Restore"}
                                            </button>
                                        )}
                                    </div>

                                    {activity.description && (
                                        <p className="activity-description">{activity.description}</p>
                                    )}

                                    <div className="activity-meta">
                                        <span>
                                            <strong>Starts:</strong> {formatDate(activity.startsAt)}
                                        </span>
                                        <span>
                                            <strong>Ends:</strong> {formatDate(activity.endsAt)}
                                        </span>
                                        {activity.pollingCentre && (
                                            <span>
                                                <strong>Location:</strong> {activity.pollingCentre.name}
                                                {activity.pollingCentre.ward?.name
                                                    ? `, ${activity.pollingCentre.ward.name}`
                                                    : ""}
                                            </span>
                                        )}
                                        {activity.deletedAt && (
                                            <span>
                                                <strong>Deleted:</strong> {formatDate(activity.deletedAt)}
                                            </span>
                                        )}
                                    </div>

                                    {!showDeleted && (
                                        <>
                                            <div className="activity-controls">
                                                <label htmlFor={`status-${activity.id}`}>
                                                    Update status
                                                </label>
                                                <select
                                                    id={`status-${activity.id}`}
                                                    value={activity.status}
                                                    disabled={busyAction === `status-${activity.id}`}
                                                    onChange={(event) =>
                                                        void updateStatus(
                                                            activity,
                                                            event.target.value as ActivityStatus
                                                        )
                                                    }
                                                >
                                                    {STATUSES.map((status) => (
                                                        <option key={status} value={status}>
                                                            {statusLabel(status)}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            <div className="activity-assignees">
                                                <div className="activity-assignees-heading">
                                                    <h4>Assigned personnel</h4>
                                                    <span>{activity.assignments.length} assigned</span>
                                                </div>

                                                {activity.assignments.length > 0 ? (
                                                    <div className="activity-assignee-list">
                                                        {activity.assignments.map((assignment) => (
                                                            <div
                                                                className="activity-assignee"
                                                                key={assignment.id}
                                                            >
                                                                <div>
                                                                    <strong>{assignment.personnel.fullName}</strong>
                                                                    {assignment.personnel.phone && (
                                                                        <span>{assignment.personnel.phone}</span>
                                                                    )}
                                                                </div>
                                                                <button
                                                                    type="button"
                                                                    disabled={
                                                                        busyAction ===
                                                                        `unassign-${activity.id}-${assignment.personnelId}`
                                                                    }
                                                                    onClick={() =>
                                                                        void unassignPersonnel(
                                                                            activity.id,
                                                                            assignment.personnelId
                                                                        )
                                                                    }
                                                                >
                                                                    Remove
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                ) : (
                                                    <p className="activity-no-assignees">
                                                        No personnel assigned yet.
                                                    </p>
                                                )}

                                                <div className="activity-assign-controls">
                                                    {assigningActivityId === activity.id ? (
                                                        <>
                                                            <select
                                                                aria-label="Select personnel to assign"
                                                                value={selectedPersonnelId}
                                                                onChange={(event) =>
                                                                    setSelectedPersonnelId(event.target.value)
                                                                }
                                                            >
                                                                <option value="">Select personnel</option>
                                                                {availablePersonnel(activity).map((person) => (
                                                                    <option key={person.id} value={person.id}>
                                                                        {person.fullName}
                                                                        {person.phone ? ` · ${person.phone}` : ""}
                                                                    </option>
                                                                ))}
                                                            </select>

                                                            <button
                                                                type="button"
                                                                className="btn btn-primary"
                                                                disabled={
                                                                    !selectedPersonnelId ||
                                                                    busyAction === `assign-${activity.id}`
                                                                }
                                                                onClick={() => void assignPersonnel(activity.id)}
                                                            >
                                                                {busyAction === `assign-${activity.id}`
                                                                    ? "Assigning..."
                                                                    : "Assign"}
                                                            </button>

                                                            <button
                                                                type="button"
                                                                className="btn btn-secondary"
                                                                onClick={() => {
                                                                    setAssigningActivityId("");
                                                                    setSelectedPersonnelId("");
                                                                }}
                                                            >
                                                                Cancel
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            className="activity-add-assignee"
                                                            disabled={availablePersonnel(activity).length === 0}
                                                            onClick={() => {
                                                                setAssigningActivityId(activity.id);
                                                                setSelectedPersonnelId("");
                                                            }}
                                                        >
                                                            + Assign personnel
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </article>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}
