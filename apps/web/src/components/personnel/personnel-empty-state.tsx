
"use client";

type PersonnelEmptyStateProps = {
  deleted?: boolean;
  onAdd?: () => void;
};

export function PersonnelEmptyState({
  deleted = false,
  onAdd,
}: PersonnelEmptyStateProps) {
  return (
    <div className="empty-state">
      <h3>
        {deleted ? "Recycle bin is empty" : "No personnel found"}
      </h3>

      <p>
        {deleted
          ? "Deleted personnel records will appear here."
          : "Try changing your filters or register the first person for this campaign."}
      </p>

      {!deleted && onAdd && (
        <button
          type="button"
          className="btn btn-primary"
          onClick={onAdd}
        >
          + Add personnel
        </button>
      )}
    </div>
  );
}
