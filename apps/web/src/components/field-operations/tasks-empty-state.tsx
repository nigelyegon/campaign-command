"use client";

type Props = {
  deleted: boolean;
  canCreate: boolean;
  onCreate: () => void;
};

export function TasksEmptyState({ deleted, canCreate, onCreate }: Props) {
  if (deleted) {
    return (
      <div className="tasks-empty-state">
        <div className="tasks-empty-icon" aria-hidden="true">▤</div>
        <h3>Recycle bin is empty</h3>
        <p>Deleted tasks will appear here.</p>
      </div>
    );
  }

  return (
    <div className="tasks-empty-state">
      <div className="tasks-empty-icon" aria-hidden="true">◈</div>
      <h3>No tasks yet</h3>
      <p>Create the first task to start tracking campaign work.</p>
      {canCreate && (
        <button
          type="button"
          className="btn btn-primary"
          onClick={onCreate}
        >
          + Create task
        </button>
      )}
    </div>
  );
}