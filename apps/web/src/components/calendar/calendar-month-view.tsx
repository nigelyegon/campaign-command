"use client";

import type { CalendarEvent } from "./calendar-types";
import { CalendarEventCard } from "./calendar-event-card";

type Props = {
  cursor: Date;
  events: CalendarEvent[];
  onSelect: (event: CalendarEvent) => void;
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function startOfGrid(d: Date) {
  const first = new Date(d.getFullYear(), d.getMonth(), 1);
  const day = first.getDay();
  const start = new Date(first);
  start.setDate(first.getDate() - day);
  start.setHours(0, 0, 0, 0);
  return start;
}

function sameDay(a: Date, b: Date) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function eventsForDay(events: CalendarEvent[], day: Date) {
  return events
    .filter((e) => sameDay(new Date(e.startsAt), day))
    .sort((a, b) => {
      if (a.allDay && !b.allDay) return -1;
      if (!a.allDay && b.allDay) return 1;
      return new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime();
    });
}

export function CalendarMonthView({ cursor, events, onSelect }: Props) {
  const today = new Date();
  const gridStart = startOfGrid(cursor);

  const days: Date[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    days.push(d);
  }

  const lastRow = days.slice(35);
  const trimmedDays = lastRow.every((d) => d.getMonth() !== cursor.getMonth())
    ? days.slice(0, 35)
    : days;

  return (
    <div className="cal-month">
      <div className="cal-month-weekdays">
        {WEEKDAYS.map((w) => (
          <span key={w} className="cal-month-weekday">
            {w}
          </span>
        ))}
      </div>

      <div className="cal-month-grid">
        {trimmedDays.map((day, idx) => {
          const inMonth = day.getMonth() === cursor.getMonth();
          const isToday = sameDay(day, today);
          const dayEvents = eventsForDay(events, day);
          const visible = dayEvents.slice(0, 3);
          const overflow = dayEvents.length - visible.length;

          return (
            <div
              key={idx}
              className={`cal-month-day ${inMonth ? "" : "cal-month-day-outside"} ${
                isToday ? "cal-month-day-today" : ""
              }`}
            >
              <div className="cal-month-day-number">
                {isToday ? (
                  <span className="cal-month-day-num-pill">{day.getDate()}</span>
                ) : (
                  day.getDate()
                )}
              </div>

              <div className="cal-month-day-events">
                {visible.map((ev) => (
                  <CalendarEventCard
                    key={ev.id}
                    event={ev}
                    compact
                    onSelect={onSelect}
                  />
                ))}
                {overflow > 0 && (
                  <span className="cal-month-more">+{overflow} more</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}