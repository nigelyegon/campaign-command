"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { useAuth } from "@/providers/auth-provider";

type CampaignPermissionsResponse = {
  campaignId: string;
  permissions: string[];
};

type TabItem = {
  label: string;
  path: string;
  permission: string | string[] | null;
};

// Only include sub-routes that exist today. Add more as each page is built.
const TABS: TabItem[] = [
  { label: "Overview", path: "", permission: "campaign.view" },
  { label: "Personnel", path: "/personnel", permission: "personnel.view" },
  { label: "Teams", path: "/teams", permission: "teams.view" },
  { label: "Activities", path: "/activities", permission: "activities.view" },
  { label: "Tasks", path: "/tasks", permission: "tasks.view" },
  { label: "Field Reports", path: "/field-reports", permission: "field_reports.view" },
  {
    label: "Settings",
    path: "/settings",
    permission: [
      "access.roles.view",
      "access.memberships.view",
      "access.roles.assign",
    ],
  },
];

export default function CampaignLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const params = useParams<{ id: string }>();
  const pathname = usePathname();
  const { user, isLoading: authLoading } = useAuth();

  const campaignId = params?.id ?? "";
  const basePath = `/dashboard/campaigns/${campaignId}`;

  const [permissions, setPermissions] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (authLoading || !user || !campaignId) return;

    let cancelled = false;

    async function loadPermissions() {
      try {
        const res = await apiClient(`/campaigns/${campaignId}/permissions`);
        if (!res.ok) return;
        const body: CampaignPermissionsResponse = await res.json();
        if (!cancelled) {
          setPermissions(new Set(body.permissions ?? []));
        }
      } catch {
        // Failures just mean the tab bar renders nothing beyond Overview
      }
    }

    void loadPermissions();

    return () => {
      cancelled = true;
    };
  }, [authLoading, user, campaignId]);

  const isActive = (path: string) => {
    const fullPath = `${basePath}${path}`;
    if (path === "") return pathname === basePath;
    return pathname === fullPath || pathname.startsWith(`${fullPath}/`);
  };

  const visibleTabs = TABS.filter((tab) => {
    if (!tab.permission) return true;

    const requiredPermissions = Array.isArray(tab.permission)
      ? tab.permission
      : [tab.permission];

    return requiredPermissions.some((permission) =>
      permissions.has(permission),
    );
  });

  return (
    <div className="cd-page">
      {/* <nav className="campaign-tabs" aria-label="Campaign sections">
        {visibleTabs.map((tab) => (
          <Link
            key={tab.path || "overview"}
            href={`${basePath}${tab.path}`}
            className={`campaign-tab ${isActive(tab.path) ? "active" : ""}`}
            aria-current={isActive(tab.path) ? "page" : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </nav> */}
      <nav className="cd-tabs" role="tablist" aria-label="Campaign sections">
        {visibleTabs.map((tab) => (
          <Link
            key={tab.path || "overview"}
            href={`${basePath}${tab.path}`}
            className={isActive(tab.path) ? "cd-tab is-active" : "cd-tab"}
            aria-current={isActive(tab.path) ? "page" : undefined}
          >
            {tab.label}
          </Link>
        ))}
      </nav>

      {children}
    </div>
  );
}
