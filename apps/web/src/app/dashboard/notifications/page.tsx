"use client";

import { NotificationsList } from "@/components/notifications/notifications-list";
import { NotificationPreferences } from "@/components/notifications/notification-preferences";

export default function NotificationsPage() {
  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="page-kicker">INBOX</p>
          <h1>Notifications</h1>
          <p className="page-hint">
            Assignments, status changes, and field reports that concern you.
          </p>
        </div>
      </header>

      <NotificationsList />
      <NotificationPreferences />
    </div>
  );
}
