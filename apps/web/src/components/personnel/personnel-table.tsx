
"use client";

import type { Personnel, Team } from "./types";

type PersonnelTableProps = {
  personnel: Personnel[];
  teams?: Team[];
  canViewTeams?: boolean;
  canManageTeams?: boolean;
  onAssignTeam?: (person: Personnel, teamId: string) => void;
  onRemoveTeam?: (person: Personnel, teamId: string) => void;
  deleted?: boolean;
  onEdit: (person: Personnel) => void;
  onToggleStatus: (person: Personnel) => void;
  onDelete: (person: Personnel) => void;
  onRestore: (person: Personnel) => void;
};

function getInitials(fullName: string) {
  return fullName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

function formatDate(value?: string | Date | null) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-KE", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function PersonnelTable({
  personnel,
  teams = [],
  canViewTeams = false,
  canManageTeams = false,
  onAssignTeam,
  onRemoveTeam,
  deleted = false,
  onEdit,
  onToggleStatus,
  onDelete,
  onRestore,
}: PersonnelTableProps) {
  if (personnel.length === 0) return null;

  return (
    <div className="card table-card personnel-table-card">
      <div className="personnel-table-scroll">
        <table className="data-table personnel-data-table">
          <thead>
            <tr>
              <th>Personnel</th>
              <th>Phone</th>
              <th>Ward</th>

              {canViewTeams && <th>Team membership</th>}

              <th>Status</th>

              {deleted && <th>Date deleted</th>}

              <th className="personnel-actions-heading">Actions</th>
            </tr>
          </thead>

          <tbody>
            {personnel.map((person) => {
              const memberships = person.teamMemberships ?? [];

              const availableTeams = teams.filter(
                (team) =>
                  team.status === "ACTIVE" &&
                  !memberships.some(
                    (membership) => membership.team.id === team.id
                  )
              );

              const isActive = person.status === "ACTIVE";

              return (
                <tr key={person.id}>
                  <td className="personnel-identity-cell">
                    <div className="personnel-identity">
                      <div className="personnel-avatar" aria-hidden="true">
                        {getInitials(person.fullName)}
                      </div>

                      <div className="personnel-identity-details">
                        <strong className="personnel-name">
                          {person.fullName}
                        </strong>

                        {deleted && person.deletionReason ? (
                          <span
                            className="personnel-deletion-reason"
                            title={person.deletionReason}
                          >
                            {person.deletionReason}
                          </span>
                        ) : (
                          <span className="personnel-secondary">
                            Field personnel
                          </span>
                        )}
                      </div>
                    </div>
                  </td>

                  <td>
                    <span className="personnel-table-value">
                      {person.phone || "Not provided"}
                    </span>
                  </td>

                  <td>
                    <span className="personnel-table-value">
                      {person.ward?.name || "Unassigned"}
                    </span>
                  </td>

                  {canViewTeams && (
                    <td>
                      <div className="personnel-team-list">
                        {memberships.length > 0 ? (
                          memberships.map((membership) => (
                            <span
                              className="personnel-team-chip"
                              key={membership.id}
                              title={membership.team.name}
                            >
                              <span className="personnel-team-dot" />

                              <span className="personnel-team-name">
                                {membership.team.name}
                              </span>

                              {canManageTeams && !deleted && (
                                <button
                                  type="button"
                                  className="personnel-team-remove"
                                  aria-label={`Remove ${person.fullName} from ${membership.team.name}`}
                                  title="Remove from team"
                                  onClick={() =>
                                    onRemoveTeam?.(
                                      person,
                                      membership.team.id
                                    )
                                  }
                                >
                                  ×
                                </button>
                              )}
                            </span>
                          ))
                        ) : (
                          <span className="personnel-no-team">
                            No team assigned
                          </span>
                        )}

                        {canManageTeams &&
                          !deleted &&
                          availableTeams.length > 0 && (
                            <select
                              className="personnel-team-select"
                              aria-label={`Assign ${person.fullName} to a team`}
                              value=""
                              onChange={(event) => {
                                const teamId = event.target.value;

                                if (teamId) {
                                  onAssignTeam?.(person, teamId);
                                }
                              }}
                            >
                              <option value="">+ Assign team</option>

                              {availableTeams.map((team) => (
                                <option key={team.id} value={team.id}>
                                  {team.name}
                                </option>
                              ))}
                            </select>
                          )}
                      </div>
                    </td>
                  )}

                  <td>
                    <span
                      className={`personnel-status ${
                        isActive
                          ? "personnel-status-active"
                          : "personnel-status-inactive"
                      }`}
                    >
                      <span className="personnel-status-dot" />
                      {isActive ? "Active" : "Inactive"}
                    </span>
                  </td>

                  {deleted && (
                    <td>
                      <span className="personnel-table-value">
                        {formatDate(person.deletedAt)}
                      </span>
                    </td>
                  )}

                  <td className="personnel-actions">
                    {deleted ? (
                      <button
                        type="button"
                        className="personnel-action personnel-action-restore"
                        onClick={() => onRestore(person)}
                      >
                        <span aria-hidden="true">↺</span>
                        Restore
                      </button>
                    ) : (
                      <div className="personnel-action-group">
                        <button
                          type="button"
                          className="personnel-action personnel-action-edit"
                          onClick={() => onEdit(person)}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className={`personnel-action ${
                            isActive
                              ? "personnel-action-deactivate"
                              : "personnel-action-activate"
                          }`}
                          onClick={() => onToggleStatus(person)}
                        >
                          {isActive ? "Deactivate" : "Activate"}
                        </button>

                        <button
                          type="button"
                          className="personnel-action personnel-action-delete"
                          onClick={() => onDelete(person)}
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
