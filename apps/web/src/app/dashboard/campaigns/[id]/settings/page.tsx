
"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiClient } from "@/lib/api-client";

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

type CampaignPermissionsResponse = {
    campaignId: string;
    permissions: string[];
};

type CampaignRole = {
    id: string;
    key: string;
    name: string;
    description?: string | null;
    isSystem: boolean;
    isActive: boolean;
    permissionCount: number;
    permissionsByModule: Record<string, string[]>;
};

type CampaignMember = {
    membershipId: string;
    status: string;
    joinedAt: string;
    user: {
        id: string;
        email: string;
        name: string | null;
        platformRole: string;
        isActive: boolean;
    };
    roles: {
        id: string;
        key: string;
        name: string;
    }[];
};

type PaginatedMembers = {
    data: CampaignMember[];
    meta: {
        page: number;
        pageSize: number;
        total: number;
        totalPages: number;
    };
};

type SelectedRoles = Record<string, string[]>;

/* -------------------------------------------------------------------------- */
/* Constants                                                                  */
/* -------------------------------------------------------------------------- */

const PERMISSIONS = {
    viewRoles: "access.roles.view",
    manageRoles: "access.roles.manage",
    viewMembers: "access.memberships.view",
    assignRoles: "access.roles.assign",
} as const;

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

async function getErrorMessage(
    response: Response,
    fallback: string,
): Promise<string> {
    try {
        const body = await response.json();

        if (typeof body?.message === "string") {
            return body.message;
        }

        if (Array.isArray(body?.message)) {
            return body.message.join(", ");
        }
    } catch {
        // Response did not contain JSON.
    }

    return fallback;
}

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

export default function CampaignSettingsPage() {
    const params = useParams<{ id: string }>();
    const campaignId = params?.id ?? "";

    /* Permissions */
    const [permissions, setPermissions] = useState<Set<string>>(
        () => new Set(),
    );

    /* Campaign data */
    const [roles, setRoles] = useState<CampaignRole[]>([]);
    const [members, setMembers] = useState<CampaignMember[]>([]);
    const [meta, setMeta] = useState<PaginatedMembers["meta"] | null>(null);

    /* Role assignments */
    const [selectedRoles, setSelectedRoles] = useState<SelectedRoles>({});
    const [savingUserId, setSavingUserId] = useState<string | null>(null);

    /* UI state */
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    /* ---------------------------------------------------------------------- */
    /* Permission checks                                                      */
    /* ---------------------------------------------------------------------- */

    const canViewRoles = permissions.has(PERMISSIONS.viewRoles);
    const canManageRoles = permissions.has(PERMISSIONS.manageRoles);
    const canViewMembers = permissions.has(PERMISSIONS.viewMembers);
    const canAssignRoles = permissions.has(PERMISSIONS.assignRoles);

    const hasSettingsAccess =
        canViewRoles || canViewMembers || canAssignRoles;

    /* ---------------------------------------------------------------------- */
    /* Load campaign settings                                                 */
    /* ---------------------------------------------------------------------- */

    const loadSettings = useCallback(async () => {
        if (!campaignId) {
            setLoading(false);
            setError("Campaign ID is missing.");
            return;
        }

        setLoading(true);
        setError("");
        setSuccess("");

        try {
            /*
             * 1. Load campaign permissions.
             *
             * The API returns a Response object. Parse its JSON body
             * separately before accessing the permissions array.
             */

            const permissionResponse = await apiClient(
                `/campaigns/${campaignId}/permissions`,
            );

            if (!permissionResponse.ok) {
                throw new Error(
                    await getErrorMessage(
                        permissionResponse,
                        "Unable to load campaign permissions.",
                    ),
                );
            }

            const permissionBody: CampaignPermissionsResponse =
                await permissionResponse.json();

            if (
                !permissionBody ||
                !Array.isArray(permissionBody.permissions)
            ) {
                throw new Error(
                    "The campaign permissions response has an invalid format.",
                );
            }

            const permissionSet = new Set<string>(
                permissionBody.permissions,
            );

            /*
             * IMPORTANT:
             * Store permissions in React state.
             * Without this, all permission checks remain false.
             */

            setPermissions(permissionSet);

            /*
             * 2. Fetch only the resources the current user is allowed
             *    to view.
             */

            const rolesPromise: Promise<Response | null> =
                permissionSet.has(PERMISSIONS.viewRoles)
                    ? apiClient(
                        `/settings/campaigns/${campaignId}/roles`,
                    )
                    : Promise.resolve(null);

            const membersPromise: Promise<Response | null> =
                permissionSet.has(PERMISSIONS.viewMembers)
                    ? apiClient(
                        `/settings/campaigns/${campaignId}/users?page=1&pageSize=20`,
                    )
                    : Promise.resolve(null);

            const [rolesResponse, membersResponse] = await Promise.all([
                rolesPromise,
                membersPromise,
            ]);

            /*
             * 3. Process roles.
             */

            if (rolesResponse) {
                if (!rolesResponse.ok) {
                    throw new Error(
                        await getErrorMessage(
                            rolesResponse,
                            "Unable to load campaign roles.",
                        ),
                    );
                }

                const rolesBody: CampaignRole[] =
                    await rolesResponse.json();

                setRoles(Array.isArray(rolesBody) ? rolesBody : []);
            } else {
                setRoles([]);
            }

            /*
             * 4. Process campaign members.
             */

            if (membersResponse) {
                if (!membersResponse.ok) {
                    throw new Error(
                        await getErrorMessage(
                            membersResponse,
                            "Unable to load campaign members.",
                        ),
                    );
                }

                const membersBody: PaginatedMembers =
                    await membersResponse.json();

                const memberList = Array.isArray(membersBody.data)
                    ? membersBody.data
                    : [];

                setMembers(memberList);
                setMeta(membersBody.meta ?? null);

                /*
                 * Initialize selected roles from the assignments
                 * returned by the API.
                 */

                const assignments: SelectedRoles = {};

                for (const member of memberList) {
                    assignments[member.user.id] = member.roles.map(
                        (role) => role.id,
                    );
                }

                setSelectedRoles(assignments);
            } else {
                setMembers([]);
                setMeta(null);
                setSelectedRoles({});
            }
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Something went wrong while loading campaign settings.",
            );

            setPermissions(new Set());
            setRoles([]);
            setMembers([]);
            setMeta(null);
            setSelectedRoles({});
        } finally {
            setLoading(false);
        }
    }, [campaignId]);

    useEffect(() => {
        void loadSettings();
    }, [loadSettings]);

    /* ---------------------------------------------------------------------- */
    /* Role selection                                                         */
    /* ---------------------------------------------------------------------- */

    const toggleRole = useCallback(
        (userId: string, roleId: string) => {
            setSelectedRoles((current) => {
                const existing = current[userId] ?? [];

                const updated = existing.includes(roleId)
                    ? existing.filter((id) => id !== roleId)
                    : [...existing, roleId];

                return {
                    ...current,
                    [userId]: updated,
                };
            });

            setSuccess("");
        },
        [],
    );

    /* ---------------------------------------------------------------------- */
    /* Save role assignments                                                  */
    /* ---------------------------------------------------------------------- */

    const saveRoles = useCallback(
        async (userId: string) => {
            if (!canAssignRoles || savingUserId) {
                return;
            }

            setSavingUserId(userId);
            setError("");
            setSuccess("");

            try {
                const response = await apiClient(
                    `/settings/campaigns/${campaignId}/users/${userId}/roles`,
                    {
                        method: "PUT",
                        headers: {
                            "Content-Type": "application/json",
                        },
                        body: JSON.stringify({
                            roleIds: selectedRoles[userId] ?? [],
                        }),
                    },
                );

                if (!response.ok) {
                    throw new Error(
                        await getErrorMessage(
                            response,
                            "Unable to update this member's roles.",
                        ),
                    );
                }

                setSuccess("Member roles updated successfully.");

                /*
                 * Reload the server state so the displayed assignments
                 * always reflect the saved data.
                 */

                await loadSettings();
            } catch (err) {
                setError(
                    err instanceof Error
                        ? err.message
                        : "Unable to update member roles.",
                );
            } finally {
                setSavingUserId(null);
            }
        },
        [
            campaignId,
            canAssignRoles,
            loadSettings,
            savingUserId,
            selectedRoles,
        ],
    );

    /* ---------------------------------------------------------------------- */
    /* Loading state                                                           */
    /* ---------------------------------------------------------------------- */

    if (loading) {
        return (
            <div className="settings-page">
                <header className="page-header">
                    <div>
                        <p className="page-eyebrow">
                            CAMPAIGN CONFIGURATION
                        </p>
                        <h1>Campaign Settings</h1>
                        <p className="page-description">
                            Loading campaign settings...
                        </p>
                    </div>
                </header>
            </div>
        );
    }

    /* ---------------------------------------------------------------------- */
    /* Render                                                                  */
    /* ---------------------------------------------------------------------- */

    return (
        <div className="settings-page">
            <header className="page-header">
                <div>
                    <p className="page-eyebrow">
                        CAMPAIGN CONFIGURATION
                    </p>

                    <h1>Campaign Settings</h1>

                    <p className="page-description">
                        Manage campaign access, roles and member permissions.
                    </p>
                </div>

                <button
                    type="button"
                    className="settings-button"
                    onClick={() => void loadSettings()}
                    disabled={loading}
                >
                    Refresh
                </button>
            </header>

            {/* Feedback messages */}

            {error && (
                <div
                    className="settings-alert settings-alert-error"
                    role="alert"
                >
                    {error}
                </div>
            )}

            {success && (
                <div
                    className="settings-alert settings-alert-success"
                    role="status"
                >
                    {success}
                </div>
            )}

            {/* Permission denied */}

            {!error && !hasSettingsAccess && (
                <section className="settings-section">
                    <h2>Access restricted</h2>
                    <p>
                        You do not have permission to view or manage this
                        campaign's settings.
                    </p>
                </section>
            )}

            {/* Campaign roles */}

            {canViewRoles && (
                <section className="settings-section">
                    <div className="settings-section-header">
                        <div>
                            <h2>Campaign Roles</h2>
                            <p>
                                Roles define what campaign members can
                                access and manage.
                            </p>
                        </div>
                    </div>

                    {roles.length === 0 ? (
                        <p>No campaign roles are currently available.</p>
                    ) : (
                        <div className="settings-grid">
                            {roles.map((role) => (
                                <article
                                    className="settings-card"
                                    key={role.id}
                                >
                                    <div className="settings-card-header">
                                        <h3>{role.name}</h3>

                                        <span className="settings-status">
                                            {role.isActive
                                                ? "Active"
                                                : "Inactive"}
                                        </span>
                                    </div>

                                    {role.description && (
                                        <p>{role.description}</p>
                                    )}

                                    <div className="settings-card-meta">
                                        <span>
                                            {role.permissionCount} permissions
                                        </span>

                                        {role.isSystem && (
                                            <span>System role</span>
                                        )}
                                    </div>
                                </article>
                            ))}
                        </div>
                    )}

                    {canManageRoles && (
                        <p className="settings-card-meta">
                            You have permission to manage campaign roles.
                            Role creation and editing controls are not yet
                            implemented on this page.
                        </p>
                    )}
                </section>
            )}

            {/* Campaign members */}

            {canViewMembers && (
                <section className="settings-section">
                    <div className="settings-section-header">
                        <div>
                            <h2>Campaign Members</h2>
                            <p>
                                Review campaign membership and manage
                                assigned roles.
                            </p>
                        </div>

                        {meta && (
                            <span className="settings-card-meta">
                                {meta.total} members
                            </span>
                        )}
                    </div>

                    {members.length === 0 ? (
                        <p>No campaign members found.</p>
                    ) : (
                        <div className="settings-table-wrapper">
                            <table className="settings-table">
                                <thead>
                                    <tr>
                                        <th>Member</th>
                                        <th>Status</th>
                                        <th>Assigned roles</th>

                                        {canAssignRoles && (
                                            <th>Manage roles</th>
                                        )}
                                    </tr>
                                </thead>

                                <tbody>
                                    {members.map((member) => {
                                        const userId = member.user.id;

                                        const assignedRoleIds =
                                            selectedRoles[userId] ?? [];

                                        const assignedRoleNames =
                                            member.roles.map(
                                                (role) => role.name,
                                            );

                                        const isSaving =
                                            savingUserId === userId;

                                        return (
                                            <tr key={member.membershipId}>
                                                <td>
                                                    <strong>
                                                        {member.user.name ||
                                                            member.user.email}
                                                    </strong>

                                                    <small>
                                                        {member.user.email}
                                                    </small>
                                                </td>

                                                <td>
                                                    <span className="settings-status">
                                                        {member.status}
                                                    </span>
                                                </td>

                                                <td>
                                                    {assignedRoleNames.length >
                                                    0
                                                        ? assignedRoleNames.join(
                                                            ", ",
                                                        )
                                                        : "No roles assigned"}
                                                </td>

                                                {canAssignRoles && (
                                                    <td>
                                                        <details className="settings-role-editor">
                                                            <summary>
                                                                Edit roles
                                                            </summary>

                                                            <div className="settings-role-options">
                                                                {roles
                                                                    .filter(
                                                                        (role) =>
                                                                            role.isActive,
                                                                    )
                                                                    .map(
                                                                        (
                                                                            role,
                                                                        ) => (
                                                                            <label
                                                                                key={
                                                                                    role.id
                                                                                }
                                                                            >
                                                                                <input
                                                                                    type="checkbox"
                                                                                    checked={assignedRoleIds.includes(
                                                                                        role.id,
                                                                                    )}
                                                                                    disabled={
                                                                                        isSaving
                                                                                    }
                                                                                    onChange={() =>
                                                                                        toggleRole(
                                                                                            userId,
                                                                                            role.id,
                                                                                        )
                                                                                    }
                                                                                />

                                                                                <span>
                                                                                    {
                                                                                        role.name
                                                                                    }
                                                                                </span>
                                                                            </label>
                                                                        ),
                                                                    )}
                                                            </div>

                                                            <button
                                                                type="button"
                                                                className="settings-button"
                                                                disabled={
                                                                    isSaving
                                                                }
                                                                onClick={() =>
                                                                    void saveRoles(
                                                                        userId,
                                                                    )
                                                                }
                                                            >
                                                                {isSaving
                                                                    ? "Saving..."
                                                                    : "Save roles"}
                                                            </button>
                                                        </details>
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {meta && meta.totalPages > 1 && (
                        <p className="settings-card-meta">
                            Showing page {meta.page} of {meta.totalPages}.
                            Pagination controls will be added in a subsequent
                            implementation.
                        </p>
                    )}
                </section>
            )}
        </div>
    );
}
