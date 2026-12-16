
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { apiClient } from "@/lib/api-client";
import { useCampaignWorkspace } from "@/providers/campaign-workspace-provider";

import "./reports.css";

type DateRange = {
  from: string;
  to: string;
};

type Overview = {
  campaignId: string;
  range: {
    from: string | null;
    to: string | null;
  };
  tasks: {
    total: number;
    byStatus: Record<string, number>;
    completionRate: number;
  };
  activities: {
    byStatus: Record<string, number>;
  };
  reports: {
    total: number;
    byStatus: Record<string, number>;
    verificationRate: number;
  };
  personnel: {
    active: number;
  };
  teams: {
    active: number;
  };
  wardsCovered: number;
};

type StatusCount = {
  status: string;
  count: number;
};

type WardActivity = {
  wardId: string | null;
  wardName: string | null;
  wardCode: string | null;
  count: number;
};

type PersonnelWorkload = {
  personnelId: string | null;
  fullName: string | null;
  phone: string | null;
  assignedTasks: number;
  verifiedTasks: number;
};

type TrendPoint = {
  bucket: string;
  tasks: number;
  activities: number;
  reports: number;
};

type Trends = {
  campaignId: string;
  granularity: "day" | "week" | "month";
  range: {
    from: string;
    to: string;
  };
  series: TrendPoint[];
};

type SectionState<T> = {
  data: T | null;
  loading: boolean;
  error: string;
  forbidden: boolean;
};

type AnalyticsData = {
  overview: SectionState<Overview>;
  tasks: SectionState<StatusCount[]>;
  wards: SectionState<WardActivity[]>;
  personnel: SectionState<PersonnelWorkload[]>;
  reports: SectionState<StatusCount[]>;
  trends: SectionState<Trends>;
};

const EMPTY_SECTION = {
  data: null,
  loading: false,
  error: "",
  forbidden: false,
};

const initialData: AnalyticsData = {
  overview: { ...EMPTY_SECTION },
  tasks: { ...EMPTY_SECTION },
  wards: { ...EMPTY_SECTION },
  personnel: { ...EMPTY_SECTION },
  reports: { ...EMPTY_SECTION },
  trends: { ...EMPTY_SECTION },
};

function dateInputValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function defaultDateRange(): DateRange {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 29);

  return {
    from: dateInputValue(from),
    to: dateInputValue(to),
  };
}

function formatLabel(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatNumber(value: number | undefined) {
  return (value ?? 0).toLocaleString();
}

function formatPercentage(value: number | undefined) {
  return `${Math.round((value ?? 0) * 100)}%`;
}

function formatBucket(value: string, granularity: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  if (granularity === "month") {
    return date.toLocaleDateString(undefined, {
      month: "short",
      year: "2-digit",
    });
  }

  if (granularity === "week") {
    return date.toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
    });
  }

  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

function queryString(range: DateRange, extra?: Record<string, string>) {
  const params = new URLSearchParams({
    from: range.from,
    to: range.to,
    ...extra,
  });

  return `?${params.toString()}`;
}

async function readError(response: Response, fallback: string) {
  try {
    const body = await response.json();

    if (Array.isArray(body.message)) {
      return body.message.join(", ");
    }

    return body.message || fallback;
  } catch {
    return fallback;
  }
}

async function fetchSection<T>(
  endpoint: string,
  fallback: string,
): Promise<SectionState<T>> {
  try {
    const response = await apiClient(endpoint);

    if (response.status === 403) {
      return {
        data: null,
        loading: false,
        error: "",
        forbidden: true,
      };
    }

    if (!response.ok) {
      throw new Error(await readError(response, fallback));
    }

    return {
      data: (await response.json()) as T,
      loading: false,
      error: "",
      forbidden: false,
    };
  } catch (error) {
    return {
      data: null,
      loading: false,
      error:
        error instanceof Error ? error.message : fallback,
      forbidden: false,
    };
  }
}

function LoadingState() {
  return (
    <div className="an-state" role="status">
      <span className="an-spinner" />
      <span>Loading analytics...</span>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="an-empty">
      <span className="an-empty-mark" aria-hidden="true">
        ◫
      </span>
      <p>{message}</p>
    </div>
  );
}

function SectionError({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="an-section-error" role="alert">
      <p>{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

function ForbiddenState() {
  return (
    <EmptyState message="You do not have permission to view this section." />
  );
}

function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();

  return (
    <span className={`an-status an-status-${normalized}`}>
      {formatLabel(status)}
    </span>
  );
}

function StatusBreakdown({
  items,
}: {
  items: StatusCount[];
}) {
  const total = items.reduce((sum, item) => sum + item.count, 0);

  if (!items.length) {
    return <EmptyState message="No status data for this period." />;
  }

  return (
    <div className="an-status-list">
      {items.map((item) => {
        const percentage =
          total > 0 ? (item.count / total) * 100 : 0;

        return (
          <div className="an-status-row" key={item.status}>
            <div className="an-status-row-heading">
              <StatusBadge status={item.status} />
              <strong>{formatNumber(item.count)}</strong>
            </div>

            <div
              className="an-progress-track"
              role="progressbar"
              aria-label={`${formatLabel(item.status)}: ${item.count}`}
              aria-valuenow={Math.round(percentage)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: `${percentage}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AnalyticsPanel({
  eyebrow,
  title,
  description,
  children,
  action,
  className = "",
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`an-panel ${className}`}>
      <div className="an-panel-heading">
        <div>
          {eyebrow && <span className="an-eyebrow">{eyebrow}</span>}
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action && <div className="an-panel-action">{action}</div>}
      </div>
      {children}
    </section>
  );
}

export default function ReportsPage() {
  const {
    campaign,
    selectedCampaignId,
    isLoading: workspaceLoading,
    isLoadingCampaign,
  } = useCampaignWorkspace();

  const [range, setRange] = useState<DateRange>(defaultDateRange);
  const [granularity, setGranularity] = useState<
    "day" | "week" | "month"
  >("day");

  const [data, setData] = useState<AnalyticsData>(initialData);
  const [loading, setLoading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [filterError, setFilterError] = useState("");

  const campaignName = campaign?.name || "Selected campaign";

  const loadAnalytics = useCallback(async () => {
    if (!selectedCampaignId) return;

    setLoading(true);
    setFilterError("");

    const base = `/analytics/campaigns/${selectedCampaignId}`;
    const rangeQuery = queryString(range);

    const requests = await Promise.all([
      fetchSection<Overview>(
        `${base}/overview${rangeQuery}`,
        "Unable to load campaign overview.",
      ),
      fetchSection<StatusCount[]>(
        `${base}/tasks-by-status${rangeQuery}`,
        "Unable to load task statuses.",
      ),
      fetchSection<WardActivity[]>(
        `${base}/activities-by-ward${rangeQuery}`,
        "Unable to load ward activity.",
      ),
      fetchSection<PersonnelWorkload[]>(
        `${base}/personnel-workload${rangeQuery}&limit=10`,
        "Unable to load personnel workload.",
      ),
      fetchSection<StatusCount[]>(
        `${base}/reports-by-status${rangeQuery}`,
        "Unable to load field report statuses.",
      ),
      fetchSection<Trends>(
        `${base}/trends${queryString(range, { granularity })}`,
        "Unable to load campaign trends.",
      ),
    ]);

    setData({
      overview: requests[0],
      tasks: requests[1],
      wards: requests[2],
      personnel: requests[3],
      reports: requests[4],
      trends: requests[5],
    });

    setLoading(false);
  }, [selectedCampaignId, range, granularity]);

  useEffect(() => {
    if (!selectedCampaignId) {
      setData(initialData);
      return;
    }

    let cancelled = false;

    async function load() {
      setLoading(true);
      setFilterError("");

      const base = `/analytics/campaigns/${selectedCampaignId}`;
      const rangeQuery = queryString(range);

      const requests = await Promise.all([
        fetchSection<Overview>(
          `${base}/overview${rangeQuery}`,
          "Unable to load campaign overview.",
        ),
        fetchSection<StatusCount[]>(
          `${base}/tasks-by-status${rangeQuery}`,
          "Unable to load task statuses.",
        ),
        fetchSection<WardActivity[]>(
          `${base}/activities-by-ward${rangeQuery}`,
          "Unable to load ward activity.",
        ),
        fetchSection<PersonnelWorkload[]>(
          `${base}/personnel-workload${rangeQuery}&limit=10`,
          "Unable to load personnel workload.",
        ),
        fetchSection<StatusCount[]>(
          `${base}/reports-by-status${rangeQuery}`,
          "Unable to load field report statuses.",
        ),
        fetchSection<Trends>(
          `${base}/trends${queryString(range, { granularity })}`,
          "Unable to load campaign trends.",
        ),
      ]);

      if (!cancelled) {
        setData({
          overview: requests[0],
          tasks: requests[1],
          wards: requests[2],
          personnel: requests[3],
          reports: requests[4],
          trends: requests[5],
        });
        setLoading(false);
      }
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [selectedCampaignId, range, granularity, reloadKey]);

  const trendData = useMemo(() => {
    return (data.trends.data?.series ?? []).map((point) => ({
      ...point,
      label: formatBucket(
        point.bucket,
        data.trends.data?.granularity ?? granularity,
      ),
    }));
  }, [data.trends.data, granularity]);

  const overview = data.overview.data;

  const taskStatusItems = data.tasks.data ?? [];
  const reportStatusItems = data.reports.data ?? [];
  const wardItems = data.wards.data ?? [];
  const personnelItems = data.personnel.data ?? [];

  const handleApplyRange = () => {
    if (!range.from || !range.to) {
      setFilterError("Select both a start date and an end date.");
      return;
    }

    if (range.from > range.to) {
      setFilterError("The start date cannot be after the end date.");
      return;
    }

    setFilterError("");
    setReloadKey((current) => current + 1);
  };

  const handleRetry = () => {
    setReloadKey((current) => current + 1);
  };

  if (workspaceLoading || isLoadingCampaign) {
    return (
      <div className="an-page-loading">
        <span className="an-spinner" />
        <p>Preparing campaign analytics...</p>
      </div>
    );
  }

  if (!selectedCampaignId) {
    return (
      <main className="an-page">
        <header className="an-page-header">
          <div>
            <span className="an-eyebrow">CAMPAIGN COMMAND / REPORTS</span>
            <h1>Reports &amp; Analytics</h1>
            <p>Select a campaign to view its performance and field activity.</p>
          </div>
        </header>
        <EmptyState message="No campaign is currently selected in your workspace." />
      </main>
    );
  }

  return (
    <main className="an-page">
      <header className="an-page-header">
        <div>
          <span className="an-eyebrow">
            CAMPAIGN COMMAND / REPORTS &amp; ANALYTICS
          </span>
          <h1>Reports &amp; Analytics</h1>
          <p>
            Monitor campaign performance, field activity and operational
            reporting for <strong>{campaignName}</strong>.
          </p>
        </div>

        <button
          type="button"
          className="an-refresh-button"
          onClick={handleRetry}
          disabled={loading}
        >
          <span aria-hidden="true">↻</span>
          Refresh data
        </button>
      </header>

      <section className="an-filter-bar">
        <div className="an-filter-context">
          <span className="an-filter-icon" aria-hidden="true">◷</span>
          <div>
            <strong>Reporting period</strong>
            <small>Choose the period used by campaign analytics.</small>
          </div>
        </div>

        <div className="an-filter-controls">
          <label>
            <span>From</span>
            <input
              type="date"
              value={range.from}
              max={range.to || undefined}
              onChange={(event) =>
                setRange((current) => ({
                  ...current,
                  from: event.target.value,
                }))
              }
            />
          </label>

          <label>
            <span>To</span>
            <input
              type="date"
              value={range.to}
              min={range.from || undefined}
              max={dateInputValue(new Date())}
              onChange={(event) =>
                setRange((current) => ({
                  ...current,
                  to: event.target.value,
                }))
              }
            />
          </label>

          <button
            type="button"
            className="an-apply-button"
            onClick={handleApplyRange}
            disabled={loading}
          >
            Apply
          </button>
        </div>

        {filterError && (
          <p className="an-filter-error" role="alert">
            {filterError}
          </p>
        )}
      </section>

      {loading && (
        <div className="an-loading-strip" role="status">
          <span className="an-spinner" />
          Updating analytics...
        </div>
      )}

      <section className="an-kpi-grid">
        <article className="an-kpi an-kpi-featured">
          <span className="an-kpi-label">Total tasks</span>
          {data.overview.loading ? (
            <span className="an-kpi-skeleton" />
          ) : data.overview.forbidden ? (
            <strong className="an-kpi-value">Restricted</strong>
          ) : (
            <strong className="an-kpi-value">
              {formatNumber(overview?.tasks.total)}
            </strong>
          )}
          <span className="an-kpi-caption">Tasks in selected period</span>
          <span className="an-kpi-symbol" aria-hidden="true">▤</span>
        </article>

        <article className="an-kpi">
          <span className="an-kpi-label">Task completion</span>
          <strong className="an-kpi-value">
            {data.overview.forbidden
              ? "Restricted"
              : formatPercentage(overview?.tasks.completionRate)}
          </strong>
          <span className="an-kpi-caption">Verified tasks / total tasks</span>
        </article>

        <article className="an-kpi">
          <span className="an-kpi-label">Field reports</span>
          <strong className="an-kpi-value">
            {data.overview.forbidden
              ? "Restricted"
              : formatNumber(overview?.reports.total)}
          </strong>
          <span className="an-kpi-caption">
            {data.overview.forbidden
              ? "Permission required"
              : `Verification rate: ${formatPercentage(overview?.reports.verificationRate)}`}
          </span>
        </article>

        <article className="an-kpi">
          <span className="an-kpi-label">Active personnel</span>
          <strong className="an-kpi-value">
            {data.overview.forbidden
              ? "Restricted"
              : formatNumber(overview?.personnel.active)}
          </strong>
          <span className="an-kpi-caption">Campaign-wide count</span>
        </article>

        <article className="an-kpi">
          <span className="an-kpi-label">Active teams</span>
          <strong className="an-kpi-value">
            {data.overview.forbidden
              ? "Restricted"
              : formatNumber(overview?.teams.active)}
          </strong>
          <span className="an-kpi-caption">Campaign-wide count</span>
        </article>

        <article className="an-kpi">
          <span className="an-kpi-label">Campaign wards</span>
          <strong className="an-kpi-value">
            {data.overview.forbidden
              ? "Restricted"
              : formatNumber(overview?.wardsCovered)}
          </strong>
          <span className="an-kpi-caption">Wards assigned to campaign</span>
        </article>
      </section>

      {data.overview.error && (
        <SectionError
          message={data.overview.error}
          onRetry={handleRetry}
        />
      )}

      <div className="an-main-grid">
        <AnalyticsPanel
          eyebrow="PERFORMANCE OVER TIME"
          title="Campaign activity trends"
          description="Tasks, activities and field reports recorded during the selected period."
          className="an-trend-panel"
          action={
            <select
              className="an-granularity-select"
              value={granularity}
              onChange={(event) =>
                setGranularity(
                  event.target.value as "day" | "week" | "month",
                )
              }
              aria-label="Trend granularity"
            >
              <option value="day">Daily</option>
              <option value="week">Weekly</option>
              <option value="month">Monthly</option>
            </select>
          }
        >
          {data.trends.loading ? (
            <LoadingState />
          ) : data.trends.forbidden ? (
            <ForbiddenState />
          ) : data.trends.error ? (
            <SectionError
              message={data.trends.error}
              onRetry={handleRetry}
            />
          ) : trendData.length === 0 ? (
            <EmptyState message="No trend data is available for this period." />
          ) : (
            <>
              <div className="an-chart-legend">
                <span><i className="an-legend-tasks" />Tasks</span>
                <span><i className="an-legend-activities" />Activities</span>
                <span><i className="an-legend-reports" />Reports</span>
              </div>

              <div className="an-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={trendData}
                    margin={{ top: 10, right: 12, left: -16, bottom: 4 }}
                  >
                    <CartesianGrid
                      stroke="#edf1ed"
                      strokeDasharray="4 4"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#7b887f", fontSize: 11 }}
                      minTickGap={24}
                    />
                    <YAxis
                      allowDecimals={false}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#7b887f", fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={{
                        border: "1px solid #e6ebe7",
                        borderRadius: 9,
                        fontSize: 12,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="tasks"
                      name="Tasks"
                      stroke="#286347"
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{ r: 5 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="activities"
                      name="Activities"
                      stroke="#d39b45"
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{ r: 5 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="reports"
                      name="Reports"
                      stroke="#6688a5"
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </AnalyticsPanel>

        <AnalyticsPanel
          eyebrow="TASK MANAGEMENT"
          title="Tasks by status"
          description="Distribution of tasks in the selected period."
        >
          {data.tasks.loading ? (
            <LoadingState />
          ) : data.tasks.forbidden ? (
            <ForbiddenState />
          ) : data.tasks.error ? (
            <SectionError message={data.tasks.error} onRetry={handleRetry} />
          ) : (
            <StatusBreakdown items={taskStatusItems} />
          )}
        </AnalyticsPanel>

        <AnalyticsPanel
          eyebrow="FIELD REPORTING"
          title="Reports by status"
          description="Field report review and verification distribution."
        >
          {data.reports.loading ? (
            <LoadingState />
          ) : data.reports.forbidden ? (
            <ForbiddenState />
          ) : data.reports.error ? (
            <SectionError message={data.reports.error} onRetry={handleRetry} />
          ) : (
            <StatusBreakdown items={reportStatusItems} />
          )}
        </AnalyticsPanel>

        <AnalyticsPanel
          eyebrow="GEOGRAPHIC ACTIVITY"
          title="Activities by ward"
          description="Recorded activities grouped by ward."
          className="an-ward-panel"
        >
          {data.wards.loading ? (
            <LoadingState />
          ) : data.wards.forbidden ? (
            <ForbiddenState />
          ) : data.wards.error ? (
            <SectionError message={data.wards.error} onRetry={handleRetry} />
          ) : wardItems.length === 0 ? (
            <EmptyState message="No ward activity recorded for this period." />
          ) : (
            <div className="an-table-wrap">
              <table className="an-table">
                <thead>
                  <tr>
                    <th>Ward</th>
                    <th>Code</th>
                    <th className="an-align-right">Activities</th>
                  </tr>
                </thead>
                <tbody>
                  {wardItems.map((item, index) => (
                    <tr key={item.wardId ?? `${item.wardName}-${index}`}>
                      <td>
                        <strong>{item.wardName || "Unassigned ward"}</strong>
                      </td>
                      <td>{item.wardCode || "—"}</td>
                      <td className="an-align-right">
                        <strong>{formatNumber(item.count)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AnalyticsPanel>

        <AnalyticsPanel
          eyebrow="TEAM CAPACITY"
          title="Personnel workload"
          description="Assigned and verified tasks for personnel returned by the workload report."
          className="an-personnel-panel"
        >
          {data.personnel.loading ? (
            <LoadingState />
          ) : data.personnel.forbidden ? (
            <ForbiddenState />
          ) : data.personnel.error ? (
            <SectionError
              message={data.personnel.error}
              onRetry={handleRetry}
            />
          ) : personnelItems.length === 0 ? (
            <EmptyState message="No personnel workload data is available." />
          ) : (
            <div className="an-table-wrap">
              <table className="an-table">
                <thead>
                  <tr>
                    <th>Personnel</th>
                    <th className="an-align-right">Assigned</th>
                    <th className="an-align-right">Verified</th>
                  </tr>
                </thead>
                <tbody>
                  {personnelItems.map((person, index) => (
                    <tr
                      key={
                        person.personnelId ??
                        `${person.fullName}-${index}`
                      }
                    >
                      <td>
                        <div className="an-person-cell">
                          <span className="an-person-avatar">
                            {(person.fullName || "?")
                              .trim()
                              .charAt(0)
                              .toUpperCase()}
                          </span>
                          <span>
                            <strong>{person.fullName || "Unknown personnel"}</strong>
                            {person.phone && <small>{person.phone}</small>}
                          </span>
                        </div>
                      </td>
                      <td className="an-align-right">
                        {formatNumber(person.assignedTasks)}
                      </td>
                      <td className="an-align-right">
                        {formatNumber(person.verifiedTasks)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AnalyticsPanel>
      </div>

      <footer className="an-footer">
        <span>CAMPAIGN COMMAND</span>
        <span>Reports &amp; Analytics · {campaignName}</span>
      </footer>
    </main>
  );
}
