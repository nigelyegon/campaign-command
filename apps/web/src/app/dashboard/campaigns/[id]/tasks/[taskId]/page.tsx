"use client";

import { useParams } from "next/navigation";
import { TaskDetailPage } from "@/components/field-operations/task-detail-page";

export default function CampaignTaskDetailRoute() {
  const params = useParams<{ id: string; taskId: string }>();
  const campaignId = params?.id ?? "";
  const taskId = params?.taskId ?? "";

  return <TaskDetailPage campaignId={campaignId} taskId={taskId} />;
}