"use client";

import type { TaskStatus } from "./types";

type Filters = {
  search: string;
  status: "ALL" | TaskStatus;
  includeDeleted: boolean;
};

type Props = {
  filters: Filters;
  onChange: (next: Filters) => void;
};

const STATUS_OPTIONS: Array<{ value: Filters["status"]; label: string }> = [
  { value: "ALL", label: "All statuses" },
  { value: "OPEN", label: "Open" },
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "VERIFIED", label: "Verified" },
  { value: "CANCELLED", label: "Cancelled" },
  { value: "DRAFT", label: "Draft" },
];

export function TasksFilters({ filters, onChange }: Props) {
  return (
    <div className="tasks-filters">
      <div className="tasks-filter">
        <label htmlFor="tasks-search">Search</label>
        <input
          id="tasks-search"
          type="search"
          placeholder="Search title or description"
          value={filters.search}
          onChange={(e) =>
            onChange({ ...filters, search: e.target.value })
          }
        />
      </div>

      <div className="tasks-filter">
        <label htmlFor="tasks-status">Status</label>
        <select
          id="tasks-status"
          value={filters.status}
          onChange={(e) =>
            onChange({
              ...filters,
              status: e.target.value as Filters["status"],
            })
          }
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {(filters.search || filters.status !== "ALL") && (
        <button
          type="button"
          className="tasks-clear-filters"
          onClick={() =>
            onChange({
              search: "",
              status: "ALL",
              includeDeleted: filters.includeDeleted,
            })
          }
        >
          Clear filters <span aria-hidden="true">×</span>
        </button>
      )}
    </div>
  );
}