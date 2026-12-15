"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";

import { CalendarCreateFormTask } from "./calendar-create-form-task";
import { CalendarCreateFormActivity } from "./calendar-create-form-activity";
import { CalendarCreateFormPersonnel } from "./calendar-create-form-personnel";
import { CalendarCreateFormTeam } from "./calendar-create-form-team";

import type {
  CampaignOption,
  PersonnelOption,
  TeamOption,
  WardOption,
  ActivityOption,
} from "./calendar-types";

type Props = {
  cursor: Date;
  initialCampaignId: string;
  campaigns: CampaignOption[];
  onClose: () => void;
  onCreated: () => void;
};

type TabKey = "task" | "activity" | "personnel" | "team";

const TABS: Array<{ key: TabKey; label: string; permission: string }> = [
  { key: "task", label: "Task", permission: "tasks.create" },
  { key: "activity", label: "Activity", permission: "activities.create" },
  { key: "personnel", label: "Personnel", permission: "personnel.create" },
  { key: "team", label: "Team", permission: "teams.update" },
];

export function CalendarCreateModal({
  cursor,
  initialCampaignId,
  campaigns,
  onClose,
  onCreated,
}: Props) {
  const [campaignId, setCampaignId] = useState(initialCampaignId);
  const [tab, setTab] = useState<TabKey>("task");

  // Loaded context (per selected campaign)
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [wards, setWards] = useState<WardOption[]>([]);
  const [personnel, setPersonnel] = useState<PersonnelOption[]>([]);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [activities, setActivities] = useState<ActivityOption[]>([]);
  const [loadingContext, setLoadingContext] = useState(false);

  // Load campaign context when campaign changes
  useEffect(() => {
    if (!campaignId) {
      setPermissions(new Set());
      setWards([]);
      setPersonnel([]);
      setTeams([]);
      setActivities([]);
      return;
    }

    let cancelled = false;
    async function load() {
      setLoadingContext(true);
      try {
        const [permRes, personnelRes, teamsRes, activitiesRes] = await Promise.all([
          apiClient(`/campaigns/${campaignId}/permissions`),
          apiClient(`/campaigns/${campaignId}/personnel?limit=200&status=ACTIVE`),
          apiClient(`/campaigns/${campaignId}/teams?limit=200&status=ACTIVE`),
          apiClient(`/campaigns/${campaignId}/activities`),
        ]);

        if (cancelled) return;

        if (permRes.ok) {
          const body = await permRes.json();
          setPermissions(new Set(body.permissions ?? []));
        }

        if (personnelRes.ok) {
          const data = await personnelRes.json();
          const list: PersonnelOption[] = (data.data ?? []).map(
            (p: { id: string; fullName: string; status: string }) => ({
              id: p.id,
              fullName: p.fullName,
              status: p.status,
            }),
          );
          setPersonnel(list);
        }

        if (teamsRes.ok) {
          const data = await teamsRes.json();
          const list: TeamOption[] = (data.data ?? []).map(
            (t: { id: string; name: string; status: string }) => ({
              id: t.id,
              name: t.name,
              status: t.status,
            }),
          );
          setTeams(list);
        }

        if (activitiesRes.ok) {
          const data = await activitiesRes.json();
          const list: ActivityOption[] = Array.isArray(data)
            ? data.map((a: { id: string; title: string; status: string }) => ({
                id: a.id,
                title: a.title,
                status: a.status,
              }))
            : data.data ?? [];
          setActivities(list);
        }
      } catch {
        // silent
      } finally {
        if (!cancelled) setLoadingContext(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [campaignId]);

  // Load wards for the campaign (for task/activity forms)
  useEffect(() => {
    if (!campaignId) return;
    let cancelled = false;
    async function load() {
      try {
        const campRes = await apiClient(`/campaigns/${campaignId}`);
        if (!campRes.ok) return;
        const campaign = await campRes.json();
        if (cancelled) return;

        if (campaign.wardId) {
          const wRes = await apiClient(`/geography/wards/${campaign.wardId}`);
          if (wRes.ok) {
            const ward = await wRes.json();
            if (!cancelled) setWards([ward]);
          }
          return;
        }
        if (campaign.constituencyId) {
          const wRes = await apiClient(
            `/geography/constituencies/${campaign.constituencyId}/wards`,
          );
          if (wRes.ok) {
            const list = await wRes.json();
            if (!cancelled) setWards(list);
          }
        }
      } catch {
        // silent
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [campaignId]);

  const visibleTabs = TABS.filter(
    (t) => permissions.size === 0 || permissions.has(t.permission),
  );

  // Reset to Task if current tab becomes hidden
  useEffect(() => {
    if (visibleTabs.length > 0 && !visibleTabs.some((t) => t.key === tab)) {
      setTab(visibleTabs[0].key);
    }
  }, [visibleTabs, tab]);

  // Escape to close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleCreated = () => {
    onCreated();
    onClose();
  };

  return (
    <div
      className="cal-modal-overlay cal-create-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cal-create-title"
      onClick={onClose}
    >
      <div
        className="cal-modal cal-create"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="cal-modal-header">
          <div className="cal-modal-heading">
            <span className="cal-modal-kind cal-modal-kind-activity">
              CREATE
            </span>
            <h2 id="cal-create-title" className="cal-modal-title">
              New event on {cursor.toLocaleDateString(undefined, {
                month: "long",
                day: "numeric",
              })}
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

        {/* Campaign picker + tabs */}
        <div className="cal-create-controls">
          <div className="cal-create-campaign">
            <label htmlFor="cal-create-campaign-select">Campaign</label>
            <select
              id="cal-create-campaign-select"
              value={campaignId}
              onChange={(e) => setCampaignId(e.target.value)}
              disabled={!campaignId}
            >
              <option value="">Select a campaign</option>
              {campaigns.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="cal-create-tabs" role="tablist">
            {visibleTabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={tab === t.key}
                className={tab === t.key ? "cal-create-tab is-active" : "cal-create-tab"}
                onClick={() => setTab(t.key)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Form body */}
        <div className="cal-modal-body">
          {!campaignId ? (
            <div className="cal-create-empty">
              <p>Select a campaign to continue.</p>
            </div>
          ) : loadingContext ? (
            <div className="cal-create-loading">
              <span className="campaign-loading-indicator" />
              <p>Loading campaign context…</p>
            </div>
          ) : tab === "task" ? (
            <CalendarCreateFormTask
              campaignId={campaignId}
              cursor={cursor}
              wards={wards}
              activities={activities}
              personnel={personnel}
              teams={teams}
              onCancel={onClose}
              onCreated={handleCreated}
            />
          ) : tab === "activity" ? (
            <CalendarCreateFormActivity
              campaignId={campaignId}
              cursor={cursor}
              wards={wards}
              personnel={personnel}
              onCancel={onClose}
              onCreated={handleCreated}
            />
          ) : tab === "personnel" ? (
            <CalendarCreateFormPersonnel
              campaignId={campaignId}
              wards={wards}
              personnel={personnel}
              teams={teams}
              onClose={onClose}
              onChanged={onCreated}
            />
          ) : (
            <CalendarCreateFormTeam
              campaignId={campaignId}
              teams={teams}
              personnel={personnel}
              onClose={onClose}
              onChanged={onCreated}
            />
          )}
        </div>
      </div>
    </div>
  );
}
