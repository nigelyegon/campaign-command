
"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { useAuth } from "@/providers/auth-provider";
import { CampaignWorkspaceProvider } from "@/providers/campaign-workspace-provider";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  if (isLoading) {
    return (
      <div className="workspace-loading">
        <span className="loading-mark">C</span>
        <p>Preparing your workspace...</p>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <CampaignWorkspaceProvider>
      <DashboardShell>{children}</DashboardShell>
    </CampaignWorkspaceProvider>
  );
}
