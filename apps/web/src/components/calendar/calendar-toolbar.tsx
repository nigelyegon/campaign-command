"use client";

import type {
  CalendarFilters,
  CampaignOption,
  PersonnelOption,
  TeamOption,
} from "./calendar-types";

type Props = {
  filters: CalendarFilters;
  onChangeFilters: (f: CalendarFilters) => void;
  campaigns: CampaignOption[];
  personnel: PersonnelOption[];
  teams: TeamOption[];
};

export function CalendarToolbar({
  filters,
  onChangeFilters,
  campaigns,
  personnel,
  teams,
}: Props) {
  return (
    <div className="cal-toolbar">
      <div className="cal-toolbar-section">
        <span className="cal-toolbar-label">FILTERS</span>

        <div className="cal-filter">
          <label htmlFor="cal-campaign">Campaign</label>
          <select
            id="cal-campaign"
            value={filters.campaignId}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                campaignId: e.target.value,
                personnelId: "",
                teamId: "",
              })
            }
          >
            <option value="">All campaigns</option>
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="cal-filter">
          <label htmlFor="cal-personnel">Personnel</label>
          <select
            id="cal-personnel"
            value={filters.personnelId}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                personnelId: e.target.value,
                teamId: e.target.value ? "" : filters.teamId,
              })
            }
            disabled={!filters.campaignId}
          >
            <option value="">
              {!filters.campaignId
                ? "Select a campaign first"
                : personnel.length === 0
                  ? "No active personnel"
                  : "All personnel"}
            </option>
            {personnel.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName}
              </option>
            ))}
          </select>
        </div>

        <div className="cal-filter">
          <label htmlFor="cal-team">Team</label>
          <select
            id="cal-team"
            value={filters.teamId}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                teamId: e.target.value,
                personnelId: e.target.value ? "" : filters.personnelId,
              })
            }
            disabled={!filters.campaignId}
          >
            <option value="">
              {!filters.campaignId
                ? "Select a campaign first"
                : teams.length === 0
                  ? "No active teams"
                  : "All teams"}
            </option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="cal-toolbar-note">
        {filters.personnelId
          ? "Showing tasks and activities assigned to the selected person."
          : filters.teamId
            ? "Showing tasks and activities assigned to the selected team."
            : "Showing all scheduled items in the current view."}
      </div>
    </div>
  );
}