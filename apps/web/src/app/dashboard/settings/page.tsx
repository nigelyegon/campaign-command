
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";

type ProfileResponse = {
  platformRole?: string;
};

const personalSections = [
  {
    title: "Profile",
    description:
      "Manage your personal information, contact details, and profile preferences.",
    href: "/dashboard/profile",
    icon: "◉",
    action: "Manage profile",
  },
  {
    title: "Notifications",
    description:
      "Control in-app notification preferences and choose which updates you receive.",
    href: "/dashboard/notifications",
    icon: "♢",
    action: "Manage notifications",
  },
];

const workspaceSections = [
  {
    title: "Organizations",
    description:
      "Manage organization membership, members, ownership, and activity history.",
    href: "/dashboard/organizations",
    icon: "⌂",
    action: "Manage organizations",
  },
];

function SettingsCard({
  section,
}: {
  section: (typeof personalSections)[number] | (typeof workspaceSections)[number];
}) {
  return (
    <Link href={section.href} className="settings-card">
      <div className="settings-card-icon" aria-hidden="true">
        {section.icon}
      </div>
      <div className="settings-card-content">
        <h3>{section.title}</h3>
        <p>{section.description}</p>
      </div>
      <span className="settings-card-action">
        {section.action}
        <span aria-hidden="true"> →</span>
      </span>
    </Link>
  );
}

export default function SettingsPage() {
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadProfile() {
      try {
        const response = await apiClient("/profile/me");
        if (!response.ok) return;

        const profile: ProfileResponse = await response.json();

        if (!cancelled) {
          setIsSuperAdmin(profile.platformRole === "SUPER_ADMIN");
        }
      } catch {
        // Administrative links remain hidden when role data is unavailable.
      }
    }

    void loadProfile();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="settings-page">
      <div className="page-header">
        <div>
          <p className="page-eyebrow">PREFERENCES</p>
          <h1>Settings</h1>
          <p className="page-description">
            Manage your account, organizations, and administrative preferences.
          </p>
        </div>
      </div>

      <section className="settings-section">
        <div className="settings-section-heading">
          <h2>Personal settings</h2>
          <p>Settings that apply to your individual account.</p>
        </div>

        <div className="settings-grid">
          {personalSections.map((section) => (
            <SettingsCard key={section.href} section={section} />
          ))}
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <h2>Workspace settings</h2>
          <p>Manage organizations and their membership.</p>
        </div>

        <div className="settings-grid">
          {workspaceSections.map((section) => (
            <SettingsCard key={section.href} section={section} />
          ))}
        </div>
      </section>

      {isSuperAdmin && (
        <section className="settings-section">
          <div className="settings-section-heading">
            <h2>Platform administration</h2>
            <p>Platform-wide user and access administration.</p>
          </div>

          <div className="settings-grid">
            <Link
              href="/dashboard/settings/platform"
              className="settings-card"
            >
              <div className="settings-card-icon" aria-hidden="true">
                ⚙
              </div>
              <div className="settings-card-content">
                <h3>Platform users</h3>
                <p>
                  Review platform accounts and manage platform-level roles.
                </p>
              </div>
              <span className="settings-card-action">
                Manage users <span aria-hidden="true"> →</span>
              </span>
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
