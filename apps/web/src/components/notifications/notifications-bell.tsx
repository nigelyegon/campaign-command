"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { apiClient } from "@/lib/api-client";

export function NotificationsBell() {
  const [count, setCount] = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchCount = async () => {
    try {
      const res = await apiClient("/notifications/unread-count");
      if (!res.ok) return;
      const data = await res.json();
      setCount(typeof data?.count === "number" ? data.count : 0);
    } catch {
      // silent — polling should never break the shell
    }
  };

  useEffect(() => {
    fetchCount();
    timerRef.current = setInterval(fetchCount, 30_000);
    const onFocus = () => fetchCount();
    window.addEventListener("focus", onFocus);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

  const display = count > 99 ? "99+" : count;

  return (
    <Link
      href="/dashboard/notifications"
      className="topbar-notifications"
      title={count > 0 ? `${count} unread notifications` : "Notifications"}
      aria-label={
        count > 0 ? `${count} unread notifications` : "Notifications"
      }
    >
      <span aria-hidden="true">🔔</span>
      {count > 0 && (
        <span className="topbar-notifications-badge" aria-hidden="true">
          {display}
        </span>
      )}
    </Link>
  );
}