"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";

import { CalendarToolbar } from "./calendar-toolbar";
import { CalendarMiniMonth } from "./calendar-mini-month";
import { CalendarMonthView } from "./calendar-month-view";
import { CalendarWeekView } from "./calendar-week-view";
import { CalendarEventModal } from "./calendar-event-modal";
import { CalendarCreateModal } from "./calendar-create-modal";

import type {
  CalendarEvent,
  CalendarEventResponse,
  CalendarFilters,
  CalendarView,
  CampaignOption,
  PersonnelOption,
  TeamOption,
} from "./calendar-types";

function startOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}
function endOfMonth(d: Date) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59);
}
function startOfWeek(d: Date) {
  const copy = new Date(d);
  copy.setDate(copy.getDate() - copy.getDay());
  copy.setHours(0, 0, 0, 0);
  return copy;
}
function endOfWeek(d: Date) {
  const s = startOfWeek(d);
  s.setDate(s.getDate() + 6);
  s.setHours(23, 59, 59, 999);
  return s;
}

export function CalendarPage() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [view, setView] = useState<CalendarView>(
    (searchParams.get("view") as CalendarView) || "month",
  );
  const [cursor, setCursor] = useState<Date>(() => {
    const d = searchParams.get("date");
    if (d) {
      const parsed = new Date(d);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    return new Date();
  });
  const [filters, setFilters] = useState<CalendarFilters>({
    campaignId: searchParams.get("campaignId") ?? "",
    personnelId: searchParams.get("personnelId") ?? "",
    teamId: searchParams.get("teamId") ?? "",
  });

  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);

  const [campaigns, setCampaigns] = useState<CampaignOption[]>([]);
  const [personnel, setPersonnel] = useState<PersonnelOption[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);

  // ── URL sync ─────────────────────────────────────────────────
  useEffect(() => {
    const params = new URLSearchParams();
    params.set("view", view);
    params.set("date", cursor.toISOString().slice(0, 10));
    if (filters.campaignId) params.set("campaignId", filters.campaignId);
    if (filters.personnelId) params.set("personnelId", filters.personnelId);
    if (filters.teamId) params.set("teamId", filters.teamId);
    router.replace(`/dashboard/calendar?${params.toString()}`, {
      scroll: false,
    });
  }, [view, cursor, filters, router]);

  // ── Load campaigns ────────────────────────────────────────────
  useEffect(() => {
    if (authLoading || !user) return;
    let cancelled = false;
    async function load() {
      try {
        const res = await apiClient("/campaigns");
        if (!res.ok) return;
        const data = await res.json();
        const list: CampaignOption[] = Array.isArray(data)
          ? data
          : data.data ?? [];
        if (!cancelled) setCampaigns(list);
      } catch {
        // silent
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  // ── Load personnel when campaign changes ─────────────────────
  const refreshPersonnel = useCallback(async () => {
    if (!filters.campaignId) {
      setPersonnel([]);
      return;
    }
    try {
      const res = await apiClient(
        `/campaigns/${filters.campaignId}/personnel?limit=200&status=ACTIVE`,
      );
      if (!res.ok) return;
      const data = await res.json();
      const list: PersonnelOption[] = (data.data ?? []).map(
        (p: { id: string; fullName: string; status: string }) => ({
          id: p.id,
          fullName: p.fullName,
          status: p.status,
        }),
      );
      setPersonnel(list);
    } catch {
      // silent
    }
  }, [filters.campaignId]);

  useEffect(() => {
    void refreshPersonnel();
  }, [refreshPersonnel]);

  // ── Load teams when campaign changes ─────────────────────────
  const refreshTeams = useCallback(async () => {
    if (!filters.campaignId) {
      setTeams([]);
      return;
    }
    try {
      const res = await apiClient(
        `/campaigns/${filters.campaignId}/teams?limit=200&status=ACTIVE`,
      );
      if (!res.ok) return;
      const data = await res.json();
      const list: TeamOption[] = (data.data ?? []).map(
        (t: { id: string; name: string; status: string }) => ({
          id: t.id,
          name: t.name,
          status: t.status,
        }),
      );
      setTeams(list);
    } catch {
      // silent
    }
  }, [filters.campaignId]);

  useEffect(() => {
    void refreshTeams();
  }, [refreshTeams]);

  // ── Date range ───────────────────────────────────────────────
  const range = useMemo(() => {
    if (view === "month") {
      return { from: startOfMonth(cursor), to: endOfMonth(cursor) };
    }
    return { from: startOfWeek(cursor), to: endOfWeek(cursor) };
  }, [view, cursor]);

  // ── Load events ──────────────────────────────────────────────
  const loadEvents = useCallback(async () => {
    if (authLoading || !user) return;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        from: range.from.toISOString(),
        to: range.to.toISOString(),
      });
      if (filters.campaignId) params.set("campaignId", filters.campaignId);
      if (filters.personnelId) params.set("personnelId", filters.personnelId);
      if (filters.teamId) params.set("teamId", filters.teamId);

      const res = await apiClient(`/calendar/events?${params.toString()}`);
      if (!res.ok) throw new Error("Unable to load events.");
      const data: CalendarEventResponse = await res.json();
      setEvents(data.events ?? []);
    } catch (err) {
      setEvents([]);
      setError(err instanceof Error ? err.message : "Unable to load events.");
    } finally {
      setLoading(false);
    }
  }, [authLoading, user, range, filters]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const shiftCursor = useCallback(
    (delta: -1 | 1) => {
      setCursor((c) => {
        const next = new Date(c);
        if (view === "month") {
          next.setMonth(next.getMonth() + delta);
        } else {
          next.setDate(next.getDate() + 7 * delta);
        }
        return next;
      });
    },
    [view],
  );

  const goToday = useCallback(() => setCursor(new Date()), []);

  // ── After create: refresh events + dropdowns ────────────────
  const handleCreated = useCallback(() => {
    void loadEvents();
    void refreshPersonnel();
    void refreshTeams();
  }, [loadEvents, refreshPersonnel, refreshTeams]);

  return (
    <main className="cal-page">
      <header className="cal-header">
        <div>
          <span className="cal-eyebrow">WORKSPACE</span>
          <h1>Calendar</h1>
          <p>
            Tasks, activities and field operations across your campaigns on one
            timeline.
          </p>
        </div>
        <button
          type="button"
          className="campaign-primary-button cal-create-btn"
          onClick={() => setShowCreateModal(true)}
        >
          <span aria-hidden="true">+</span>
          New event
        </button>
      </header>

      <div className="cal-layout">
        <aside className="cal-sidebar">
          <CalendarMiniMonth
            cursor={cursor}
            onSelect={(d) => setCursor(d)}
            events={events}
          />
          <CalendarToolbar
            filters={filters}
            onChangeFilters={setFilters}
            campaigns={campaigns}
            personnel={personnel}
            teams={teams}
          />
        </aside>

        <section className="cal-main">
          <div className="cal-main-header">
            <button
              type="button"
              className="cal-nav-btn"
              onClick={() => shiftCursor(-1)}
              aria-label="Previous"
            >
              ‹
            </button>
            <h2 className="cal-main-title">
              {view === "month"
                ? cursor.toLocaleDateString(undefined, {
                    month: "long",
                    year: "numeric",
                  })
                : `${startOfWeek(cursor).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })} — ${endOfWeek(cursor).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}`}
            </h2>
            <button
              type="button"
              className="cal-nav-btn"
              onClick={() => shiftCursor(1)}
              aria-label="Next"
            >
              ›
            </button>
            <button type="button" className="cal-today-btn" onClick={goToday}>
              Today
            </button>

            <div className="cal-view-switch" role="tablist">
              {(["month", "week"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="tab"
                  aria-selected={view === v}
                  className={
                    view === v ? "cal-view-tab is-active" : "cal-view-tab"
                  }
                  onClick={() => setView(v)}
                >
                  {v === "month" ? "Month" : "Week"}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="cal-error" role="alert">
              {error}
            </div>
          )}

          {loading ? (
            <div className="cal-loading">
              <span className="campaign-loading-indicator" />
              <p>Loading calendar…</p>
            </div>
          ) : view === "month" ? (
            <CalendarMonthView
              cursor={cursor}
              events={events}
              onSelect={setSelectedEvent}
            />
          ) : (
            <CalendarWeekView
              cursor={cursor}
              events={events}
              onSelect={setSelectedEvent}
            />
          )}
        </section>
      </div>

      <CalendarEventModal
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
      />

      {showCreateModal && (
        <CalendarCreateModal
          cursor={cursor}
          initialCampaignId={filters.campaignId}
          campaigns={campaigns}
          onClose={() => setShowCreateModal(false)}
          onCreated={handleCreated}
        />
      )}
    </main>
  );
}