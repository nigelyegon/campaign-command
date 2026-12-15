"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";

import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";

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

type Props = { campaignId: string };

const INITIAL_FILTERS: PersonnelFiltersType = {
  search: "",
  status: "ALL",
  wardId: "",
  teamId: "",
};

const PAGE_SIZE = 25;

async function responseError(response: Response, fallback: string): Promise<string> {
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

export function CampaignPersonnelPage({ campaignId }: Props) {
  const { user, isLoading: authLoading } = useAuth();

  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [wards, setWards] = useState<Ward[]>([]);
  const [pagination, setPagination] = useState(EMPTY_PAGINATION);

  const [teams, setTeams] = useState<Team[]>([]);
  const [canViewTeams, setCanViewTeams] = useState(false);
  const [canManageTeams, setCanManageTeams] = useState(false);
  const [loadingTeams, setLoadingTeams] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [filters, setFilters] = useState<PersonnelFiltersType>(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [showDeleted, setShowDeleted] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingPersonnel, setEditingPersonnel] = useState<Personnel | null>(null);
  const [formError, setFormError] = useState("");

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

  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;

    async function load() {
      try {
        const res = await apiClient(`/campaigns/${campaignId}`);
        if (!res.ok) throw new Error(await responseError(res, "Unable to load campaign."));
        const detail: Campaign = await res.json();
        if (cancelled) return;
        setCampaign(detail);

        if (detail.wardId) {
          const wRes = await apiClient(`/geography/wards/${detail.wardId}`);
          if (wRes.ok) {
            const w: Ward = await wRes.json();
            if (!cancelled) setWards([w]);
          }
          return;
        }

        if (detail.constituencyId) {
          const wRes = await apiClient(
            `/geography/constituencies/${detail.constituencyId}/wards`,
          );
          if (wRes.ok) {
            const list: Ward[] = await wRes.json();
            if (!cancelled) setWards(list);
          }
          return;
        }

        if (!cancelled) setWards([]);
      } catch (err) {
        if (!cancelled) setError(getMessage(err, "Unable to load campaign."));
      }
    }

    void load();
    return () => { cancelled = true; };
  }, [campaignId]);

  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;

    async function load() {
      setLoadingTeams(true);
      try {
        const pRes = await apiClient(`/campaigns/${campaignId}/permissions`);
        if (!pRes.ok) throw new Error("Unable to load permissions.");
        const pBody: CampaignPermissionsResponse = await pRes.json();
        if (cancelled) return;

        const perms = new Set(pBody.permissions ?? []);
        const canView = perms.has("teams.view");
        const canManage = perms.has("teams.update");
        setCanViewTeams(canView);
        setCanManageTeams(canManage);

        if (!canView) {
          setTeams([]);
          return;
        }

        const tRes = await apiClient(
          `/campaigns/${campaignId}/teams?page=1&limit=100&status=ACTIVE`,
        );
        if (!tRes.ok) throw new Error("Unable to load teams.");
        const tBody: TeamResponse = await tRes.json();
        if (!cancelled) setTeams(tBody.data ?? []);
      } catch {
        if (!cancelled) {
          setTeams([]);
          setCanViewTeams(false);
          setCanManageTeams(false);
        }
      } finally {
        if (!cancelled) setLoadingTeams(false);
      }
    }

    void load();
    return () => { cancelled = true; };
  }, [campaignId]);

  const loadPersonnel = useCallback(async () => {
    if (!campaignId) return;
    setLoading(true);
    setError("");

    try {
      const query = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
      });

      if (filters.search.trim()) query.set("search", filters.search.trim());
      if (filters.wardId && !showDeleted) query.set("wardId", filters.wardId);
      if (!showDeleted && filters.status !== "ALL") query.set("status", filters.status);
      if (!showDeleted && canViewTeams && filters.teamId) query.set("teamId", filters.teamId);

      const endpoint = showDeleted
        ? `/campaigns/${campaignId}/personnel/deleted?${query.toString()}`
        : `/campaigns/${campaignId}/personnel?${query.toString()}`;

      const res = await apiClient(endpoint);
      if (!res.ok) throw new Error(await responseError(res, "Unable to load personnel."));

      const result: PersonnelResponse = await res.json();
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
      setError(getMessage(err, "Unable to load personnel."));
    } finally {
      setLoading(false);
    }
  }, [campaignId, page, filters, showDeleted, canViewTeams]);

  useEffect(() => { void loadPersonnel(); }, [loadPersonnel]);

  async function handleSubmit(values: PersonnelFormValues) {
    if (!campaignId) return;
    if (values.fullName.trim().length < 2) {
      setFormError("Enter a full name containing at least two characters.");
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

      const res = await apiClient(endpoint, {
        method: editingPersonnel ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });

      if (!res.ok) throw new Error(await responseError(res, "Unable to save personnel."));

      const wasEditing = Boolean(editingPersonnel);
      resetForm();
      setNotice(wasEditing ? "Personnel record updated." : "Personnel record created.");
      await loadPersonnel();
    } catch (err) {
      setFormError(getMessage(err, "Unable to save personnel."));
    } finally {
      setSaving(false);
    }
  }

  async function assignTeam(person: Personnel, teamId: string) {
    if (!campaignId || !canManageTeams || !teamId) return;
    if (person.status !== "ACTIVE") {
      setError("Only active personnel can be assigned to a team.");
      return;
    }
    setError(""); setNotice("");
    try {
      const res = await apiClient(
        `/campaigns/${campaignId}/teams/${teamId}/members`,
        { method: "POST", body: JSON.stringify({ personnelId: person.id }) },
      );
      if (!res.ok) throw new Error(await responseError(res, "Unable to assign team membership."));
      const team = teams.find((t) => t.id === teamId);
      setNotice(team ? `${person.fullName} added to ${team.name}.` : `${person.fullName} added to the team.`);
      await loadPersonnel();
    } catch (err) {
      setError(getMessage(err, "Unable to assign team membership."));
    }
  }

  async function removeTeam(person: Personnel, teamId: string) {
    if (!campaignId || !canManageTeams) return;
    const membership = person.teamMemberships?.find((m) => m.team.id === teamId);
    const teamName = membership?.team.name ?? "this team";
    if (!window.confirm(`Remove ${person.fullName} from ${teamName}?`)) return;
    setError(""); setNotice("");
    try {
      const res = await apiClient(
        `/campaigns/${campaignId}/teams/${teamId}/members/${person.id}`,
        { method: "DELETE" },
      );
      if (!res.ok) throw new Error(await responseError(res, "Unable to remove team membership."));
      setNotice(`${person.fullName} removed from ${teamName}.`);
      await loadPersonnel();
    } catch (err) {
      setError(getMessage(err, "Unable to remove team membership."));
    }
  }

  async function changeStatus(person: Personnel) {
    const action = person.status === "ACTIVE" ? "deactivate" : "activate";
    if (!window.confirm(
      action === "deactivate"
        ? `Deactivate ${person.fullName}?`
        : `Reactivate ${person.fullName}?`,
    )) return;
    setError(""); setNotice("");
    try {
      const res = await apiClient(
        `/campaigns/${campaignId}/personnel/${person.id}/${action}`,
        { method: "PATCH" },
      );
      if (!res.ok) throw new Error(await responseError(res, `Unable to ${action} personnel.`));
      setNotice(`${person.fullName} ${action === "deactivate" ? "deactivated" : "reactivated"}.`);
      await loadPersonnel();
    } catch (err) {
      setError(getMessage(err, `Unable to ${action} personnel.`));
    }
  }

  async function deletePersonnel(person: Personnel) {
    const reason = window.prompt(`Reason for removing ${person.fullName} (optional):`);
    if (reason === null) return;
    if (!window.confirm(`Move ${person.fullName} to the recycle bin?`)) return;
    setError(""); setNotice("");
    try {
      const res = await apiClient(
        `/campaigns/${campaignId}/personnel/${person.id}`,
        { method: "DELETE", body: JSON.stringify({ reason: reason.trim() || undefined }) },
      );
      if (!res.ok) throw new Error(await responseError(res, "Unable to remove personnel."));
      setNotice(`${person.fullName} moved to the recycle bin.`);
      await loadPersonnel();
    } catch (err) {
      setError(getMessage(err, "Unable to remove personnel."));
    }
  }

  async function restorePersonnel(person: Personnel) {
    if (!window.confirm(`Restore ${person.fullName}?`)) return;
    setError(""); setNotice("");
    try {
      const res = await apiClient(
        `/campaigns/${campaignId}/personnel/${person.id}/restore`,
        { method: "PATCH" },
      );
      if (!res.ok) throw new Error(await responseError(res, "Unable to restore personnel."));
      setNotice(`${person.fullName} restored.`);
      await loadPersonnel();
    } catch (err) {
      setError(getMessage(err, "Unable to restore personnel."));
    }
  }

  function updateFilters(next: PersonnelFiltersType) {
    setFilters(next);
    setPage(1);
  }

  function toggleDeleted() {
    setShowDeleted((v) => !v);
    setPage(1);
    setFilters(INITIAL_FILTERS);
    setNotice("");
    setError("");
    resetForm();
  }

  const activeCount = useMemo(
    () => personnel.filter((p) => p.status === "ACTIVE").length,
    [personnel],
  );
  const inactiveCount = useMemo(
    () => personnel.filter((p) => p.status === "INACTIVE").length,
    [personnel],
  );
  const hasActiveFilters =
    Boolean(filters.search.trim()) ||
    Boolean(filters.wardId) ||
    (!showDeleted && filters.status !== "ALL") ||
    (!showDeleted && Boolean(filters.teamId));

  if (authLoading) {
    return (
      <main className="personnel-page">
        <div className="personnel-loading-panel">
          <span className="personnel-loading-indicator" />
          <p>Preparing personnel workspace...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="personnel-page">
        <div className="personnel-no-campaign">
          <div className="personnel-empty-icon" aria-hidden="true">◎</div>
          <h3>Sign in required</h3>
          <p>Please sign in to view personnel.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="personnel-page">
      <header className="personnel-page-header">
        <div className="personnel-page-heading">
          <div className="personnel-breadcrumb">
            <Link
              href={`/dashboard/campaigns/${campaignId}`}
              className="personnel-breadcrumb-link"
            >
              CAMPAIGN
            </Link>
            <span className="personnel-breadcrumb-separator">/</span>
            <span>{showDeleted ? "RECYCLE BIN" : "PERSONNEL"}</span>
          </div>

          <h1>{showDeleted ? "Personnel recycle bin" : "Personnel"}</h1>

          <p>
            {showDeleted
              ? "Review and restore personnel records removed from the register."
              : campaign
                ? `Manage ${campaign.name}'s field workforce, team memberships and operational status.`
                : "Manage the campaign's field workforce."}
          </p>
        </div>

        <div className="personnel-page-actions">
          <button type="button" className="btn btn-outline" onClick={toggleDeleted}>
            {showDeleted ? "← Personnel register" : "▤ Recycle bin"}
          </button>
          {!showDeleted && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={showForm ? resetForm : startCreate}
            >
              <span aria-hidden="true">{showForm ? "×" : "+"}</span>
              {showForm ? "Close form" : "Add personnel"}
            </button>
          )}
        </div>
      </header>

      {error && (
        <div className="personnel-feedback personnel-feedback-error" role="alert">
          <span className="personnel-feedback-icon" aria-hidden="true">!</span>
          <p>{error}</p>
          <button type="button" className="personnel-feedback-dismiss" onClick={() => setError("")} aria-label="Dismiss error">×</button>
        </div>
      )}

      {notice && (
        <div className="personnel-feedback personnel-feedback-success" role="status">
          <span className="personnel-feedback-icon" aria-hidden="true">✓</span>
          <p>{notice}</p>
          <button type="button" className="personnel-feedback-dismiss" onClick={() => setNotice("")} aria-label="Dismiss notification">×</button>
        </div>
      )}

      <section className="personnel-workspace">
        <section className="personnel-overview">
          <div className="personnel-overview-heading">
            <div>
              <span className="personnel-section-kicker">
                {showDeleted ? "RECORD MANAGEMENT" : "WORKFORCE OVERVIEW"}
              </span>
              <h2>{showDeleted ? "Removed records" : "Personnel overview"}</h2>
            </div>
            <span className="personnel-total-indicator">
              {pagination.total} {pagination.total === 1 ? "record" : "records"}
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
        </section>

        {showForm && !showDeleted && (
          <section className="personnel-form-section">
            <div className="personnel-section-heading">
              <div>
                <span className="personnel-section-kicker">PERSONNEL DETAILS</span>
                <h2>{editingPersonnel ? "Edit personnel record" : "Add personnel"}</h2>
                <p>Enter the person's details and assign their geographic scope.</p>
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

        <section className="personnel-register-section">
          <div className="personnel-register-heading">
            <div>
              <span className="personnel-section-kicker">
                {showDeleted ? "ARCHIVE" : "DIRECTORY"}
              </span>
              <h2>{showDeleted ? "Removed personnel" : "Personnel register"}</h2>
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
                onClick={() => updateFilters(INITIAL_FILTERS)}
              >
                Clear filters <span aria-hidden="true">×</span>
              </button>
            )}
          </div>

          <PersonnelFilters
            filters={filters}
            wards={wards}
            teams={teams}
            canViewTeams={canViewTeams}
            deleted={showDeleted}
            onChange={updateFilters}
          />

          {loadingTeams && canViewTeams && !showDeleted && (
            <div className="personnel-team-loading">Loading campaign teams...</div>
          )}

          {loading ? (
            <div className="personnel-loading-panel">
              <span className="personnel-loading-indicator" />
              <p>Loading personnel records...</p>
            </div>
          ) : personnel.length === 0 ? (
            <PersonnelEmptyState deleted={showDeleted} onAdd={startCreate} />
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

          {!loading && pagination.totalPages > 1 && (
            <div className="personnel-pagination-wrapper">
              <PersonnelPagination pagination={pagination} onPageChange={setPage} />
            </div>
          )}
        </section>
      </section>
    </main>
  );
}