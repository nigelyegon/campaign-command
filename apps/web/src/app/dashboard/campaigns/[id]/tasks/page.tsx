// "use client";

// import { useParams } from "next/navigation";
// import { TasksPage } from "@/components/field-operations/tasks-page";

// export default function CampaignTasksRoute() {
//   const params = useParams<{ id: string }>();
//   const campaignId = params?.id ?? "";

//   return <TasksPage campaignId={campaignId} />;
  
// }

"use client";
import { useParams } from "next/navigation";
import { TasksPage } from "@/components/field-operations/tasks-page";

export default function CampaignTasksRoute() {
  const params = useParams<{ id: string }>();
  const campaignId = params?.id ?? "";
  return <TasksPage campaignId={campaignId} />;
}