"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";

type Notification = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
  metadata: Record<string, unknown> | null;
};

type Meta = { page: number; pageSize: number; total: number; totalPages: number };

const TYPE_LABELS: Record<string, string> = {
  TASK_ASSIGNED: "Task assigned",
  TASK_DUE_SOON: "Task due soon",
  ACTIVITY_ASSIGNED: "Activity assigned",
  ACTIVITY_STATUS_CHANGED: "Activity status",
  FIELD_REPORT_SUBMITTED: "Field report submitted",
  FIELD_REPORT_VERIFIED: "Field report verified",
  ROLE_ASSIGNED: "Role assigned",
  MENTION: "Mention",
  SYSTEM: "System",
};

function formatDate(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString();
}

export function NotificationsList() {
  const [items, setItems] = useState<Notification[]>([]);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "20",
      });
      if (unreadOnly) params.set("unreadOnly", "true");
      const res = await apiClient(`/notifications?${params.toString()}`);
      if (!res.ok) throw new Error("Unable to load notifications");
      const payload = await res.json();
      setItems(payload.data ?? []);
      setMeta(payload.meta ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load notifications");
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly]);

  useEffect(() => {
    load();
  }, [load]);

  const flash = (kind: "ok" | "err", text: string) => {
    setBanner({ kind, text });
    setTimeout(() => setBanner(null), 3000);
  };

  const markRead = async (id: string) => {
    try {
      const res = await apiClient(`/notifications/${id}/read`, { method: "PATCH" });
      if (!res.ok) throw new Error("Could not mark as read");
      setItems((prev) =>
        prev.map((n) =>
          n.id === id ? { ...n, readAt: new Date().toISOString() } : n,
        ),
      );
      if (unreadOnly) {
        setItems((prev) => prev.filter((n) => n.id !== id));
      }
    } catch (e) {
      flash("err", e instanceof Error ? e.message : "Could not mark as read");
    }
  };

  const markAllRead = async () => {
    try {
      const res = await apiClient("/notifications/read-all", { method: "PATCH" });
      if (!res.ok) throw new Error("Could not mark all read");
      const now = new Date().toISOString();
      setItems((prev) =>
        unreadOnly ? [] : prev.map((n) => ({ ...n, readAt: n.readAt ?? now })),
      );
      flash("ok", "All notifications marked as read");
    } catch (e) {
      flash("err", e instanceof Error ? e.message : "Could not mark all read");
    }
  };

  const handleRowClick = (n: Notification) => {
    if (!n.readAt) void markRead(n.id);
  };

  return (
    <section className="notifications-panel">
      <div className="notifications-toolbar">
        <div className="notifications-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={!unreadOnly}
            className={`notifications-tab ${!unreadOnly ? "active" : ""}`}
            onClick={() => {
              setUnreadOnly(false);
              setPage(1);
            }}
          >
            All
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={unreadOnly}
            className={`notifications-tab ${unreadOnly ? "active" : ""}`}
            onClick={() => {
              setUnreadOnly(true);
              setPage(1);
            }}
          >
            Unread only
          </button>
        </div>
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={markAllRead}
          disabled={items.every((n) => n.readAt)}
        >
          Mark all as read
        </button>
      </div>

      {banner && (
        <div
          className={`form-banner ${banner.kind === "ok" ? "form-banner-ok" : "form-banner-err"}`}
          role="status"
        >
          {banner.text}
        </div>
      )}

      {loading && <p className="page-hint">Loading notifications…</p>}
      {error && (
        <div className="form-banner form-banner-err" role="alert">
          {error}
        </div>
      )}

      {!loading && !error && items.length === 0 && (
        <div className="empty-state">
          <p>
            {unreadOnly
              ? "No unread notifications."
              : "You have no notifications yet."}
          </p>
        </div>
      )}

      {!loading && !error && items.length > 0 && (
        <ul className="notifications-list">
          {items.map((n) => {
            const unread = !n.readAt;
            const inner = (
              <>
                <div className="notification-head">
                  <span
                    className={`notification-dot ${unread ? "unread" : ""}`}
                    aria-hidden="true"
                  />
                  <span className="notification-type">
                    {TYPE_LABELS[n.type] ?? n.type}
                  </span>
                  <span className="notification-time">
                    {formatDate(n.createdAt)}
                  </span>
                </div>
                <div className="notification-title">{n.title}</div>
                {n.body && <div className="notification-body">{n.body}</div>}
              </>
            );

            return (
              <li
                key={n.id}
                className={`notification-row ${unread ? "unread" : ""}`}
              >
                {n.link ? (
                  <Link
                    href={n.link}
                    className="notification-inner"
                    onClick={() => handleRowClick(n)}
                  >
                    {inner}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="notification-inner"
                    onClick={() => handleRowClick(n)}
                  >
                    {inner}
                  </button>
                )}
                {unread && (
                  <button
                    type="button"
                    className="notification-mark"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      void markRead(n.id);
                    }}
                    aria-label="Mark as read"
                  >
                    ✓
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {meta && meta.totalPages > 1 && (
        <div className="pagination">
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span className="pagination-info">
            Page {meta.page} of {meta.totalPages}
          </span>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={page >= meta.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}