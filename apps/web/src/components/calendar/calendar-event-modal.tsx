"use client";

import { useEffect } from "react";
import Link from "next/link";
import type { CalendarEvent } from "./calendar-types";

type Props = {
  event: CalendarEvent | null;
  onClose: () => void;
};

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0))
    .join("")
    .toUpperCase();
}

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

function statusClass(status: string) {
  const s = status.toUpperCase();
  if (s === "VERIFIED" || s === "COMPLETED") return "cal-status cal-status-done";
  if (s === "SUBMITTED" || s === "ACTIVE") return "cal-status cal-status-active";
  if (s === "CANCELLED" || s === "INACTIVE") return "cal-status cal-status-muted";
  if (s === "IN_PROGRESS" || s === "PLANNED") return "cal-status cal-status-info";
  return "cal-status cal-status-draft";
}

export function CalendarEventModal({ event, onClose }: Props) {
  // Close on Escape
  useEffect(() => {
    if (!event) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [event, onClose]);

  if (!event) return null;

  const isTask = event.kind === "task";
  const kindLabel = isTask ? "Task" : "Activity";
  const timeRange = event.allDay
    ? "All day"
    : event.endsAt
      ? `${formatTime(event.startsAt)} — ${formatTime(event.endsAt)}`
      : formatTime(event.startsAt);

  return (
    <div
      className="cal-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cal-modal-title"
      onClick={onClose}
    >
      <div
        className="cal-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="cal-modal-header">
          <div className="cal-modal-heading">
            <span className={`cal-modal-kind cal-modal-kind-${event.kind}`}>
              {kindLabel}
            </span>
            <h2 id="cal-modal-title" className="cal-modal-title">
              {event.title}
            </h2>
          </div>

          <button
            type="button"
            className="cal-modal-close"
            onClick={onClose}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {/* Body */}
        <div className="cal-modal-body">
          {/* Status + campaign row */}
          <div className="cal-modal-row">
            <div className="cal-modal-field">
              <span className="cal-modal-label">Status</span>
              <span className={statusClass(event.status)}>
                {event.status.replaceAll("_", " ").toLowerCase()}
              </span>
            </div>

            <div className="cal-modal-field">
              <span className="cal-modal-label">Campaign</span>
              <Link
                href={`/dashboard/campaigns/${event.campaign.id}`}
                className="cal-modal-link"
              >
                {event.campaign.name}
              </Link>
            </div>
          </div>

          {/* Date & time */}
          <div className="cal-modal-block">
            <span className="cal-modal-label">When</span>
            <div className="cal-modal-date">
              <span className="cal-modal-date-icon" aria-hidden="true">▦</span>
              <div>
                <strong>{formatDate(event.startsAt)}</strong>
                <span>{timeRange}</span>
              </div>
            </div>
          </div>

          {/* Location / ward */}
          {event.wardName && (
            <div className="cal-modal-block">
              <span className="cal-modal-label">Location</span>
              <div className="cal-modal-date">
                <span className="cal-modal-date-icon" aria-hidden="true">⌖</span>
                <div>
                  <strong>{event.wardName}</strong>
                  <span>Ward</span>
                </div>
              </div>
            </div>
          )}

          {/* Linked activity (for tasks) */}
          {event.activityTitle && (
            <div className="cal-modal-block">
              <span className="cal-modal-label">Linked activity</span>
              <div className="cal-modal-date">
                <span className="cal-modal-date-icon" aria-hidden="true">▤</span>
                <div>
                  <strong>{event.activityTitle}</strong>
                </div>
              </div>
            </div>
          )}

          {/* Assignees */}
          {event.assignees.length > 0 && (
            <div className="cal-modal-block">
              <span className="cal-modal-label">
                Assigned to ({event.assignees.length})
              </span>
              <div className="cal-modal-assignees">
                {event.assignees.map((a) => (
                  <div key={`${a.kind}-${a.id}`} className="cal-modal-assignee">
                    {a.kind === "personnel" ? (
                      <>
                        <span
                          className={`cal-avatar ${
                            a.status === "ACTIVE" ? "" : "cal-avatar-muted"
                          }`}
                        >
                          {initials(a.name)}
                        </span>
                        <div>
                          <strong>{a.name}</strong>
                          <span>{a.status.toLowerCase()}</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <span className="cal-avatar cal-avatar-team">T</span>
                        <div>
                          <strong>{a.name}</strong>
                          <span>
                            Team · {a.memberCount}{" "}
                            {a.memberCount === 1 ? "member" : "members"}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {event.assignees.length === 0 && (
            <div className="cal-modal-block">
              <span className="cal-modal-label">Assigned to</span>
              <p className="cal-modal-empty">No one is assigned yet.</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="cal-modal-footer">
          <button
            type="button"
            className="campaign-secondary-button"
            onClick={onClose}
          >
            Close
          </button>
          <Link
            href={event.href}
            className="campaign-primary-button"
          >
            Open {kindLabel.toLowerCase()} <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
    </div>
  );
}