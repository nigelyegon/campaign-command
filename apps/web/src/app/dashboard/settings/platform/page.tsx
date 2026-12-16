
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api-client";
import "./platform-users.css";

type PlatformRole = "USER" | "GEOGRAPHY_ADMIN" | "SUPER_ADMIN";

type ProfileResponse = {
  platformRole?: PlatformRole;
};

type PlatformUser = {
  id: string;
  email: string;
  name: string | null;
  isActive: boolean;
  platformRole: PlatformRole;
  emailVerifiedAt: string | null;
  createdAt: string;
  campaignCount: number;
};

type UsersResponse = {
  data: PlatformUser[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
};

const ROLE_OPTIONS: { value: PlatformRole; label: string }[] = [
  { value: "USER", label: "User" },
  { value: "GEOGRAPHY_ADMIN", label: "Geography Admin" },
  { value: "SUPER_ADMIN", label: "Super Admin" },
];

function formatDate(value: string | null) {
  if (!value) return "Not verified";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Unknown";

  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

function roleLabel(role: PlatformRole) {
  return ROLE_OPTIONS.find((option) => option.value === role)?.label ?? role;
}

function getInitials(name: string | null, email: string) {
  const source = name?.trim() || email;

  return source
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
}

export default function PlatformUsersPage() {
  const [isAuthorised, setIsAuthorised] = useState(false);
  const [checkingAccess, setCheckingAccess] = useState(true);

  const [users, setUsers] = useState<PlatformUser[]>([]);
  const [loading, setLoading] = useState(false);

  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");

  const [page, setPage] = useState(1);
  const pageSize = 20;

  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [pendingRoles, setPendingRoles] = useState<
    Record<string, PlatformRole>
  >({});

  const [savingUserId, setSavingUserId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setPageError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: String(pageSize),
      });

      if (search.trim()) params.set("search", search.trim());
      if (roleFilter) params.set("role", roleFilter);

      const response = await apiClient(
        `/settings/platform/users?${params.toString()}`,
      );

      if (!response.ok) {
        const errorBody = await response.json().catch(() => null);

        throw new Error(
          errorBody?.message || "Unable to load platform users.",
        );
      }

      const result: UsersResponse = await response.json();

      setUsers(result.data ?? []);
      setTotal(result.meta?.total ?? 0);
      setTotalPages(Math.max(1, result.meta?.totalPages ?? 1));
      setPendingRoles({});
    } catch (error) {
      setPageError(
        error instanceof Error
          ? error.message
          : "An unexpected error occurred while loading users.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, pageSize, search, roleFilter]);

  useEffect(() => {
    let cancelled = false;

    async function checkAccess() {
      setCheckingAccess(true);

      try {
        const response = await apiClient("/profile/me");

        if (!response.ok) {
          throw new Error("Unable to verify platform access.");
        }

        const profile: ProfileResponse = await response.json();

        if (!cancelled) {
          setIsAuthorised(profile.platformRole === "SUPER_ADMIN");
        }
      } catch {
        if (!cancelled) {
          setIsAuthorised(false);
        }
      } finally {
        if (!cancelled) {
          setCheckingAccess(false);
        }
      }
    }

    void checkAccess();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (isAuthorised) {
      void loadUsers();
    }
  }, [isAuthorised, loadUsers]);

  function applyFilters() {
    setPage(1);
    setSearch(searchInput.trim());
  }

  async function updateRole(user: PlatformUser) {
    const nextRole = pendingRoles[user.id];

    if (!nextRole || nextRole === user.platformRole) return;

    const confirmed = window.confirm(
      `Change ${user.name || user.email}'s platform role from ${roleLabel(
        user.platformRole,
      )} to ${roleLabel(nextRole)}?`,
    );

    if (!confirmed) return;

    setSavingUserId(user.id);
    setPageError("");
    setNotice("");

    try {
      const response = await apiClient(
        `/settings/platform/users/${user.id}/platform-role`,
        {
          method: "PATCH",
          body: JSON.stringify({ platformRole: nextRole }),
        },
      );

      if (!response.ok) {
        const errorBody = await response.json().catch(() => null);

        throw new Error(
          errorBody?.message || "Unable to update this user's role.",
        );
      }

      setNotice(
        `Platform role updated for ${user.name || user.email}.`,
      );

      await loadUsers();
    } catch (error) {
      setPageError(
        error instanceof Error
          ? error.message
          : "An unexpected error occurred while updating the role.",
      );
    } finally {
      setSavingUserId(null);
    }
  }

  if (checkingAccess) {
    return (
      <div className="platform-users-page">
        <div className="platform-users-container">
          <div className="platform-users-loading">
            Verifying platform administration access...
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthorised) {
    return (
      <div className="platform-users-page">
        <div className="platform-users-container">
          <div className="platform-access-denied">
            <h1>Access restricted</h1>

            <p>
              Platform user administration is available only to platform
              super administrators.
            </p>

            <Link
              href="/dashboard/settings"
              className="platform-button platform-button--primary"
            >
              Return to Settings
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <main className="platform-users-page">
      <div className="platform-users-container">
        {/* Page header */}
        <header className="platform-users-header">
          <div>
            <p className="platform-users-eyebrow">
              Platform administration
            </p>

            <h1 className="platform-users-title">
              Platform users
            </h1>

            <p className="platform-users-description">
              Manage platform accounts, review access levels and control
              platform-wide administrative privileges.
            </p>
          </div>

          <Link
            href="/dashboard/settings"
            className="platform-users-back"
          >
            <span aria-hidden="true">←</span>
            Back to Settings
          </Link>
        </header>

        {/* Feedback */}
        {pageError && (
          <div
            role="alert"
            className="platform-users-alert platform-users-alert--error"
          >
            <span aria-hidden="true">!</span>
            <span>{pageError}</span>
          </div>
        )}

        {notice && (
          <div
            role="status"
            className="platform-users-alert platform-users-alert--success"
          >
            <span aria-hidden="true">✓</span>
            <span>{notice}</span>
          </div>
        )}

        {/* Summary */}
        <section className="platform-users-summary">
          <article className="platform-summary-card">
            <p className="platform-summary-label">
              Platform accounts
            </p>

            <p className="platform-summary-value">
              {total.toLocaleString("en-KE")}
            </p>

            <p className="platform-summary-note">
              Accounts matching the current filters
            </p>
          </article>

          <article className="platform-summary-card">
            <p className="platform-summary-label">
              Current page
            </p>

            <p className="platform-summary-value">
              {page}
              <span
                style={{
                  fontSize: "16px",
                  color: "var(--cc-muted)",
                  fontWeight: 500,
                }}
              >
                {" "} / {totalPages}
              </span>
            </p>

            <p className="platform-summary-note">
              {pageSize} accounts per page
            </p>
          </article>
        </section>

        {/* Users directory */}
        <section className="platform-users-panel">
          <div className="platform-users-panel-header">
            <div>
              <h2 className="platform-users-panel-title">
                User directory
              </h2>

              <p className="platform-users-panel-description">
                Search accounts and manage their platform access.
              </p>
            </div>
          </div>

          {/* Filters */}
          <div className="platform-users-filters">
            <div className="platform-field">
              <label
                htmlFor="user-search"
                className="platform-field-label"
              >
                Search users
              </label>

              <input
                id="user-search"
                type="search"
                value={searchInput}
                onChange={(event) =>
                  setSearchInput(event.target.value)
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") applyFilters();
                }}
                placeholder="Search by name or email..."
                className="platform-input"
              />
            </div>

            <div className="platform-field">
              <label
                htmlFor="role-filter"
                className="platform-field-label"
              >
                Platform role
              </label>

              <select
                id="role-filter"
                value={roleFilter}
                onChange={(event) => {
                  setRoleFilter(event.target.value);
                  setPage(1);
                }}
                className="platform-select"
              >
                <option value="">All roles</option>

                {ROLE_OPTIONS.map((role) => (
                  <option key={role.value} value={role.value}>
                    {role.label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={applyFilters}
              className="platform-button platform-button--primary"
            >
              Search users
            </button>
          </div>

          {/* Table */}
          <div className="platform-users-table-wrapper">
            <table className="platform-users-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Platform role</th>
                  <th>Status</th>
                  <th>Campaigns</th>
                  <th>Joined</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>

              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6}>
                      <div className="platform-users-loading">
                        Loading platform users...
                      </div>
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <div className="platform-users-empty">
                        <div className="platform-users-empty-icon">
                          <span aria-hidden="true">⌕</span>
                        </div>

                        <h3 className="platform-users-empty-title">
                          No users found
                        </h3>

                        <p className="platform-users-empty-description">
                          Try adjusting your search or role filter.
                        </p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  users.map((user) => {
                    const selectedRole =
                      pendingRoles[user.id] ?? user.platformRole;

                    const hasRoleChange =
                      selectedRole !== user.platformRole;

                    return (
                      <tr key={user.id}>
                        <td>
                          <div className="platform-user-identity">
                            <div className="platform-user-avatar">
                              {getInitials(user.name, user.email)}
                            </div>

                            <div className="platform-user-details">
                              <p className="platform-user-name">
                                {user.name || "Unnamed user"}
                              </p>

                              <p className="platform-user-email">
                                {user.email}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td>
                          <select
                            aria-label={`Platform role for ${user.email}`}
                            value={selectedRole}
                            disabled={savingUserId === user.id}
                            onChange={(event) =>
                              setPendingRoles((current) => ({
                                ...current,
                                [user.id]: event.target.value as PlatformRole,
                              }))
                            }
                            className="platform-role-select"
                          >
                            {ROLE_OPTIONS.map((role) => (
                              <option
                                key={role.value}
                                value={role.value}
                              >
                                {role.label}
                              </option>
                            ))}
                          </select>
                        </td>

                        <td>
                          <span
                            className={`platform-status ${
                              user.isActive
                                ? "platform-status--active"
                                : "platform-status--inactive"
                            }`}
                          >
                            {user.isActive ? "Active" : "Inactive"}
                          </span>
                        </td>

                        <td>
                          {user.campaignCount.toLocaleString("en-KE")}
                        </td>

                        <td>{formatDate(user.createdAt)}</td>

                        <td>
                          <div className="platform-users-action">
                            <button
                              type="button"
                              disabled={
                                !hasRoleChange ||
                                savingUserId === user.id
                              }
                              onClick={() => void updateRole(user)}
                              className="platform-save-button"
                            >
                              {savingUserId === user.id
                                ? "Saving..."
                                : "Save role"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <footer className="platform-users-pagination">
            <p className="platform-users-pagination-info">
              Showing{" "}
              {users.length ? (page - 1) * pageSize + 1 : 0}
              {"–"}
              {(page - 1) * pageSize + users.length} of {total} users
            </p>

            <div className="platform-users-pagination-controls">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() =>
                  setPage((current) => Math.max(1, current - 1))
                }
                className="platform-button platform-button--secondary"
              >
                Previous
              </button>

              <span className="platform-users-page-number">
                Page {page} of {totalPages}
              </span>

              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() =>
                  setPage((current) =>
                    Math.min(totalPages, current + 1),
                  )
                }
                className="platform-button platform-button--secondary"
              >
                Next
              </button>
            </div>
          </footer>
        </section>
      </div>
    </main>
  );
}
