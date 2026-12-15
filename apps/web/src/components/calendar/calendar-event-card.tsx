"use client";

import type { CalendarEvent, CalendarAssignee } from "./calendar-types";

type Props = {
  event: CalendarEvent;
  compact?: boolean;
  onSelect: (event: CalendarEvent) => void;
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
  if (s === "CANCELLED" || s === "INACTIVE")
    return "cal-status cal-status-muted";
  if (s === "IN_PROGRESS" || s === "PLANNED")
    return "cal-status cal-status-info";
  return "cal-status cal-status-draft";
}

function eventClass(event: CalendarEvent) {
  return event.kind === "task"
    ? "cal-event cal-event-task"
    : "cal-event cal-event-activity";
}

export function CalendarEventCard({
  event,
  compact = false,
  onSelect,
}: Props) {
  const assignees = event.assignees;
  const visible = assignees.slice(0, 2);
  const overflow = assignees.length - visible.length;

  const timeLabel = event.allDay
    ? "All day"
    : event.endsAt
      ? `${formatTime(event.startsAt)} – ${formatTime(event.endsAt)}`
      : formatTime(event.startsAt);

  if (compact) {
    return (
      <button
        type="button"
        className={`${eventClass(event)} cal-event-compact`}
        title={`${event.title} · ${timeLabel}`}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(event);
        }}
      >
        <span className="cal-event-compact-bar" aria-hidden="true" />
        <span className="cal-event-compact-title">{event.title}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      className={eventClass(event)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(event);
      }}
    >
      <span className="cal-event-bar" aria-hidden="true" />

      <div className="cal-event-body">
        <div className="cal-event-top">
          <span className="cal-event-time">{timeLabel}</span>
          <span className={statusClass(event.status)}>
            {event.status.replaceAll("_", " ").toLowerCase()}
          </span>
        </div>

        <strong className="cal-event-title">{event.title}</strong>

        {event.wardName && (
          <span className="cal-event-ward">⌖ {event.wardName}</span>
        )}

        {assignees.length > 0 && (
          <div className="cal-event-avatars" aria-label="Assignees">
            {visible.map((a, idx) => (
              <AssigneeAvatar key={idx} assignee={a} />
            ))}
            {overflow > 0 && (
              <span className="cal-avatar cal-avatar-overflow">+{overflow}</span>
            )}
          </div>
        )}
      </div>
    </button>
  );
}

function AssigneeAvatar({ assignee }: { assignee: CalendarAssignee }) {
  if (assignee.kind === "personnel") {
    return (
      <span
        className={`cal-avatar ${
          assignee.status === "ACTIVE" ? "" : "cal-avatar-muted"
        }`}
        title={assignee.name}
      >
        {initials(assignee.name)}
      </span>
    );
  }

  return (
    <span
      className="cal-avatar cal-avatar-team"
      title={`${assignee.name} · ${assignee.memberCount} ${
        assignee.memberCount === 1 ? "member" : "members"
      }`}
    >
      T
    </span>
  );
}