
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";

import { CampaignSelector } from "@/components/personnel/campaign-selector";
import { PersonnelEmptyState } from "@/components/personnel/personnel-empty-state";
import { PersonnelFilters } from "@/components/personnel/personnel-filters";
import { PersonnelForm } from "@/components/personnel/personnel-form";
import { PersonnelPagination } from "@/components/personnel/personnel-pagination";
import { PersonnelSummary } from "@/components/personnel/personnel-summary";
import { PersonnelTable } from "@/components/personnel/personnel-table";

import type {
  Campaign,
  CampaignPermissionsResponse,
  Personnel,
  PersonnelFilters as PersonnelFiltersType,
  PersonnelFormValues,
  PersonnelResponse,
  Team,
  TeamResponse,
  Ward,
} from "@/components/personnel/types";

import { EMPTY_PAGINATION } from "@/components/personnel/types";

type CampaignDetail = Campaign;

const INITIAL_FILTERS: PersonnelFiltersType = {
  search: "",
  status: "ALL",
  wardId: "",
  teamId: "",
};

const PAGE_SIZE = 25;

function getErrorMessage(
  body: { message?: string | string[] },
  fallback: string,
): string {
  if (Array.isArray(body.message)) {
    return body.message.join(", ");
  }

  return body.message || fallback;
}

async function responseError(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const body = await response.json();
    return getErrorMessage(body, fallback);
  } catch {
    return fallback;
  }
}

function getMessage(
  error: unknown,
  fallback: string,
): string {
  return error instanceof Error ? error.message : fallback;
}

export default function PersonnelPage() {
  const { user, isLoading: authLoading } = useAuth();

  // --------------------------------------------------
  // Campaign state
  // --------------------------------------------------

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [campaignId, setCampaignId] = useState("");
  const [campaign, setCampaign] = useState<CampaignDetail | null>(null);

  // --------------------------------------------------
  // Personnel and geography state
  // --------------------------------------------------

  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [pagination, setPagination] = useState(EMPTY_PAGINATION);

  // --------------------------------------------------
  // Team and permission state
  // --------------------------------------------------

  const [teams, setTeams] = useState<Team[]>([]);
  const [canViewTeams, setCanViewTeams] = useState(false);
  const [canManageTeams, setCanManageTeams] = useState(false);
  const [loadingTeams, setLoadingTeams] = useState(false);

  // --------------------------------------------------
  // Loading and feedback state
  // --------------------------------------------------

  const [loadingCampaigns, setLoadingCampaigns] = useState(true);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // --------------------------------------------------
  // Register controls
  // --------------------------------------------------

  const [filters, setFilters] =
    useState<PersonnelFiltersType>(INITIAL_FILTERS);

  const [page, setPage] = useState(1);
  const [showDeleted, setShowDeleted] = useState(false);

  // --------------------------------------------------
  // Personnel form state
  // --------------------------------------------------

  const [showForm, setShowForm] = useState(false);
  const [editingPersonnel, setEditingPersonnel] =
    useState<Personnel | null>(null);

  const [formError, setFormError] = useState("");

  // --------------------------------------------------
  // Form controls
  // --------------------------------------------------

  const resetForm = useCallback(() => {
    setShowForm(false);
    setEditingPersonnel(null);
    setFormError("");
  }, []);

  const startCreate = useCallback(() => {
    setEditingPersonnel(null);
    setFormError("");
    setShowForm(true);
  }, []);

  const startEdit = useCallback((person: Personnel) => {
    setEditingPersonnel(person);
    setFormError("");
    setShowForm(true);
  }, []);

  // --------------------------------------------------
  // Campaign loading
  // --------------------------------------------------

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      setCampaigns([]);
      setCampaignId("");
      setCampaign(null);
      setPersonnel([]);
      setWards([]);
      setTeams([]);
      setPagination(EMPTY_PAGINATION);
      setLoadingCampaigns(false);
      return;
    }

    let cancelled = false;

    async function loadCampaigns() {
      setLoadingCampaigns(true);
      setError("");

      try {
        const response = await apiClient("/campaigns");

        if (!response.ok) {
          throw new Error(
            await responseError(
              response,
              "Unable to load campaigns.",
            ),
          );
        }

        const result: Campaign[] = await response.json();

        if (cancelled) return;

        setCampaigns(result);

        setCampaignId((current) => {
          if (current && result.some((item) => item.id === current)) {
            return current;
          }

          return result[0]?.id ?? "";
        });
      } catch (err) {
        if (!cancelled) {
          setError(
            getMessage(err, "Unable to load campaigns."),
          );
          setCampaigns([]);
          setCampaignId("");
        }
      } finally {
        if (!cancelled) {
          setLoadingCampaigns(false);
        }
      }
    }

    void loadCampaigns();

    return () => {
      cancelled = true;
    };
  }, [user, authLoading]);

  // --------------------------------------------------
  // Campaign details and geographic scope
  // --------------------------------------------------

  useEffect(() => {
    if (!campaignId) {
      setCampaign(null);
      setWards([]);
      return;
    }

    let cancelled = false;

    async function loadCampaignDetails() {
      setCampaign(null);
      setWards([]);

      try {
        const response = await apiClient(
          `/campaigns/${campaignId}`,
        );

        if (!response.ok) {
          throw new Error(
            await responseError(
              response,
              "Unable to load campaign details.",
            ),
          );
        }

        const detail: CampaignDetail = await response.json();

        if (cancelled) return;

        setCampaign(detail);

        if (detail.wardId) {
          const wardResponse = await apiClient(
            `/geography/wards/${detail.wardId}`,
          );

          if (!wardResponse.ok) {
            if (!cancelled) setWards([]);
            return;
          }

          const ward: Ward = await wardResponse.json();

          if (!cancelled) {
            setWards([ward]);
          }

          return;
        }

        if (detail.constituencyId) {
          const wardResponse = await apiClient(
            `/geography/constituencies/${detail.constituencyId}/wards`,
          );

          if (!wardResponse.ok) {
            if (!cancelled) setWards([]);
            return;
          }

          const result: Ward[] = await wardResponse.json();

          if (!cancelled) {
            setWards(result);
          }

          return;
        }

        if (!cancelled) {
          setWards([]);
        }
      } catch (err) {
        if (!cancelled) {
          setCampaign(null);
          setWards([]);
          setError(
            getMessage(
              err,
              "Unable to load campaign details.",
            ),
          );
        }
      }
    }

    void loadCampaignDetails();

    return () => {
      cancelled = true;
    };
  }, [campaignId]);

  // --------------------------------------------------
  // Campaign permissions and teams
  // --------------------------------------------------

  useEffect(() => {
    if (!campaignId) {
      setTeams([]);
      setCanViewTeams(false);
      setCanManageTeams(false);
      setLoadingTeams(false);
      return;
    }

    let cancelled = false;

    async function loadCampaignTeams() {
      setLoadingTeams(true);
      setTeams([]);
      setCanViewTeams(false);
      setCanManageTeams(false);

      try {
        const permissionsResponse = await apiClient(
          `/campaigns/${campaignId}/permissions`,
        );

        if (!permissionsResponse.ok) {
          throw new Error(
            await responseError(
              permissionsResponse,
              "Unable to load campaign permissions.",
            ),
          );
        }

        const permissionResult: CampaignPermissionsResponse =
          await permissionsResponse.json();

        if (cancelled) return;

        const permissions = new Set(
          permissionResult.permissions ?? [],
        );

        const canView = permissions.has("teams.view");
        const canManage = permissions.has("teams.update");

        setCanViewTeams(canView);
        setCanManageTeams(canManage);

        if (!canView) {
          return;
        }

        const teamsResponse = await apiClient(
          `/campaigns/${campaignId}/teams?page=1&limit=100&status=ACTIVE`,
        );

        if (!teamsResponse.ok) {
          throw new Error(
            await responseError(
              teamsResponse,
              "Unable to load campaign teams.",
            ),
          );
        }

        const result: TeamResponse = await teamsResponse.json();

        if (!cancelled) {
          setTeams(result.data ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setTeams([]);
          setCanViewTeams(false);
          setCanManageTeams(false);

          setError(
            getMessage(
              err,
              "Unable to load campaign teams.",
            ),
          );
        }
      } finally {
        if (!cancelled) {
          setLoadingTeams(false);
        }
      }
    }

    void loadCampaignTeams();

    return () => {
      cancelled = true;
    };
  }, [campaignId]);

  // --------------------------------------------------
  // Personnel loading
  // --------------------------------------------------

  const loadPersonnel = useCallback(async () => {
    if (!campaignId) {
      setPersonnel([]);
      setPagination(EMPTY_PAGINATION);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const query = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
      });

      if (filters.search.trim()) {
        query.set("search", filters.search.trim());
      }

      if (filters.wardId && !showDeleted) {
        query.set("wardId", filters.wardId);
      }

      if (!showDeleted && filters.status !== "ALL") {
        query.set("status", filters.status);
      }

      if (!showDeleted && canViewTeams && filters.teamId) {
        query.set("teamId", filters.teamId);
      }

      const endpoint = showDeleted
        ? `/campaigns/${campaignId}/personnel/deleted?${query.toString()}`
        : `/campaigns/${campaignId}/personnel?${query.toString()}`;

      const response = await apiClient(endpoint);

      if (!response.ok) {
        throw new Error(
          await responseError(
            response,
            "Unable to load personnel.",
          ),
        );
      }

      const result: PersonnelResponse = await response.json();

      setPersonnel(result.data ?? []);

      setPagination(
        result.pagination ?? {
          ...EMPTY_PAGINATION,
          page,
          total: result.data?.length ?? 0,
          totalPages: 1,
        },
      );
    } catch (err) {
      setPersonnel([]);
      setPagination(EMPTY_PAGINATION);

      setError(
        getMessage(err, "Unable to load personnel."),
      );
    } finally {
      setLoading(false);
    }
  }, [
    campaignId,
    page,
    filters,
    showDeleted,
    canViewTeams,
  ]);

  useEffect(() => {
    void loadPersonnel();
  }, [loadPersonnel]);

  // --------------------------------------------------
  // Personnel create and update
  // --------------------------------------------------

  async function handleSubmit(values: PersonnelFormValues) {
    if (!campaignId) return;

    if (values.fullName.trim().length < 2) {
      setFormError(
        "Enter a full name containing at least two characters.",
      );
      return;
    }

    setSaving(true);
    setFormError("");
    setError("");
    setNotice("");

    try {
      const payload = {
        fullName: values.fullName.trim(),
        phone: values.phone.trim() || null,
        wardId: values.wardId || null,
      };

      const endpoint = editingPersonnel
        ? `/campaigns/${campaignId}/personnel/${editingPersonnel.id}`
        : `/campaigns/${campaignId}/personnel`;

      const response = await apiClient(endpoint, {
        method: editingPersonnel ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(
          await responseError(
            response,
            "Unable to save personnel.",
          ),
        );
      }

      const wasEditing = Boolean(editingPersonnel);

      resetForm();

      setNotice(
        wasEditing
          ? "Personnel record updated successfully."
          : "Personnel record created successfully.",
      );

      await loadPersonnel();
    } catch (err) {
      setFormError(
        getMessage(err, "Unable to save personnel."),
      );
    } finally {
      setSaving(false);
    }
  }

  // --------------------------------------------------
  // Team membership actions
  // --------------------------------------------------

  async function assignTeam(
    person: Personnel,
    teamId: string,
  ) {
    if (!campaignId || !canManageTeams || !teamId) return;

    if (person.status !== "ACTIVE") {
      setError(
        "Only active personnel can be assigned to a team.",
      );
      return;
    }

    setError("");
    setNotice("");

    try {
      const response = await apiClient(
        `/campaigns/${campaignId}/teams/${teamId}/members`,
        {
          method: "POST",
          body: JSON.stringify({
            personnelId: person.id,
          }),
        },
      );

      if (!response.ok) {
        throw new Error(
          await responseError(
            response,
            "Unable to assign team membership.",
          ),
        );
      }

      const assignedTeam = teams.find(
        (team) => team.id === teamId,
      );

      setNotice(
        assignedTeam
          ? `${person.fullName} added to ${assignedTeam.name}.`
          : `${person.fullName} added to the team.`,
      );

      await loadPersonnel();
    } catch (err) {
      setError(
        getMessage(
          err,
          "Unable to assign team membership.",
        ),
      );
    }
  }

  async function removeTeam(
    person: Personnel,
    teamId: string,
  ) {
    if (!campaignId || !canManageTeams) return;

    const membership = person.teamMemberships?.find(
      (item) => item.team.id === teamId,
    );

    const teamName = membership?.team.name ?? "this team";

    const confirmed = window.confirm(
      `Remove ${person.fullName} from ${teamName}? Their membership history will be retained.`,
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    try {
      const response = await apiClient(
        `/campaigns/${campaignId}/teams/${teamId}/members/${person.id}`,
        {
          method: "DELETE",
        },
      );

      if (!response.ok) {
        throw new Error(
          await responseError(
            response,
            "Unable to remove team membership.",
          ),
        );
      }

      setNotice(
        `${person.fullName} removed from ${teamName}.`,
      );

      await loadPersonnel();
    } catch (err) {
      setError(
        getMessage(
          err,
          "Unable to remove team membership.",
        ),
      );
    }
  }

  // --------------------------------------------------
  // Personnel lifecycle actions
  // --------------------------------------------------

  async function changeStatus(person: Personnel) {
    const action =
      person.status === "ACTIVE"
        ? "deactivate"
        : "activate";

    const confirmed = window.confirm(
      action === "deactivate"
        ? `Deactivate ${person.fullName}? Historical records will be retained.`
        : `Reactivate ${person.fullName}?`,
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    try {
      const response = await apiClient(
        `/campaigns/${campaignId}/personnel/${person.id}/${action}`,
        {
          method: "PATCH",
        },
      );

      if (!response.ok) {
        throw new Error(
          await responseError(
            response,
            `Unable to ${action} personnel.`,
          ),
        );
      }

      setNotice(
        `${person.fullName} ${
          action === "deactivate"
            ? "deactivated"
            : "reactivated"
        } successfully.`,
      );

      await loadPersonnel();
    } catch (err) {
      setError(
        getMessage(
          err,
          `Unable to ${action} personnel.`,
        ),
      );
    }
  }

  async function deletePersonnel(person: Personnel) {
    const reason = window.prompt(
      `Reason for removing ${person.fullName} (optional):`,
    );

    if (reason === null) return;

    const confirmed = window.confirm(
      `Move ${person.fullName} to the recycle bin? Their historical records will be retained.`,
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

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
          await responseError(
            response,
            "Unable to remove personnel.",
          ),
        );
      }

      setNotice(
        `${person.fullName} moved to the recycle bin.`,
      );

      await loadPersonnel();
    } catch (err) {
      setError(
        getMessage(err, "Unable to remove personnel."),
      );
    }
  }

  async function restorePersonnel(person: Personnel) {
    const confirmed = window.confirm(
      `Restore ${person.fullName} to the personnel register?`,
    );

    if (!confirmed) return;

    setError("");
    setNotice("");

    try {
      const response = await apiClient(
        `/campaigns/${campaignId}/personnel/${person.id}/restore`,
        {
          method: "PATCH",
        },
      );

      if (!response.ok) {
        throw new Error(
          await responseError(
            response,
            "Unable to restore personnel.",
          ),
        );
      }

      setNotice(
        `${person.fullName} has been restored.`,
      );

      await loadPersonnel();
    } catch (err) {
      setError(
        getMessage(err, "Unable to restore personnel."),
      );
    }
  }

  // --------------------------------------------------
  // Campaign, filter and view controls
  // --------------------------------------------------

  function switchCampaign(nextCampaignId: string) {
    if (nextCampaignId === campaignId) return;

    setCampaignId(nextCampaignId);
    setPage(1);
    setFilters(INITIAL_FILTERS);
    setShowDeleted(false);
    setNotice("");
    setError("");
    resetForm();
  }

  function updateFilters(
    nextFilters: PersonnelFiltersType,
  ) {
    setFilters(nextFilters);
    setPage(1);
  }

  function toggleDeleted() {
    setShowDeleted((current) => !current);
    setPage(1);
    setFilters(INITIAL_FILTERS);
    setNotice("");
    setError("");
    resetForm();
  }

  // --------------------------------------------------
  // Derived values
  // --------------------------------------------------

  const activeCount = useMemo(
    () =>
      personnel.filter(
        (person) => person.status === "ACTIVE",
      ).length,
    [personnel],
  );

  const inactiveCount = useMemo(
    () =>
      personnel.filter(
        (person) => person.status === "INACTIVE",
      ).length,
    [personnel],
  );

  const activeTeamCount = useMemo(
    () =>
      teams.filter(
        (team) => team.status === "ACTIVE",
      ).length,
    [teams],
  );

  const hasActiveFilters =
    Boolean(filters.search.trim()) ||
    Boolean(filters.wardId) ||
    (!showDeleted && filters.status !== "ALL") ||
    (!showDeleted && Boolean(filters.teamId));

  // --------------------------------------------------
  // Initial loading
  // --------------------------------------------------

  if (authLoading || loadingCampaigns) {
    return (
      <main className="personnel-page">
        <div className="personnel-loading-panel">
          <span className="personnel-loading-indicator" />
          <p>Preparing your personnel workspace...</p>
        </div>
      </main>
    );
  }

  // --------------------------------------------------
  // Page
  // --------------------------------------------------

  return (
    <main className="personnel-page">
      {/* Page heading */}
      <header className="personnel-page-header">
        <div className="personnel-page-heading">
          <div className="personnel-breadcrumb">
            <span>WORKSPACE</span>
            <span className="personnel-breadcrumb-separator">
              /
            </span>
            <span>PEOPLE</span>
          </div>

          <h1>
            {showDeleted
              ? "Personnel recycle bin"
              : "Personnel"}
          </h1>

          <p>
            {showDeleted
              ? "Review and restore personnel records removed from the register."
              : "Manage your campaign workforce, team memberships and operational status."}
          </p>
        </div>

        <div className="personnel-page-actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={toggleDeleted}
            disabled={!campaignId}
          >
            {showDeleted
              ? "← Personnel register"
              : "▤ Recycle bin"}
          </button>

          {!showDeleted && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={showForm ? resetForm : startCreate}
              disabled={!campaignId}
            >
              <span aria-hidden="true">
                {showForm ? "×" : "+"}
              </span>
              {showForm ? "Close form" : "Add personnel"}
            </button>
          )}
        </div>
      </header>

      {/* Error feedback */}
      {error && (
        <div
          className="personnel-feedback personnel-feedback-error"
          role="alert"
        >
          <span
            className="personnel-feedback-icon"
            aria-hidden="true"
          >
            !
          </span>

          <p>{error}</p>

          <button
            type="button"
            className="personnel-feedback-dismiss"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {/* Success feedback */}
      {notice && (
        <div
          className="personnel-feedback personnel-feedback-success"
          role="status"
        >
          <span
            className="personnel-feedback-icon"
            aria-hidden="true"
          >
            ✓
          </span>

          <p>{notice}</p>

          <button
            type="button"
            className="personnel-feedback-dismiss"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}

      <section className="personnel-workspace">
        {/* Campaign context and workforce management */}
        <div className="personnel-topbar">
          <div className="personnel-campaign-panel">
            <div
              className="personnel-campaign-icon"
              aria-hidden="true"
            >
              ◈
            </div>

            <div className="personnel-campaign-content">
              <span className="personnel-section-kicker">
                CURRENT CAMPAIGN
              </span>

              <CampaignSelector
                campaigns={campaigns}
                selectedCampaignId={campaignId}
                campaign={campaign}
                disabled={campaigns.length === 0}
                onChange={switchCampaign}
              />
            </div>
          </div>

          <div className="personnel-context-description">
            <span className="personnel-context-label">
              {showDeleted
                ? "RECORD MANAGEMENT"
                : "WORKFORCE MANAGEMENT"}
            </span>

            <strong>
              {showDeleted
                ? "Archived personnel records"
                : "Campaign personnel register"}
            </strong>

            <span>
              {showDeleted
                ? "Review and restore previously removed records."
                : "A central view of your campaign's field workforce."}
            </span>
          </div>
        </div>

        {/* No campaign state */}
        {!campaignId ? (
          <div className="personnel-no-campaign">
            <div
              className="personnel-empty-icon"
              aria-hidden="true"
            >
              ◎
            </div>

            <h3>No campaign available</h3>

            <p>
              Create or join a campaign before managing its
              personnel.
            </p>
          </div>
        ) : (
          <>
            {/* Workforce overview */}
            <section className="personnel-overview">
              <div className="personnel-overview-heading">
                <div>
                  <span className="personnel-section-kicker">
                    {showDeleted
                      ? "RECORD MANAGEMENT"
                      : "WORKFORCE OVERVIEW"}
                  </span>

                  <h2>
                    {showDeleted
                      ? "Removed records"
                      : "Personnel overview"}
                  </h2>
                </div>

                <span className="personnel-total-indicator">
                  {pagination.total}{" "}
                  {pagination.total === 1
                    ? "record"
                    : "records"}
                </span>
              </div>

              <div className="personnel-summary-row">
                <PersonnelSummary
                  total={pagination.total}
                  active={activeCount}
                  inactive={inactiveCount}
                  deleted={showDeleted}
                />
              </div>

              {!showDeleted && canViewTeams && (
                <div className="personnel-team-overview">
                  <div
                    className="personnel-team-overview-icon"
                    aria-hidden="true"
                  >
                    ◈
                  </div>

                  <div>
                    <strong>{activeTeamCount}</strong>

                    <span>
                      {activeTeamCount === 1
                        ? "Active campaign team"
                        : "Active campaign teams"}
                    </span>
                  </div>

                  {loadingTeams && (
                    <span className="personnel-inline-loading">
                      Loading teams...
                    </span>
                  )}
                </div>
              )}
            </section>

            {/* Create and edit personnel */}
            {showForm && !showDeleted && (
              <section className="personnel-form-section">
                <div className="personnel-section-heading">
                  <div>
                    <span className="personnel-section-kicker">
                      PERSONNEL DETAILS
                    </span>

                    <h2>
                      {editingPersonnel
                        ? "Edit personnel record"
                        : "Add personnel"}
                    </h2>

                    <p>
                      Enter the person's details and assign
                      their geographic scope.
                    </p>
                  </div>
                </div>

                <PersonnelForm
                  personnel={editingPersonnel}
                  wards={wards}
                  saving={saving}
                  error={formError}
                  onSubmit={handleSubmit}
                  onCancel={resetForm}
                />
              </section>
            )}

            {/* Personnel register */}
            <section className="personnel-register-section">
              <div className="personnel-register-heading">
                <div>
                  <span className="personnel-section-kicker">
                    {showDeleted ? "ARCHIVE" : "DIRECTORY"}
                  </span>

                  <h2>
                    {showDeleted
                      ? "Removed personnel"
                      : "Personnel register"}
                  </h2>

                  <p>
                    {showDeleted
                      ? "Restore records when they need to return to the active register."
                      : "Search, filter and manage people participating in this campaign."}
                  </p>
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    className="personnel-clear-filters"
                    onClick={() =>
                      updateFilters(INITIAL_FILTERS)
                    }
                  >
                    Clear filters{" "}
                    <span aria-hidden="true">×</span>
                  </button>
                )}
              </div>

              {/* Search and filters */}
              <PersonnelFilters
                filters={filters}
                wards={wards}
                teams={teams}
                canViewTeams={canViewTeams}
                deleted={showDeleted}
                onChange={updateFilters}
              />

              {loadingTeams &&
                canViewTeams &&
                !showDeleted && (
                  <div className="personnel-team-loading">
                    Loading campaign teams...
                  </div>
                )}

              {/* Register content */}
              {loading ? (
                <div className="personnel-loading-panel">
                  <span className="personnel-loading-indicator" />
                  <p>Loading personnel records...</p>
                </div>
              ) : personnel.length === 0 ? (
                <PersonnelEmptyState
                  deleted={showDeleted}
                  onAdd={startCreate}
                />
              ) : (
                <PersonnelTable
                  personnel={personnel}
                  teams={teams}
                  canViewTeams={canViewTeams}
                  canManageTeams={canManageTeams}
                  deleted={showDeleted}
                  onEdit={startEdit}
                  onToggleStatus={changeStatus}
                  onDelete={deletePersonnel}
                  onRestore={restorePersonnel}
                  onAssignTeam={assignTeam}
                  onRemoveTeam={removeTeam}
                />
              )}

              {/* Pagination */}
              {!loading && pagination.totalPages > 1 && (
                <div className="personnel-pagination-wrapper">
                  <PersonnelPagination
                    pagination={pagination}
                    onPageChange={setPage}
                  />
                </div>
              )}
            </section>
          </>
        )}
      </section>
    </main>
  );
}
