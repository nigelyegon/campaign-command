
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import Image from "next/image";

import { useAuth } from "@/providers/auth-provider";
import { NotificationsBell } from "@/components/notifications/notifications-bell";
import { useCampaignWorkspace } from "@/providers/campaign-workspace-provider";
import { apiClient } from "@/lib/api-client";

type NavChild = {
  label: string;
  href: string;
};

type NavItem = {
  label: string;
  icon: string;
  href?: string | null;
  children?: NavChild[];
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

type PlatformProfile = {
  platformRole?: string;
};

const navigation: NavGroup[] = [
  {
    label: "WORKSPACE",
    items: [
      { label: "Overview", href: "/dashboard", icon: "◫" },
      { label: "Organizations", href: "/dashboard/organizations", icon: "▦" },
      { label: "Campaigns", href: "/dashboard/campaigns", icon: "▣" },
      { label: "Geography", href: "/dashboard/geography", icon: "⌖" },
      { label: "Personnel", href: "/dashboard/personnel", icon: "♧" },
      {
        label: "Field Operations",
        href: "/dashboard/field-operations",
        icon: "▤",
        children: [
          { label: "Campaigns", href: "/dashboard/field-operations" },
          { label: "Operations Map", href: "/dashboard/field-operations/map" },
        ],
      },
      { label: "Activities", href: "/dashboard/activities", icon: "◷" },
      { label: "Calendar", href: "/dashboard/calendar", icon: "▦" },
    ],
  },
  {
    label: "INSIGHTS",
    items: [
      { label: "Reports & Analytics", href: "/dashboard/reports", icon: "▥" },
      { label: "Budget & Finance", href: "/dashboard/finance", icon: "◇" },
    ],
  },
];

const settingsNavigation: NavItem = {
  label: "Settings",
  href: "/dashboard/settings",
  icon: "⚙",
  children: [
    { label: "Profile", href: "/dashboard/profile" },
    { label: "Notifications", href: "/dashboard/notifications" },
  ],
};

function pageTitle(pathname: string): string {
  if (pathname === "/dashboard") return "Overview";

  if (pathname.startsWith("/dashboard/settings/platform")) {
    return "Platform Users";
  }

  if (pathname.startsWith("/dashboard/settings")) return "Settings";
  if (pathname.startsWith("/dashboard/profile")) return "Profile";
  if (pathname.startsWith("/dashboard/notifications")) return "Notifications";

  if (pathname === "/dashboard/field-operations/map") {
    return "Operations Map";
  }

  if (pathname.startsWith("/dashboard/field-operations")) {
    return "Field Operations";
  }

  if (pathname.startsWith("/dashboard/campaigns")) {
    if (pathname.includes("/tasks")) return "Campaign · Tasks";

    if (/^\/dashboard\/campaigns\/[^/]+$/.test(pathname)) {
      return "Campaign Workspace";
    }

    return pathname.includes("/dashboard/campaigns/")
      ? "Campaign Workspace"
      : "Campaigns";
  }

  if (pathname.startsWith("/dashboard/geography")) {
    return "Geographic Intelligence";
  }
  if (pathname.startsWith("/dasboard/reports")){
    return "Reports & Analytics"
  }

  if (pathname.startsWith("/dashboard/personnel")) return "Personnel";
  if (pathname.startsWith("/dashboard/activities")) return "Activities";
  if (pathname.startsWith("/dashboard/calendar")) return "Calendar";
  if (pathname.startsWith("/dashboard/organizations")) return "Organizations";

  return "Dashboard";
}

export function DashboardShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();

  const {
    campaigns,
    selectedCampaignId,
    campaign,
    isLoading: campaignsLoading,
    error: campaignError,
    switchCampaign,
  } = useCampaignWorkspace();

  const pathname = usePathname();
  const router = useRouter();

  const settingsActive =
    pathname.startsWith("/dashboard/settings") ||
    pathname.startsWith("/dashboard/profile") ||
    pathname.startsWith("/dashboard/notifications");

  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    "Field Operations": pathname.startsWith("/dashboard/field-operations"),
    Settings: settingsActive,
  });
  const [loggingOut, setLoggingOut] = useState(false);

  const isActive = (href: string): boolean =>
    href === "/dashboard"
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);

  const toggleGroup = (label: string) => {
    setOpenGroups((previous) => ({
      ...previous,
      [label]: !previous[label],
    }));
  };

  const closeMobileMenu = () => setMobileOpen(false);

  const handleLogout = async () => {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      await logout();
      router.replace("/login");
      router.refresh();
    } catch (error) {
      console.error("Logout failed:", error);
      setLoggingOut(false);
    }
  };

  // Load the authenticated user's platform role.
  useEffect(() => {
    let isMounted = true;

    async function loadPlatformRole() {
      try {
        const response = await apiClient("/profile/me");

        if (!response.ok) {
          if (isMounted) setIsSuperAdmin(false);
          return;
        }

        const profile: PlatformProfile = await response.json();

        if (isMounted) {
          setIsSuperAdmin(profile.platformRole === "SUPER_ADMIN");
        }
      } catch (error) {
        console.error("Failed to load platform role:", error);

        if (isMounted) {
          setIsSuperAdmin(false);
        }
      }
    }

    loadPlatformRole();

    return () => {
      isMounted = false;
    };
  }, []);

  // Keep relevant navigation groups expanded for the active route.
  useEffect(() => {
    setOpenGroups((previous) => ({
      ...previous,
      "Field Operations": pathname.startsWith(
        "/dashboard/field-operations"
      ),
      Settings:
        pathname.startsWith("/dashboard/settings") ||
        pathname.startsWith("/dashboard/profile") ||
        pathname.startsWith("/dashboard/notifications"),
    }));

    setMobileOpen(false);
  }, [pathname]);

  // Support closing the mobile sidebar with Escape.
  useEffect(() => {
    if (!mobileOpen) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [mobileOpen]);

  const renderNavItem = (item: NavItem) => {
    const hasChildren = Boolean(item.children?.length);

    if (hasChildren && item.href) {
      const expanded = Boolean(openGroups[item.label]);
      const childActive = item.children!.some((child) =>
        isActive(child.href)
      );
      const active = isActive(item.href) || childActive;

      return (
        <div className="nav-item-group" key={item.label}>
          <div className={`nav-link nav-parent-row ${active ? "active" : ""}`}>
            <Link
              href={item.href}
              className="nav-parent-link"
              aria-current={isActive(item.href) ? "page" : undefined}
              onClick={closeMobileMenu}
            >
              <span className="nav-icon">{item.icon}</span>
              <span>{item.label}</span>
            </Link>

            <button
              type="button"
              className="nav-expand-button"
              onClick={() => toggleGroup(item.label)}
              aria-label={`${expanded ? "Collapse" : "Expand"} ${item.label}`}
              aria-expanded={expanded}
            >
              <span
                className={`workspace-chevron ${expanded ? "expanded" : ""}`}
              >
                ⌄
              </span>
            </button>
          </div>

          {expanded && (
            <div className="nav-submenu">
              {item.children!.map((child) => (
                <Link
                  key={child.href}
                  href={child.href}
                  className={`nav-link nav-sublink ${
                    isActive(child.href) ? "active" : ""
                  }`}
                  aria-current={isActive(child.href) ? "page" : undefined}
                  onClick={closeMobileMenu}
                >
                  <span>{child.label}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (hasChildren) {
      const expanded = Boolean(openGroups[item.label]);
      const childActive = item.children!.some((child) =>
        isActive(child.href)
      );

      return (
        <div className="nav-item-group" key={item.label}>
          <button
            type="button"
            className={`nav-link nav-group-toggle ${
              childActive ? "active" : ""
            }`}
            onClick={() => toggleGroup(item.label)}
            aria-expanded={expanded}
          >
            <span className="nav-icon">{item.icon}</span>
            <span>{item.label}</span>
            <span
              className={`workspace-chevron ${expanded ? "expanded" : ""}`}
            >
              ⌄
            </span>
          </button>

          {expanded && (
            <div className="nav-submenu">
              {item.children!.map((child) => (
                <Link
                  key={child.href}
                  href={child.href}
                  className={`nav-link nav-sublink ${
                    isActive(child.href) ? "active" : ""
                  }`}
                  aria-current={isActive(child.href) ? "page" : undefined}
                  onClick={closeMobileMenu}
                >
                  <span>{child.label}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (!item.href) {
      return (
        <div
          className="nav-link nav-link-disabled"
          key={item.label}
          aria-disabled="true"
        >
          <span className="nav-icon">{item.icon}</span>
          <span>{item.label}</span>
          <span className="nav-coming-soon">Soon</span>
        </div>
      );
    }

    return (
      <Link
        key={item.href}
        href={item.href}
        className={`nav-link ${isActive(item.href) ? "active" : ""}`}
        aria-current={isActive(item.href) ? "page" : undefined}
        onClick={closeMobileMenu}
      >
        <span className="nav-icon">{item.icon}</span>
        <span>{item.label}</span>
      </Link>
    );
  };

  // Build Settings children once, adding Platform Users only for SUPER_ADMIN.
  const settingsChildren: NavChild[] = [
    ...(settingsNavigation.children ?? []),
    ...(isSuperAdmin
      ? [
          {
            label: "Platform Users",
            href: "/dashboard/settings/platform",
          },
        ]
      : []),
  ];

  return (
    <div className="dashboard-shell">
      <button
        type="button"
        className={`sidebar-backdrop ${mobileOpen ? "visible" : ""}`}
        aria-label="Close navigation"
        aria-hidden={!mobileOpen}
        tabIndex={mobileOpen ? 0 : -1}
        onClick={closeMobileMenu}
      />

      <aside
        className={`dashboard-sidebar ${mobileOpen ? "mobile-open" : ""}`}
        aria-label="Dashboard sidebar"
      >
        <Link
          href="/dashboard"
          className="brand-lockup"
          onClick={closeMobileMenu}
        >
          <span className="brand-mark">CC</span>
          <span>
            <strong>WORKSPACE</strong>
          </span>
        </Link>

        <div className="workspace-switcher">
          <span className="workspace-avatar">CC</span>

          <span className="workspace-copy">
            <small>ACTIVE CAMPAIGN</small>
            <strong>
              {campaignsLoading
                ? "Loading campaigns..."
                : campaign?.name || "No campaign selected"}
            </strong>
          </span>

          <span className="workspace-chevron">⌄</span>

          <select
            className="workspace-switcher-select"
            aria-label="Switch active campaign"
            value={selectedCampaignId}
            disabled={campaignsLoading || campaigns.length === 0}
            onChange={(event) => switchCampaign(event.target.value)}
          >
            {campaigns.length === 0 && (
              <option value="">No campaigns available</option>
            )}

            {campaigns.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>

        {campaignError && (
          <p className="workspace-campaign-error" role="alert">
            {campaignError}
          </p>
        )}

        <div className="sidebar-search">
          <span>⌕</span>
          <input
            type="search"
            aria-label="Search workspace"
            placeholder="Search workspace..."
          />
          <kbd>/</kbd>
        </div>

        <nav className="sidebar-navigation" aria-label="Main navigation">
          {navigation.map((group) => (
            <div className="nav-group" key={group.label}>
              <p className="nav-group-label">{group.label}</p>
              {group.items.map(renderNavItem)}
            </div>
          ))}

          <div className="nav-group">
            <p className="nav-group-label">PREFERENCES</p>

            {renderNavItem({
              ...settingsNavigation,
              children: settingsChildren,
            })}
          </div>
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <div className="sidebar-user-avatar">
              {user?.profile?.avatarUrl ? (
                <Image
                  src={user.profile.avatarUrl}
                  alt={`${user.name || "User"} profile picture`}
                  fill
                  sizes="40px"
                  className="sidebar-avatar-image"
                />
              ) : (
                <span
                  className="avatar-placeholder"
                  aria-label="Default profile image"
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
                  </svg>
                </span>
              )}
            </div>

            <div className="sidebar-user-copy">
              <strong>{user?.name || "Account"}</strong>
              <br />
              <small>{user?.email || "Signed in"}</small>
            </div>
          </div>

          <button
            type="button"
            className="sidebar-logout"
            onClick={handleLogout}
            disabled={loggingOut}
          >
            <span className="logout-icon" aria-hidden="true">
              ↪
            </span>
            <span>{loggingOut ? "Signing out..." : "Sign out"}</span>
          </button>
        </div>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <button
            type="button"
            className="mobile-menu-button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            aria-expanded={mobileOpen}
          >
            ☰
          </button>

          <div className="topbar-breadcrumb">
            <span>Workspace</span>
            <span className="breadcrumb-separator">/</span>
            <strong>{pageTitle(pathname)}</strong>
          </div>

          <div className="topbar-actions">
            <span className="topbar-status">
              <span className="status-dot" />
              Workspace active
            </span>

            <NotificationsBell />

            <button
              type="button"
              className="topbar-avatar"
              onClick={() => router.push("/dashboard/profile")}
              title={user?.email || "Account"}
              aria-label="Open your profile"
            >
              {user?.profile?.avatarUrl ? (
                <Image
                  src={user.profile.avatarUrl}
                  alt="Profile"
                  fill
                  sizes="40px"
                  className="sidebar-avatar-image"
                />
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" />
                </svg>
              )}
            </button>
          </div>
        </header>

        <main className="dashboard-content">{children}</main>
      </div>
    </div>
  );
}
