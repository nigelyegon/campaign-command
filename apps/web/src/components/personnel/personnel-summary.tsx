
"use client";

type PersonnelSummaryProps = {
  total: number;
  active: number;
  inactive: number;
  deleted?: boolean;
};

export function PersonnelSummary({
  total,
  active,
  inactive,
  deleted = false,
}: PersonnelSummaryProps) {
  const items = deleted
    ? [{ label: "Deleted records", value: total }]
    : [
        { label: "Total personnel", value: total },
        { label: "Active on this page", value: active },
        { label: "Inactive on this page", value: inactive },
      ];

  return (
    <div className="personnel-summary">
      {items.map((item) => (
        <div key={item.label}>
          <span className="personnel-summary-label">
            {item.label}
          </span>

          <strong>{item.value.toLocaleString()}</strong>
        </div>
      ))}
    </div>
  );
}
