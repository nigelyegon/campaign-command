"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/providers/auth-provider";

type NavItem = {
  label: string;
  icon: string;
  href?: string | null;
  children?: Array<{ label: string; href: string }>;
};

type NavGroup = {
  label: string;
  items: NavItem[];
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
      { label: "Reports & Analytics", href: null, icon: "▥" },
      { label: "Budget & Finance", href: null, icon: "◇" },
    ],
  },
];

function pageTitle(pathname: string) {
  if (pathname === "/dashboard") return "Overview";
  if (pathname === "/dashboard/field-operations/map") return "Operations Map";
  if (pathname.startsWith("/dashboard/field-operations")) return "Field Operations";

  if (pathname.startsWith("/dashboard/campaigns")) {
    if (pathname.includes("/tasks")) return "Campaign · Tasks";
    if (pathname.match(/^\/dashboard\/campaigns\/[^/]+$/)) return "Campaign Workspace";
    return pathname.includes("/dashboard/campaigns/")
      ? "Campaign Workspace"
      : "Campaigns";
  }
  if (pathname.startsWith("/dashboard/geography")) return "Geographic Intelligence";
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
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Auto-expand Field Operations if the user is currently within it
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    "Field Operations": pathname.startsWith("/dashboard/field-operations"),
  });

  const isActive = (href: string) =>
    href === "/dashboard"
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);

  const toggleGroup = (label: string) =>
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));

  const handleLogout = async () => {
    await logout();
  };
  useEffect(() => {
    if (!pathname.startsWith("/dashboard/field-operations")) {
      setOpenGroups((prev) => ({ ...prev, "Field Operations": false }));
    } else {
      setOpenGroups((prev) => ({ ...prev, "Field Operations": true }));
    }
  }, [pathname]);
  return (
    <div className="dashboard-shell">
      <button
        className={`sidebar-backdrop ${mobileOpen ? "visible" : ""}`}
        aria-label="Close navigation"
        onClick={() => setMobileOpen(false)}
      />

      <aside
        className={`dashboard-sidebar ${mobileOpen ? "mobile-open" : ""}`}
      >
        <Link
          href="/dashboard"
          className="brand-lockup"
          onClick={() => setMobileOpen(false)}
        >
          <span className="brand-mark">CC</span>
          <span>
            <strong>WORKSPACE</strong>
          </span>
        </Link>

        <div className="workspace-switcher">
          <span className="workspace-avatar">CC</span>
          <span className="workspace-copy">
            <small>YOUR WORKSPACE</small>
            <strong>Campaign workspace</strong>
          </span>
          <span className="workspace-chevron">⌄</span>
        </div>

        <div className="sidebar-search">
          <span>⌕</span>
          <input
            aria-label="Search workspace"
            placeholder="Search workspace..."
          />
          <kbd>/</kbd>
        </div>

        <nav className="sidebar-navigation" aria-label="Main navigation">
          {navigation.map((group) => (
            <div className="nav-group" key={group.label}>
              <p className="nav-group-label">{group.label}</p>

              {group.items.map((item) => {
                // ─── Collapsible parent with children ───────────
                if (item.children) {
                  const isOpen = openGroups[item.label] ?? false;
                  const anyChildActive = item.children.some((c) =>
                    isActive(c.href),
                  );

                  return (
                    <div key={item.label} className="nav-parent">
                      <button
                        type="button"
                        className={`nav-link nav-link-toggle ${anyChildActive ? "active" : ""
                          }`}
                        onClick={() => toggleGroup(item.label)}
                        aria-expanded={isOpen}
                        aria-controls={`submenu-${item.label}`}
                      >
                        <span className="nav-icon">{item.icon}</span>
                        <span>{item.label}</span>
                        <span
                          className={`nav-chevron ${isOpen ? "nav-chevron-open" : ""
                            }`}
                          aria-hidden="true"
                        >
                          ›
                        </span>
                      </button>

                      {isOpen && (
                        <div
                          className="nav-submenu"
                          id={`submenu-${item.label}`}
                        >
                          {item.children.map((child) => {
                            const childActive = isActive(child.href);
                            return (
                              <Link
                                key={child.href}
                                href={child.href}
                                className={`nav-sublink ${childActive ? "active" : ""
                                  }`}
                                aria-current={
                                  childActive ? "page" : undefined
                                }
                                onClick={() => setMobileOpen(false)}
                              >
                                {child.label}
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                }

                // ─── Simple link ───────────────────────────────
                if (item.href) {
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      className={`nav-link ${active ? "active" : ""}`}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMobileOpen(false)}
                    >
                      <span className="nav-icon">{item.icon}</span>
                      <span>{item.label}</span>
                    </Link>
                  );
                }

                // ─── Disabled / coming soon ────────────────────
                return (
                  <div
                    key={item.label}
                    className="nav-link nav-link-disabled"
                    aria-disabled="true"
                    title="Coming soon"
                  >
                    <span className="nav-icon">{item.icon}</span>
                    <span>{item.label}</span>
                    <span className="nav-coming-soon">Soon</span>
                  </div>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="nav-group">
            <p className="nav-group-label">PREFERENCES</p>
            <div className="nav-link nav-link-disabled" aria-disabled="true">
              <span className="nav-icon">⚙</span>
              <span>Settings</span>
              <span className="nav-coming-soon">Soon</span>
            </div>
          </div>

          <div className="sidebar-user">
            <div className="user-avatar">
              {(user?.name || user?.email || "U").charAt(0).toUpperCase()}
            </div>

            <div className="user-details">
              <strong>{user?.name || "Workspace user"}</strong>
              <span>{user?.email}</span>
            </div>

            <button
              className="user-menu-button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
            >
              ↗
            </button>
          </div>
        </div>
      </aside>

      <div className="dashboard-main">
        <header className="dashboard-topbar">
          <button
            className="mobile-menu-button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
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

            <button
              className="topbar-avatar"
              onClick={() => router.push("/dashboard")}
              title={user?.email || "Account"}
              aria-label="Go to dashboard overview"
            >
              {(user?.name || user?.email || "U").charAt(0).toUpperCase()}
            </button>
          </div>
        </header>

        <main className="dashboard-content">{children}</main>
      </div>
    </div>
  );
}
