"use client";

import { useMemo } from "react";
import type { CalendarEvent } from "./calendar-types";

type Props = {
    cursor: Date;
    onSelect: (d: Date) => void;
    events: CalendarEvent[];
};

function daysInMonth(d: Date) {
    return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

function startWeekday(d: Date) {
    return new Date(d.getFullYear(), d.getMonth(), 1).getDay();
}

export function CalendarMiniMonth({ cursor, onSelect, events }: Props) {
    const today = new Date();
    const days = daysInMonth(cursor);
    const startPad = startWeekday(cursor);

    const eventDays = useMemo(() => {
        const set = new Set<string>();
        for (const e of events) {
            const d = new Date(e.startsAt);
            set.add(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
        }
        return set;
    }, [events]);

    const cells: Array<{ day: number; date: Date; inMonth: boolean }> = [];
    for (let i = 0; i < startPad; i++) cells.push({ day: 0, date: new Date(0), inMonth: false });
    for (let day = 1; day <= days; day++) {
        const date = new Date(cursor.getFullYear(), cursor.getMonth(), day);
        cells.push({ day, date, inMonth: true });
    }

    const isToday = (d: Date) =>
        d.getDate() === today.getDate() &&
        d.getMonth() === today.getMonth() &&
        d.getFullYear() === today.getFullYear();

    return (
        <div className="cal-mini">
            <div className="cal-mini-heading">
                <span>
                    {cursor.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
                </span>
            </div>
            <div className="cal-mini-weekdays">
                {["S", "M", "T", "W", "T", "F", "S"].map((d, idx) => (
                    <span key={idx}>{d}</span>
                ))}
            </div>
            <div className="cal-mini-grid">
                {cells.map((cell, idx) => {
                    if (!cell.inMonth) return <span key={`pad-${idx}`} />;
                    const key = `${cell.date.getFullYear()}-${cell.date.getMonth()}-${cell.date.getDate()}`;
                    return (
                        <button
                            key={key}
                            type="button"
                            className={`cal-mini-day ${isToday(cell.date) ? "is-today" : ""} ${eventDays.has(key) ? "has-events" : ""}`}
                            onClick={() => onSelect(cell.date)}
                        >
                            {cell.day}
                            {eventDays.has(key) && <span className="cal-mini-dot" />}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}