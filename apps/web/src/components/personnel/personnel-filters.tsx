
"use client";

import type { PersonnelFilters, Team, Ward } from "./types";

type PersonnelFiltersProps = {
  filters: PersonnelFilters;
  wards: Ward[];
  teams?: Team[];
  canViewTeams?: boolean;
  deleted?: boolean;
  onChange: (filters: PersonnelFilters) => void;
};

export function PersonnelFilters({
  filters,
  wards,
  teams = [],
  canViewTeams = false,
  deleted = false,
  onChange,
}: PersonnelFiltersProps) {
  function update<K extends keyof PersonnelFilters>(
    key: K,
    value: PersonnelFilters[K]
  ) {
    onChange({
      ...filters,
      [key]: value,
    });
  }

  return (
    <div className="personnel-filters">
      <div className="form-field personnel-search-field">
        <label htmlFor="personnel-search">Search personnel</label>

        <input
          id="personnel-search"
          type="search"
          value={filters.search}
          onChange={(event) => update("search", event.target.value)}
          placeholder="Search by name or phone..."
        />
      </div>

      {!deleted && (
        <>
          <div className="form-field">
            <label htmlFor="personnel-ward-filter">Ward</label>

            <select
              id="personnel-ward-filter"
              value={filters.wardId}
              onChange={(event) => update("wardId", event.target.value)}
            >
              <option value="">All wards</option>

              {wards.map((ward) => (
                <option key={ward.id} value={ward.id}>
                  {ward.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="personnel-status-filter">Status</label>

            <select
              id="personnel-status-filter"
              value={filters.status}
              onChange={(event) => update("status", event.target.value)}
            >
              <option value="ALL">All statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>

          {canViewTeams && (
            <div className="form-field">
              <label htmlFor="personnel-team-filter">Team</label>

              <select
                id="personnel-team-filter"
                value={filters.teamId}
                onChange={(event) => update("teamId", event.target.value)}
              >
                <option value="">All teams</option>

                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </>
      )}
    </div>
  );
}
