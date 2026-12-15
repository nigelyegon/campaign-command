"use client";

import { useMemo } from "react";
import type { CalendarEvent } from "./calendar-types";
import { CalendarEventCard } from "./calendar-event-card";

type Props = {
  cursor: Date;
  events: CalendarEvent[];
  onSelect: (event: CalendarEvent) => void;
};

const HOURS = Array.from({ length: 13 }, (_, i) => i + 8); // 8AM → 8PM
const HOUR_HEIGHT = 60; // px per hour

function startOfWeek(d: Date) {
  const s = new Date(d);
  s.setDate(d.getDate() - d.getDay());
  s.setHours(0, 0, 0, 0);
  return s;
}

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function minutesFromMidnight(iso: string) {
  const d = new Date(iso);
  return d.getHours() * 60 + d.getMinutes();
}

type PositionedEvent = {
  event: CalendarEvent;
  top: number;
  height: number;
  column: number;
  columns: number;
};

function positionEventsForDay(
  events: CalendarEvent[],
  day: Date,
): PositionedEvent[] {
  const dayEvents = events.filter((e) => {
    if (e.allDay) return false;
    return sameDay(new Date(e.startsAt), day);
  });

  const intervals = dayEvents.map((e) => {
    const start = minutesFromMidnight(e.startsAt);
    const end = e.endsAt
      ? Math.max(minutesFromMidnight(e.endsAt), start + 30)
      : start + 45;
    return { event: e, start, end };
  });

  intervals.sort((a, b) => a.start - b.start);

  const positioned: PositionedEvent[] = [];
  const active: typeof intervals = [];

  for (const iv of intervals) {
    while (active.length > 0 && active[0].end <= iv.start) {
      active.shift();
    }

    const column = active.length;
    const maxColumns = active.length + 1;
    active.push(iv);

    positioned.push({
      event: iv.event,
      top: (iv.start / 60) * HOUR_HEIGHT,
      height: ((iv.end - iv.start) / 60) * HOUR_HEIGHT,
      column,
      columns: maxColumns,
    });
  }

  const groups: PositionedEvent[][] = [];
  let currentGroup: PositionedEvent[] = [];

  for (const ev of positioned) {
    if (currentGroup.length === 0) {
      currentGroup.push(ev);
    } else {
      const lastEnd = Math.max(...currentGroup.map((g) => g.top + g.height));
      if (ev.top < lastEnd) {
        currentGroup.push(ev);
      } else {
        groups.push(currentGroup);
        currentGroup = [ev];
      }
    }
  }
  if (currentGroup.length > 0) groups.push(currentGroup);

  for (const group of groups) {
    const maxCols = Math.max(...group.map((g) => g.columns));
    for (const g of group) {
      g.columns = maxCols;
    }
  }

  return positioned;
}

export function CalendarWeekView({ cursor, events, onSelect }: Props) {
  const today = new Date();
  const weekStart = startOfWeek(cursor);

  const days = useMemo(() => {
    const out: Date[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      out.push(d);
    }
    return out;
  }, [weekStart]);

  const allDayByDay = useMemo(() => {
    return days.map((day) =>
      events.filter((e) => e.allDay && sameDay(new Date(e.startsAt), day)),
    );
  }, [days, events]);

  const hasAllDay = allDayByDay.some((d) => d.length > 0);

  return (
    <div className="cal-week">
      <div className="cal-week-header">
        <div className="cal-week-corner" />
        {days.map((day, idx) => {
          const isToday = sameDay(day, today);
          return (
            <div
              key={idx}
              className={`cal-week-day-head ${
                isToday ? "cal-week-day-head-today" : ""
              }`}
            >
              <span className="cal-week-day-name">
                {day.toLocaleDateString(undefined, { weekday: "short" })}
              </span>
              <span className="cal-week-day-num">{day.getDate()}</span>
            </div>
          );
        })}
      </div>

      {hasAllDay && (
        <div className="cal-week-allday">
          <div className="cal-week-allday-label">All day</div>
          {allDayByDay.map((dayEvents, idx) => (
            <div key={idx} className="cal-week-allday-cell">
              {dayEvents.map((ev) => (
                <CalendarEventCard
                  key={ev.id}
                  event={ev}
                  compact
                  onSelect={onSelect}
                />
              ))}
            </div>
          ))}
        </div>
      )}

      <div className="cal-week-grid-wrap">
        <div className="cal-week-axis">
          {HOURS.map((h) => (
            <div
              key={h}
              className="cal-week-hour"
              style={{ height: HOUR_HEIGHT }}
            >
              <span>
                {h === 12 ? "12PM" : h > 12 ? `${h - 12}PM` : `${h}AM`}
              </span>
            </div>
          ))}
        </div>

        <div className="cal-week-columns">
          {days.map((day, idx) => {
            const positioned = positionEventsForDay(events, day);
            const isToday = sameDay(day, today);
            return (
              <div
                key={idx}
                className={`cal-week-col ${
                  isToday ? "cal-week-col-today" : ""
                }`}
                style={{ height: HOURS.length * HOUR_HEIGHT }}
              >
                {HOURS.map((h) => (
                  <div
                    key={h}
                    className="cal-week-cell"
                    style={{ height: HOUR_HEIGHT }}
                  />
                ))}

                {positioned.map((p) => {
                  const widthPct = 100 / p.columns;
                  const leftPct = p.column * widthPct;
                  return (
                    <div
                      key={p.event.id}
                      className="cal-week-event-wrap"
                      style={{
                        top: p.top,
                        height: Math.max(p.height, 28),
                        left: `calc(${leftPct}% + 2px)`,
                        width: `calc(${widthPct}% - 4px)`,
                      }}
                    >
                      <CalendarEventCard event={p.event} onSelect={onSelect} />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}