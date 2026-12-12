"use client";

import Link from "next/link";

type Props = {
  campaignId: string;
  includeDeleted: boolean;
  canCreate: boolean;
  onToggleDeleted: () => void;
  onCreate: () => void;
  showForm: boolean;
  onCloseForm: () => void;
};

export function TasksHeader({
  campaignId,
  includeDeleted,
  canCreate,
  onToggleDeleted,
  onCreate,
  showForm,
  onCloseForm,
}: Props) {
  return (
    <header className="tasks-page-header">
      <div className="tasks-page-heading">
        <div className="tasks-breadcrumb">
          <span>WORKSPACE</span>
          <span className="tasks-breadcrumb-separator">/</span>
          <Link href={`/dashboard/campaigns/${campaignId}`}>
            CAMPAIGN
          </Link>
          <span className="tasks-breadcrumb-separator">/</span>
          <span>TASKS</span>
        </div>

        <h1>{includeDeleted ? "Deleted tasks" : "Tasks"}</h1>

        <p>
          {includeDeleted
            ? "Review and restore tasks removed from the campaign."
            : "Create work, assign it to personnel or teams, and track completion."}
        </p>
      </div>

      <div className="tasks-page-actions">
        <button
          type="button"
          className="btn btn-outline"
          onClick={onToggleDeleted}
        >
          {includeDeleted ? "← Task list" : "▤ Recycle bin"}
        </button>

        {!includeDeleted && canCreate && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={showForm ? onCloseForm : onCreate}
          >
            <span aria-hidden="true">{showForm ? "×" : "+"}</span>
            {showForm ? "Close form" : "New task"}
          </button>
        )}
      </div>
    </header>
  );
}