
"use client";

import type { Pagination } from "./types";

type PersonnelPaginationProps = {
  pagination: Pagination;
  onPageChange: (page: number) => void;
};

export function PersonnelPagination({
  pagination,
  onPageChange,
}: PersonnelPaginationProps) {
  if (pagination.totalPages <= 1) return null;

  return (
    <div className="personnel-pagination">
      <span>
        Showing page {pagination.page} of {pagination.totalPages}
        {" · "}
        {pagination.total.toLocaleString()} records
      </span>

      <div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={pagination.page <= 1}
          onClick={() => onPageChange(pagination.page - 1)}
        >
          Previous
        </button>

        <button
          type="button"
          className="btn btn-outline btn-sm"
          disabled={pagination.page >= pagination.totalPages}
          onClick={() => onPageChange(pagination.page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
