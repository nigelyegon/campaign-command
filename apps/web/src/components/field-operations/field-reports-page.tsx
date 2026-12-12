"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";
import type {
  CampaignPermissionsResponse,
  FieldReport,
} from "./types";

type FieldReportWithContext = FieldReport & {
  assignment?: {
    id: string;
    taskId: string;
    task?: { id: string; title: string };
    personnel?: { id: string; fullName: string } | null;
    team?: { id: string; name: string } | null;
  };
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

function formatDate(value: string | null | undefined): string {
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

type Props = {
  campaignId: string;
};

export function FieldReportsPage({ campaignId }: Props) {
  const { user, isLoading: authLoading } = useAuth();

  const [reports, setReports] = useState<FieldReportWithContext[]>([]);
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | "SUBMITTED" | "VERIFIED" | "REJECTED">("ALL");

  const can = useCallback(
    (code: string) => permissions.has(code),
    [permissions],
  );

  // Permissions
  useEffect(() => {
    if (authLoading || !user || !campaignId) return;

    let cancelled = false;

    async function loadPermissions() {
      try {
        const res = await apiClient(`/campaigns/${campaignId}/permissions`);
        if (!res.ok) return;
        const body: CampaignPermissionsResponse = await res.json();
        if (!cancelled) setPermissions(new Set(body.permissions ?? []));
      } catch {
        // silent
      }
    }

    void loadPermissions();

    return () => {
      cancelled = true;
    };
  }, [authLoading, user, campaignId]);

  // Reports
  const loadReports = useCallback(async () => {
    if (!campaignId) return;
    setLoading(true);
    setError("");

    try {
      const res = await apiClient(`/campaigns/${campaignId}/field-reports`);
      if (!res.ok) {
        throw new Error(await parseError(res, "Unable to load field reports."));
      }
      const data: FieldReportWithContext[] = await res.json();
      setReports(data);
    } catch (err) {
      setReports([]);
      setError(getMessage(err, "Unable to load field reports."));
    } finally {
      setLoading(false);
    }
  }, [campaignId]);

  useEffect(() => {
    if (authLoading || !user) return;
    void loadReports();
  }, [authLoading, user, loadReports]);

  const filteredReports = useMemo(() => {
    if (filter === "ALL") return reports;
    return reports.filter((r) => r.status === filter);
  }, [reports, filter]);

  const stats = useMemo(() => {
    const counts = { SUBMITTED: 0, VERIFIED: 0, REJECTED: 0 };
    for (const r of reports) {
      if (r.status in counts) {
        counts[r.status as keyof typeof counts] += 1;
      }
    }
    return counts;
  }, [reports]);

  const verifyReport = useCallback(
    async (report: FieldReportWithContext, status: "VERIFIED" | "REJECTED") => {
      const confirmed = window.confirm(
        status === "VERIFIED"
          ? `Verify this report? The assignment will be marked as verified.`
          : `Reject this report? The assignee will be able to submit again.`,
      );
      if (!confirmed) return;

      setVerifyingId(report.id);
      setError("");
      setNotice("");

      try {
        const res = await apiClient(
          `/campaigns/${campaignId}/field-reports/${report.id}/verify`,
          {
            method: "PATCH",
            body: JSON.stringify({ status }),
          },
        );
        if (!res.ok) {
          throw new Error(await parseError(res, "Unable to update report."));
        }
        setNotice(
          status === "VERIFIED"
            ? "Report verified."
            : "Report rejected.",
        );
        await loadReports();
      } catch (err) {
        setError(getMessage(err, "Unable to update report."));
      } finally {
        setVerifyingId(null);
      }
    },
    [campaignId, loadReports],
  );

  if (authLoading) {
    return (
      <main className="field-reports-page">
        <div className="field-reports-loading-panel">
          <span className="field-reports-loading-indicator" />
          <p>Loading field reports...</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="field-reports-page">
        <div className="field-reports-empty-state">
          <div className="field-reports-empty-icon" aria-hidden="true">◎</div>
          <h3>Sign in required</h3>
          <p>Please sign in to view field reports.</p>
        </div>
      </main>
    );
  }

  return (
    <main className="field-reports-page">
      <header className="field-reports-page-header">
        <div>
          <div className="field-reports-breadcrumb">
            <span>FIELD OPERATIONS</span>
            <span className="field-reports-breadcrumb-separator">/</span>
            <span>FIELD REPORTS</span>
          </div>
          <h1>Field Reports</h1>
          <p>Review and verify field submissions across the campaign.</p>
        </div>
      </header>

      {error && (
        <div className="field-reports-feedback field-reports-feedback-error" role="alert">
          <span className="field-reports-feedback-icon" aria-hidden="true">!</span>
          <p>{error}</p>
          <button
            type="button"
            className="field-reports-feedback-dismiss"
            onClick={() => setError("")}
            aria-label="Dismiss error"
          >
            ×
          </button>
        </div>
      )}

      {notice && (
        <div className="field-reports-feedback field-reports-feedback-success" role="status">
          <span className="field-reports-feedback-icon" aria-hidden="true">✓</span>
          <p>{notice}</p>
          <button
            type="button"
            className="field-reports-feedback-dismiss"
            onClick={() => setNotice("")}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      )}

      <section className="field-reports-summary">
        <div className="field-reports-stat-card field-reports-stat-card--warning">
          <span className="field-reports-stat-label">Submitted</span>
          <strong className="field-reports-stat-value">{stats.SUBMITTED}</strong>
        </div>
        <div className="field-reports-stat-card field-reports-stat-card--success">
          <span className="field-reports-stat-label">Verified</span>
          <strong className="field-reports-stat-value">{stats.VERIFIED}</strong>
        </div>
        <div className="field-reports-stat-card field-reports-stat-card--error">
          <span className="field-reports-stat-label">Rejected</span>
          <strong className="field-reports-stat-value">{stats.REJECTED}</strong>
        </div>
      </section>

      <section className="field-reports-register">
        <div className="field-reports-register-heading">
          <div>
            <span className="field-reports-section-kicker">REPORTS</span>
            <h2>All submissions</h2>
          </div>
          <span className="field-reports-total-indicator">
            {filteredReports.length}{" "}
            {filteredReports.length === 1 ? "report" : "reports"}
          </span>
        </div>

        <div className="field-reports-filters">
          {(["ALL", "SUBMITTED", "VERIFIED", "REJECTED"] as const).map(
            (value) => (
              <button
                key={value}
                type="button"
                className={`field-reports-filter-chip ${
                  filter === value ? "active" : ""
                }`}
                onClick={() => setFilter(value)}
              >
                {value === "ALL" ? "All" : value.charAt(0) + value.slice(1).toLowerCase()}
              </button>
            ),
          )}
        </div>

        {loading ? (
          <div className="field-reports-loading-panel">
            <span className="field-reports-loading-indicator" />
            <p>Loading reports...</p>
          </div>
        ) : filteredReports.length === 0 ? (
          <div className="field-reports-empty-state">
            <div className="field-reports-empty-icon" aria-hidden="true">▤</div>
            <h3>No reports{filter !== "ALL" ? ` with status ${filter.toLowerCase()}` : ""}</h3>
            <p>
              Field reports submitted by assignees will appear here.
            </p>
          </div>
        ) : (
          <div className="field-reports-list">
            {filteredReports.map((report) => (
              <div key={report.id} className="field-reports-card">
                <div className="field-reports-card-header">
                  <div>
                    <h3>
                      {report.assignment?.task?.title ? (
                        <Link
                          href={`/dashboard/campaigns/${campaignId}/tasks/${report.assignment.taskId}`}
                          className="field-reports-card-task-link"
                        >
                          {report.assignment.task.title}
                        </Link>
                      ) : (
                        "Unknown task"
                      )}
                    </h3>
                    <p className="field-reports-card-meta">
                      Submitted {formatDate(report.createdAt)}
                      {report.assignment?.personnel && (
                        <> · by {report.assignment.personnel.fullName}</>
                      )}
                      {report.assignment?.team && (
                        <> · team {report.assignment.team.name}</>
                      )}
                    </p>
                  </div>
                  <span
                    className={`field-reports-status-chip field-reports-status-chip--${report.status.toLowerCase()}`}
                  >
                    {report.status.charAt(0) + report.status.slice(1).toLowerCase()}
                  </span>
                </div>

                <p className="field-reports-card-summary">{report.summary}</p>

                {report.evidenceUrls && report.evidenceUrls.length > 0 && (
                  <div className="field-reports-evidence">
                    <span className="field-reports-evidence-label">Evidence</span>
                    <ul>
                      {report.evidenceUrls.map((url, idx) => (
                        <li key={idx}>
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {url}
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {report.status === "SUBMITTED" && can("field_reports.verify") && (
                  <div className="field-reports-card-actions">
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => verifyReport(report, "REJECTED")}
                      disabled={verifyingId === report.id}
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => verifyReport(report, "VERIFIED")}
                      disabled={verifyingId === report.id}
                    >
                      {verifyingId === report.id ? "Verifying..." : "Verify"}
                    </button>
                  </div>
                )}

                {report.status !== "SUBMITTED" && report.verifiedAt && (
                  <p className="field-reports-verified-meta">
                    {report.status === "VERIFIED" ? "Verified" : "Rejected"}{" "}
                    {formatDate(report.verifiedAt)}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}