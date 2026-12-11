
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

type OrganizationRole = "OWNER" | "ADMIN" | "MEMBER";
type MembershipStatus = "ACTIVE" | "SUSPENDED" | "INVITED";

type Campaign = {
    id: string;
    name: string;
    positionType: string;
    status: string;
    electionYear?: number | null;
    createdAt: string;
    _count?: {
        personnel?: number;
        activities?: number;
    };
};

type Organization = {
    id: string;
    name: string;
    slug: string;
    status: string;
    createdAt: string;
    memberships: Array<{
        id: string;
        role: OrganizationRole;
        status: MembershipStatus;
        createdAt: string;
    }>;
    campaigns?: Campaign[];
    _count?: {
        campaigns?: number;
    };
};

type OrganizationMember = {
    id: string;
    role: OrganizationRole;
    status: MembershipStatus;
    assignmentSource: string;
    createdAt: string;
    updatedAt: string;
    user: {
        id: string;
        name: string;
        email: string;
        isActive: boolean;
        emailVerifiedAt?: string | null;
    };
};

type AuditEvent = {
    id: string;
    action: string;
    entityType: string;
    entityId?: string | null;
    before?: unknown;
    after?: unknown;
    createdAt: string;
    actorUser?: {
        id: string;
        name: string;
        email: string;
    } | null;
};

type Tab = "overview" | "members" | "audit";

type ApiError = {
    message?: string | string[];
};

const ROLE_LABELS: Record<OrganizationRole, string> = {
    OWNER: "Owner",
    ADMIN: "Administrator",
    MEMBER: "Member",
};

const formatLabel = (value: string) =>
    value
        .replaceAll("_", " ")
        .toLowerCase()
        .replace(/\b\w/g, (character) => character.toUpperCase());

function errorMessage(body: ApiError, fallback: string) {
    if (Array.isArray(body.message)) return body.message.join(", ");
    return body.message || fallback;
}

async function readError(response: Response, fallback: string) {
    try {
        return errorMessage((await response.json()) as ApiError, fallback);
    } catch {
        return fallback;
    }
}

function formatDate(value?: string | null) {
    if (!value) return "Not available";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Not available";

    return new Intl.DateTimeFormat("en-KE", {
        dateStyle: "medium",
        timeStyle: "short",
    }).format(date);
}

function initials(value: string) {
    return value
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join("") || "O";
}

function StatusBadge({ status }: { status: string }) {
    return (
        <span className={`org-status org-status-${status.toLowerCase()}`}>
            <span />
            {formatLabel(status)}
        </span>
    );
}

function RoleBadge({ role }: { role: OrganizationRole }) {
    return (
        <span className={`org-role org-role-${role.toLowerCase()}`}>
            {ROLE_LABELS[role]}
        </span>
    );
}

function Metric({
    label,
    value,
    caption,
    icon,
}: {
    label: string;
    value: number | string;
    caption: string;
    icon: string;
}) {
    return (
        <article className="org-metric">
            <div className="org-metric-heading">
                <span>{label}</span>
                <span className="org-metric-icon">{icon}</span>
            </div>
            <strong>{value}</strong>
            <small>{caption}</small>
        </article>
    );
}

export default function OrganizationsPage() {
    const { user, isLoading: authLoading } = useAuth();

    const [organizations, setOrganizations] = useState<Organization[]>([]);
    const [selectedId, setSelectedId] = useState("");

    const [organization, setOrganization] = useState<Organization | null>(null);
    const [members, setMembers] = useState<OrganizationMember[]>([]);
    const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);

    const [activeTab, setActiveTab] = useState<Tab>("overview");

    const [loadingOrganizations, setLoadingOrganizations] = useState(true);
    const [loadingDetails, setLoadingDetails] = useState(false);
    const [saving, setSaving] = useState(false);
    const [busyMemberId, setBusyMemberId] = useState("");

    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const [showCreateForm, setShowCreateForm] = useState(false);
    const [organizationName, setOrganizationName] = useState("");

    const [showAddMember, setShowAddMember] = useState(false);
    const [memberEmail, setMemberEmail] = useState("");
    const [memberRole, setMemberRole] = useState<OrganizationRole>("MEMBER");

    const [memberSearch, setMemberSearch] = useState("");

    const selectedMembership = organization?.memberships?.[0];
    const currentRole = selectedMembership?.role ?? "MEMBER";

    const isOwner = currentRole === "OWNER";
    const isAdmin = currentRole === "ADMIN";
    const canManageMembers = isOwner || isAdmin;

    const activeMembers = useMemo(
        () => members.filter((member) => member.status === "ACTIVE"),
        [members]
    );

    const suspendedMembers = useMemo(
        () => members.filter((member) => member.status === "SUSPENDED"),
        [members]
    );

    const filteredMembers = useMemo(() => {
        const query = memberSearch.trim().toLowerCase();

        if (!query) return members;

        return members.filter(
            (member) =>
                member.user.name.toLowerCase().includes(query) ||
                member.user.email.toLowerCase().includes(query) ||
                member.role.toLowerCase().includes(query) ||
                member.status.toLowerCase().includes(query)
        );
    }, [members, memberSearch]);

    const loadOrganizations = useCallback(async () => {
        setLoadingOrganizations(true);
        setError("");

        try {
            const response = await apiClient("/organizations");

            if (!response.ok) {
                throw new Error(
                    await readError(response, "Unable to load organizations.")
                );
            }

            const result = (await response.json()) as Organization[];

            setOrganizations(Array.isArray(result) ? result : []);

            setSelectedId((current) => {
                if (current && result.some((item) => item.id === current)) {
                    return current;
                }

                return result[0]?.id ?? "";
            });
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to load organizations."
            );
        } finally {
            setLoadingOrganizations(false);
        }
    }, []);

    const loadOrganization = useCallback(async (organizationId: string) => {
        if (!organizationId) {
            setOrganization(null);
            setMembers([]);
            setAuditEvents([]);
            return;
        }

        setLoadingDetails(true);
        setError("");

        try {
            const [detailsResponse, membersResponse, auditResponse] =
                await Promise.all([
                    apiClient(`/organizations/${organizationId}`),
                    apiClient(`/organizations/${organizationId}/members`),
                    apiClient(`/organizations/${organizationId}/audit`),
                ]);

            if (!detailsResponse.ok) {
                throw new Error(
                    await readError(
                        detailsResponse,
                        "Unable to load organization details."
                    )
                );
            }

            if (!membersResponse.ok) {
                throw new Error(
                    await readError(membersResponse, "Unable to load organization members.")
                );
            }

            if (!auditResponse.ok) {
                throw new Error(
                    await readError(auditResponse, "Unable to load organization history.")
                );
            }

            const [details, memberResult, auditResult] = await Promise.all([
                detailsResponse.json(),
                membersResponse.json(),
                auditResponse.json(),
            ]);

            setOrganization(details as Organization);
            setMembers(Array.isArray(memberResult) ? memberResult : []);
            setAuditEvents(Array.isArray(auditResult) ? auditResult : []);
        } catch (err) {
            setOrganization(null);
            setMembers([]);
            setAuditEvents([]);
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load organization details."
            );
        } finally {
            setLoadingDetails(false);
        }
    }, []);

    useEffect(() => {
        if (!authLoading && user) {
            void loadOrganizations();
        }
    }, [authLoading, user, loadOrganizations]);

    useEffect(() => {
        if (selectedId) {
            void loadOrganization(selectedId);
        } else {
            setOrganization(null);
            setMembers([]);
            setAuditEvents([]);
        }
    }, [selectedId, loadOrganization]);

    const refreshOrganization = async () => {
        await Promise.all([
            loadOrganizations(),
            selectedId ? loadOrganization(selectedId) : Promise.resolve(),
        ]);
    };

    const createOrganization = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        const name = organizationName.trim();

        if (name.length < 2) {
            setError("Organization name must contain at least two characters.");
            return;
        }

        setSaving(true);
        setError("");
        setNotice("");

        try {
            const response = await apiClient("/organizations", {
                method: "POST",
                body: JSON.stringify({ name }),
            });

            if (!response.ok) {
                throw new Error(
                    await readError(response, "Unable to create organization.")
                );
            }

            const created = (await response.json()) as Organization;

            setOrganizationName("");
            setShowCreateForm(false);
            setNotice(`${created.name} was created successfully.`);
            setSelectedId(created.id);

            await loadOrganizations();
            await loadOrganization(created.id);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to create organization."
            );
        } finally {
            setSaving(false);
        }
    };

    const addMember = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        if (!organization) return;

        setSaving(true);
        setError("");
        setNotice("");

        try {
            const response = await apiClient(
                `/organizations/${organization.id}/members`,
                {
                    method: "POST",
                    body: JSON.stringify({
                        email: memberEmail.trim(),
                        role: memberRole,
                    }),
                }
            );

            if (!response.ok) {
                throw new Error(
                    await readError(response, "Unable to add organization member.")
                );
            }

            setMemberEmail("");
            setMemberRole("MEMBER");
            setShowAddMember(false);
            setNotice("Organization member added successfully.");

            await loadOrganization(organization.id);
            await loadOrganizations();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to add member."
            );
        } finally {
            setSaving(false);
        }
    };

    const updateMemberRole = async (
        member: OrganizationMember,
        role: OrganizationRole
    ) => {
        if (!organization) return;

        if (
            !window.confirm(
                `Change ${member.user.name}'s organization role to ${ROLE_LABELS[role]}?`
            )
        ) {
            return;
        }

        setBusyMemberId(member.id);
        setError("");
        setNotice("");

        try {
            const response = await apiClient(
                `/organizations/${organization.id}/members/${member.id}/role`,
                {
                    method: "PATCH",
                    body: JSON.stringify({ role }),
                }
            );

            if (!response.ok) {
                throw new Error(
                    await readError(response, "Unable to update member role.")
                );
            }

            setNotice("Member role updated successfully.");
            await loadOrganization(organization.id);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to update member role."
            );
        } finally {
            setBusyMemberId("");
        }
    };

    const changeMemberStatus = async (
        member: OrganizationMember,
        action: "suspend" | "reactivate"
    ) => {
        if (!organization) return;

        const verb = action === "suspend" ? "suspend" : "reactivate";

        if (!window.confirm(`${verb} ${member.user.name}'s organization membership?`)) {
            return;
        }

        setBusyMemberId(member.id);
        setError("");
        setNotice("");

        try {
            const response = await apiClient(
                `/organizations/${organization.id}/members/${member.id}/${action}`,
                { method: "PATCH" }
            );

            if (!response.ok) {
                throw new Error(
                    await readError(response, `Unable to ${verb} member.`)
                );
            }

            setNotice(`Member ${action === "suspend" ? "suspended" : "reactivated"} successfully.`);
            await loadOrganization(organization.id);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : `Unable to ${verb} member.`
            );
        } finally {
            setBusyMemberId("");
        }
    };

    const removeMember = async (member: OrganizationMember) => {
        if (!organization) return;

        if (
            !window.confirm(
                `Remove ${member.user.name} from ${organization.name}? This does not delete their user account.`
            )
        ) {
            return;
        }

        setBusyMemberId(member.id);
        setError("");
        setNotice("");

        try {
            const response = await apiClient(
                `/organizations/${organization.id}/members/${member.id}`,
                { method: "DELETE" }
            );

            if (!response.ok) {
                throw new Error(
                    await readError(response, "Unable to remove organization member.")
                );
            }

            setNotice("Member removed from the organization.");
            await loadOrganization(organization.id);
            await loadOrganizations();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : "Unable to remove member."
            );
        } finally {
            setBusyMemberId("");
        }
    };

    const transferOwnership = async (member: OrganizationMember) => {
        if (!organization || !isOwner) return;

        const confirmed = window.confirm(
            `Transfer ownership of ${organization.name} to ${member.user.name}?\n\nYou will become an administrator. This action cannot be undone from this screen.`
        );

        if (!confirmed) return;

        setBusyMemberId(member.id);
        setError("");
        setNotice("");

        try {
            const response = await apiClient(
                `/organizations/${organization.id}/transfer-ownership`,
                {
                    method: "POST",
                    body: JSON.stringify({ targetMemberId: member.id }),
                }
            );

            if (!response.ok) {
                throw new Error(
                    await readError(response, "Unable to transfer organization ownership.")
                );
            }

            setNotice("Organization ownership transferred successfully.");
            await loadOrganization(organization.id);
            await loadOrganizations();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to transfer organization ownership."
            );
        } finally {
            setBusyMemberId("");
        }
    };

    const campaignCount = organization?._count?.campaigns ?? organization?.campaigns?.length ?? 0;

    if (authLoading || loadingOrganizations) {
        return (
            <div className="org-page">
                <div className="org-loading">
                    <span className="org-spinner" />
                    <p>Loading organizations...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="org-page">
            <header className="org-page-header">
                <div>
                    <div className="org-eyebrow">WORKSPACE MANAGEMENT</div>
                    <h1>Organizations</h1>
                    <p>
                        Manage your organizations, membership, and organizational
                        administration.
                    </p>
                </div>

                <button
                    type="button"
                    className="org-primary-button"
                    onClick={() => {
                        setError("");
                        setShowCreateForm((value) => !value);
                    }}
                >
                    <span>＋</span> Create organization
                </button>
            </header>

            {error && (
                <div className="org-alert org-alert-error" role="alert">
                    <span>!</span>
                    <p>{error}</p>
                    <button onClick={() => setError("")} aria-label="Dismiss error">
                        ×
                    </button>
                </div>
            )}

            {notice && (
                <div className="org-alert org-alert-success" role="status">
                    <span>✓</span>
                    <p>{notice}</p>
                    <button onClick={() => setNotice("")} aria-label="Dismiss message">
                        ×
                    </button>
                </div>
            )}

            {showCreateForm && (
                <section className="org-create-panel">
                    <div>
                        <span className="org-eyebrow">NEW WORKSPACE</span>
                        <h2>Create an organization</h2>
                        <p>
                            You will automatically become its owner. You can add registered
                            users after creation.
                        </p>
                    </div>

                    <form onSubmit={createOrganization}>
                        <label htmlFor="organization-name">Organization name</label>
                        <div className="org-create-fields">
                            <input
                                id="organization-name"
                                value={organizationName}
                                onChange={(event) => setOrganizationName(event.target.value)}
                                placeholder="e.g. Campaign Operations Group"
                                minLength={2}
                                maxLength={100}
                                required
                            />
                            <button
                                type="submit"
                                className="org-primary-button"
                                disabled={saving}
                            >
                                {saving ? "Creating..." : "Create organization"}
                            </button>
                            <button
                                type="button"
                                className="org-secondary-button"
                                onClick={() => setShowCreateForm(false)}
                            >
                                Cancel
                            </button>
                        </div>
                    </form>
                </section>
            )}

            {organizations.length === 0 ? (
                <section className="org-empty-state">
                    <div className="org-empty-icon">▦</div>
                    <h2>No organizations yet</h2>
                    <p>
                        Organizations provide a shared administrative workspace for
                        campaigns and their teams.
                    </p>
                    <button
                        className="org-primary-button"
                        onClick={() => setShowCreateForm(true)}
                    >
                        Create your first organization
                    </button>
                </section>
            ) : (
                <div className="org-layout">
                    <aside className="org-directory">
                        <div className="org-directory-heading">
                            <div>
                                <span className="org-eyebrow">YOUR WORKSPACES</span>
                                <h2>Organizations</h2>
                            </div>
                            <span className="org-count">{organizations.length}</span>
                        </div>

                        <div className="org-directory-list">
                            {organizations.map((item) => {
                                const role = item.memberships?.[0]?.role ?? "MEMBER";
                                const active = selectedId === item.id;

                                return (
                                    <button
                                        type="button"
                                        key={item.id}
                                        className={`org-directory-item ${active ? "selected" : ""}`}
                                        onClick={() => {
                                            setSelectedId(item.id);
                                            setActiveTab("overview");
                                            setError("");
                                            setNotice("");
                                        }}
                                    >
                                        <span className="org-directory-avatar">
                                            {initials(item.name)}
                                        </span>
                                        <span className="org-directory-copy">
                                            <strong>{item.name}</strong>
                                            <small>{ROLE_LABELS[role]}</small>
                                        </span>
                                        <span className="org-directory-chevron">›</span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="org-directory-footer">
                            <span>Organization access</span>
                            <p>
                                Your organization memberships are independent of your
                                campaign memberships.
                            </p>
                        </div>
                    </aside>

                    <section className="org-workspace">
                        {loadingDetails ? (
                            <div className="org-loading">
                                <span className="org-spinner" />
                                <p>Loading organization workspace...</p>
                            </div>
                        ) : !organization ? (
                            <div className="org-empty-state">
                                <h2>Organization unavailable</h2>
                                <p>We could not load this organization.</p>
                                <button
                                    className="org-secondary-button"
                                    onClick={() => void refreshOrganization()}
                                >
                                    Retry
                                </button>
                            </div>
                        ) : (
                            <>
                                <div className="org-workspace-header">
                                    <div className="org-identity">
                                        <div className="org-large-avatar">
                                            {initials(organization.name)}
                                        </div>
                                        <div>
                                            <div className="org-identity-meta">
                                                <span className="org-eyebrow">ORGANIZATION</span>
                                                <StatusBadge status={organization.status} />
                                            </div>
                                            <h2>{organization.name}</h2>
                                            <p>
                                                Created {formatDate(organization.createdAt)}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="org-current-role">
                                        <span>Your role</span>
                                        <RoleBadge role={currentRole} />
                                    </div>
                                </div>

                                <nav className="org-tabs" aria-label="Organization sections">
                                    {(
                                        [
                                            ["overview", "Overview"],
                                            ["members", "Members"],
                                            ["audit", "Activity history"],
                                        ] as Array<[Tab, string]>
                                    ).map(([tab, label]) => (
                                        <button
                                            type="button"
                                            key={tab}
                                            className={activeTab === tab ? "active" : ""}
                                            onClick={() => setActiveTab(tab)}
                                        >
                                            {label}
                                            {tab === "members" && (
                                                <span>{members.length}</span>
                                            )}
                                        </button>
                                    ))}
                                </nav>

                                {activeTab === "overview" && (
                                    <div className="org-tab-content">
                                        <div className="org-metrics">
                                            <Metric
                                                label="Total members"
                                                value={members.length}
                                                caption={`${activeMembers.length} active`}
                                                icon="♧"
                                            />
                                            <Metric
                                                label="Campaigns"
                                                value={campaignCount}
                                                caption="Linked to this organization"
                                                icon="▣"
                                            />
                                            <Metric
                                                label="Suspended members"
                                                value={suspendedMembers.length}
                                                caption="Memberships currently suspended"
                                                icon="⊘"
                                            />
                                        </div>

                                        <section className="org-content-card">
                                            <div className="org-card-heading">
                                                <div>
                                                    <h3>Organization information</h3>
                                                    <p>Workspace identity and access details.</p>
                                                </div>
                                            </div>

                                            <div className="org-information-grid">
                                                <div>
                                                    <span>Organization name</span>
                                                    <strong>{organization.name}</strong>
                                                </div>
                                                <div>
                                                    <span>Organization identifier</span>
                                                    <strong className="org-mono">{organization.slug}</strong>
                                                </div>
                                                <div>
                                                    <span>Your organization role</span>
                                                    <strong>{ROLE_LABELS[currentRole]}</strong>
                                                </div>
                                                <div>
                                                    <span>Created</span>
                                                    <strong>{formatDate(organization.createdAt)}</strong>
                                                </div>
                                            </div>
                                        </section>

                                        <section className="org-content-card">
                                            <div className="org-card-heading">
                                                <div>
                                                    <h3>Campaigns</h3>
                                                    <p>
                                                        Campaigns associated with this organization.
                                                    </p>
                                                </div>
                                            </div>

                                            {organization.campaigns?.length ? (
                                                <div className="org-campaign-list">
                                                    {organization.campaigns.map((campaign) => (
                                                        <div className="org-campaign-row" key={campaign.id}>
                                                            <div className="org-campaign-icon">▣</div>
                                                            <div className="org-campaign-copy">
                                                                <strong>{campaign.name}</strong>
                                                                <span>
                                                                    {formatLabel(campaign.positionType)}
                                                                    {campaign.electionYear
                                                                        ? ` · ${campaign.electionYear}`
                                                                        : ""}
                                                                </span>
                                                            </div>
                                                            <div className="org-campaign-stats">
                                                                <span>
                                                                    {campaign._count?.personnel ?? 0} personnel
                                                                </span>
                                                                <span>
                                                                    {campaign._count?.activities ?? 0} activities
                                                                </span>
                                                            </div>
                                                            <StatusBadge status={campaign.status} />
                                                        </div>
                                                    ))}
                                                </div>
                                            ) : (
                                                <div className="org-inline-empty">
                                                    <strong>No campaigns linked yet</strong>
                                                    <p>
                                                        Campaigns created under this organization will
                                                        appear here.
                                                    </p>
                                                </div>
                                            )}
                                        </section>

                                        <section className="org-permission-note">
                                            <span>ⓘ</span>
                                            <div>
                                                <strong>Organization access is not campaign access</strong>
                                                <p>
                                                    Being a member of this organization does not
                                                    automatically grant access to its campaigns. Campaign
                                                    membership and campaign roles are managed separately.
                                                </p>
                                            </div>
                                        </section>
                                    </div>
                                )}

                                {activeTab === "members" && (
                                    <div className="org-tab-content">
                                        <div className="org-members-toolbar">
                                            <div>
                                                <h3>Organization members</h3>
                                                <p>
                                                    {activeMembers.length} active · {suspendedMembers.length} suspended
                                                </p>
                                            </div>

                                            {canManageMembers && (
                                                <button
                                                    className="org-primary-button"
                                                    onClick={() => setShowAddMember((value) => !value)}
                                                >
                                                    ＋ Add existing user
                                                </button>
                                            )}
                                        </div>

                                        {showAddMember && canManageMembers && (
                                            <form className="org-add-member-form" onSubmit={addMember}>
                                                <div>
                                                    <label htmlFor="member-email">Registered user's email</label>
                                                    <input
                                                        id="member-email"
                                                        type="email"
                                                        required
                                                        value={memberEmail}
                                                        onChange={(event) => setMemberEmail(event.target.value)}
                                                        placeholder="person@example.com"
                                                    />
                                                </div>

                                                <div>
                                                    <label htmlFor="member-role">Organization role</label>
                                                    <select
                                                        id="member-role"
                                                        value={memberRole}
                                                        onChange={(event) =>
                                                            setMemberRole(event.target.value as OrganizationRole)
                                                        }
                                                    >
                                                        <option value="MEMBER">Member</option>
                                                        {isOwner && (
                                                            <option value="ADMIN">Administrator</option>
                                                        )}
                                                    </select>
                                                </div>

                                                <div className="org-add-member-actions">
                                                    <button
                                                        className="org-primary-button"
                                                        type="submit"
                                                        disabled={saving}
                                                    >
                                                        {saving ? "Adding..." : "Add member"}
                                                    </button>
                                                    <button
                                                        className="org-secondary-button"
                                                        type="button"
                                                        onClick={() => setShowAddMember(false)}
                                                    >
                                                        Cancel
                                                    </button>
                                                </div>

                                                <p className="org-form-hint">
                                                    Only existing, active user accounts can be added.
                                                    This action does not grant campaign access.
                                                </p>
                                            </form>
                                        )}

                                        <div className="org-member-search">
                                            <span>⌕</span>
                                            <input
                                                type="search"
                                                placeholder="Search members by name, email or role..."
                                                value={memberSearch}
                                                onChange={(event) => setMemberSearch(event.target.value)}
                                            />
                                        </div>

                                        <div className="org-member-table-wrap">
                                            <table className="org-member-table">
                                                <thead>
                                                    <tr>
                                                        <th>Member</th>
                                                        <th>Organization role</th>
                                                        <th>Membership status</th>
                                                        <th>Joined</th>
                                                        {canManageMembers && <th>Actions</th>}
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {filteredMembers.map((member) => {
                                                        const isSelf = member.user.id === user?.id;
                                                        const isTargetOwner = member.role === "OWNER";
                                                        const canManageTarget =
                                                            canManageMembers &&
                                                            !isSelf &&
                                                            !isTargetOwner &&
                                                            (isOwner || member.role === "MEMBER");

                                                        return (
                                                            <tr key={member.id}>
                                                                <td>
                                                                    <div className="org-member-identity">
                                                                        <span className="org-member-avatar">
                                                                            {initials(member.user.name)}
                                                                        </span>
                                                                        <span>
                                                                            <strong>{member.user.name}</strong>
                                                                            <small>{member.user.email}</small>
                                                                        </span>
                                                                    </div>
                                                                </td>
                                                                <td>
                                                                    <RoleBadge role={member.role} />
                                                                </td>
                                                                <td>
                                                                    <StatusBadge status={member.status} />
                                                                </td>
                                                                <td className="org-date-cell">
                                                                    {formatDate(member.createdAt)}
                                                                </td>

                                                                {canManageMembers && (
                                                                    <td>
                                                                        {canManageTarget ? (
                                                                            <div className="org-member-actions">
                                                                                <details className="org-action-menu">
                                                                                    <summary>Manage</summary>
                                                                                    <div>
                                                                                        {isOwner && (
                                                                                            <>
                                                                                                {member.role === "MEMBER" && (
                                                                                                    <button
                                                                                                        disabled={busyMemberId === member.id}
                                                                                                        onClick={() =>
                                                                                                            void updateMemberRole(member, "ADMIN")
                                                                                                        }
                                                                                                    >
                                                                                                        Make administrator
                                                                                                    </button>
                                                                                                )}
                                                                                                {member.role === "ADMIN" && (
                                                                                                    <button
                                                                                                        disabled={busyMemberId === member.id}
                                                                                                        onClick={() =>
                                                                                                            void updateMemberRole(member, "MEMBER")
                                                                                                        }
                                                                                                    >
                                                                                                        Change to member
                                                                                                    </button>
                                                                                                )}
                                                                                                {member.status === "ACTIVE" && (
                                                                                                    <button
                                                                                                        disabled={busyMemberId === member.id}
                                                                                                        onClick={() =>
                                                                                                            void transferOwnership(member)
                                                                                                        }
                                                                                                    >
                                                                                                        Transfer ownership
                                                                                                    </button>
                                                                                                )}
                                                                                            </>
                                                                                        )}

                                                                                        {member.status === "ACTIVE" ? (
                                                                                            <button
                                                                                                disabled={busyMemberId === member.id}
                                                                                                onClick={() =>
                                                                                                    void changeMemberStatus(member, "suspend")
                                                                                                }
                                                                                            >
                                                                                                Suspend membership
                                                                                            </button>
                                                                                        ) : member.status === "SUSPENDED" ? (
                                                                                            <button
                                                                                                disabled={busyMemberId === member.id}
                                                                                                onClick={() =>
                                                                                                    void changeMemberStatus(member, "reactivate")
                                                                                                }
                                                                                            >
                                                                                                Reactivate membership
                                                                                            </button>
                                                                                        ) : null}

                                                                                        <button
                                                                                            className="danger"
                                                                                            disabled={busyMemberId === member.id}
                                                                                            onClick={() => void removeMember(member)}
                                                                                        >
                                                                                            Remove member
                                                                                        </button>
                                                                                    </div>
                                                                                </details>
                                                                            </div>
                                                                        ) : (
                                                                            <span className="org-no-actions">
                                                                                {isSelf ? "You" : isTargetOwner ? "Owner" : "—"}
                                                                            </span>
                                                                        )}
                                                                    </td>
                                                                )}
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>

                                            {filteredMembers.length === 0 && (
                                                <div className="org-inline-empty">
                                                    <strong>No matching members</strong>
                                                    <p>Try a different name, email or role.</p>
                                                </div>
                                            )}
                                        </div>

                                        <p className="org-member-footnote">
                                            Administrators can manage ordinary members only.
                                            Only the owner can appoint administrators or transfer ownership.
                                        </p>
                                    </div>
                                )}

                                {activeTab === "audit" && (
                                    <div className="org-tab-content">
                                        <div className="org-card-heading org-audit-heading">
                                            <div>
                                                <h3>Organization activity history</h3>
                                                <p>
                                                    Recent administrative events recorded for this organization.
                                                </p>
                                            </div>
                                            <span className="org-count">{auditEvents.length}</span>
                                        </div>

                                        {auditEvents.length > 0 ? (
                                            <div className="org-audit-list">
                                                {auditEvents.map((event) => (
                                                    <article className="org-audit-item" key={event.id}>
                                                        <span className="org-audit-marker">•</span>
                                                        <div className="org-audit-main">
                                                            <strong>{formatLabel(event.action)}</strong>
                                                            <p>
                                                                {event.actorUser?.name ||
                                                                    event.actorUser?.email ||
                                                                    "System"}{" "}
                                                                · {formatLabel(event.entityType)}
                                                            </p>

                                                            {Boolean(event.before || event.after) && (
                                                                <details className="org-audit-details">
                                                                    <summary>View event details</summary>
                                                                    <pre>
                                                                        {JSON.stringify(
                                                                            {
                                                                                before: event.before,
                                                                                after: event.after,
                                                                            },
                                                                            null,
                                                                            2
                                                                        )}
                                                                    </pre>
                                                                </details>
                                                            )}
                                                        </div>
                                                        <time>{formatDate(event.createdAt)}</time>
                                                    </article>
                                                ))}
                                            </div>
                                        ) : (
                                            <div className="org-inline-empty">
                                                <strong>No activity recorded yet</strong>
                                                <p>Organization events will appear here as changes occur.</p>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </>
                        )}
                    </section>
                </div>
            )}
        </div>
    );
}
