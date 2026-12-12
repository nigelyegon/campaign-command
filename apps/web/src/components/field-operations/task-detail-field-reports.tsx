"use client";

import {
  useCallback,
  useState,
} from "react";
import { apiClient } from "@/lib/api-client";
import { FieldReportSubmitForm } from "./field-report-submit-form";
import type { Task, FieldReport } from "./types";

type Props = {
  task: Task;
  campaignId: string;
  canSubmit: boolean;
  canVerify: boolean;
  onRefresh: () => Promise<void> | void;
};

async function parseError(response: Response, fallback: string): Promise<string> {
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

function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function TaskDetailFieldReports({
  task,
  campaignId,
  canSubmit,
  canVerify,
  onRefresh,
}: Props) {
  const [showForm, setShowForm] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  // Flatten all reports from all assignments on this task
  const reports: Array<FieldReport & { assignmentId: string }> = [];
  for (const a of task.assignments ?? []) {
    for (const r of a.reports ?? []) {
      reports.push({ ...r, assignmentId: a.id });
    }
  }
  reports.sort(
    (a, b) =>
      new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  const verifyReport = useCallback(
    async (reportId: string, status: "VERIFIED" | "REJECTED") => {
      const confirmed = window.confirm(
        status === "VERIFIED"
          ? "Verify this report?"
          : "Reject this report?",
      );
      if (!confirmed) return;

      setVerifyingId(reportId);
      setError("");

      try {
        const res = await apiClient(
          `/campaigns/${campaignId}/field-reports/${reportId}/verify`,
          {
            method: "PATCH",
            body: JSON.stringify({ status }),
          },
        );
        if (!res.ok) {
          throw new Error(await parseError(res, "Unable to update report."));
        }
        await onRefresh();
      } catch (err) {
        setError(getMessage(err, "Unable to update report."));
      } finally {
        setVerifyingId(null);
      }
    },
    [campaignId, onRefresh],
  );

  return (
    <section className="task-detail-section">
      <div className="task-detail-section-heading">
        <h2>Field reports</h2>
        {canSubmit && !showForm && (
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setShowForm(true)}
          >
            + Submit report
          </button>
        )}
      </div>

      {error && (
        <div className="task-detail-section-error" role="alert">
          {error}
        </div>
      )}

      {showForm && (
        <FieldReportSubmitForm
          campaignId={campaignId}
          taskId={task.id}
          assignments={task.assignments ?? []}
          onCancel={() => setShowForm(false)}
          onSuccess={async () => {
            setShowForm(false);
            await onRefresh();
          }}
        />
      )}

      {reports.length === 0 ? (
        <p className="task-detail-section-empty">
          No field reports have been submitted for this task yet.
        </p>
      ) : (
        <ul className="task-field-report-list">
          {reports.map((report) => (
            <li key={report.id} className="task-field-report-item">
              <div className="task-field-report-header">
                <span
                  className={`task-field-report-status task-field-report-status--${report.status.toLowerCase()}`}
                >
                  {report.status.charAt(0) + report.status.slice(1).toLowerCase()}
                </span>
                <span className="task-field-report-date">
                  {formatDateTime(report.createdAt)}
                </span>
              </div>

              <p className="task-field-report-summary">{report.summary}</p>

              {report.evidenceUrls && report.evidenceUrls.length > 0 && (
                <ul className="task-field-report-evidence">
                  {report.evidenceUrls.map((url, idx) => (
                    <li key={idx}>
                      <a href={url} target="_blank" rel="noopener noreferrer">
                        {url}
                      </a>
                    </li>
                  ))}
                </ul>
              )}

              {report.status === "SUBMITTED" && canVerify && (
                <div className="task-field-report-actions">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => verifyReport(report.id, "REJECTED")}
                    disabled={verifyingId === report.id}
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => verifyReport(report.id, "VERIFIED")}
                    disabled={verifyingId === report.id}
                  >
                    {verifyingId === report.id ? "Verifying..." : "Verify"}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}