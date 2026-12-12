"use client";

import { useParams } from "next/navigation";
import { CampaignTeamsPage } from "@/components/field-operations/campaign-teams-page";

export default function CampaignTeamsRoute() {
  const params = useParams<{ id: string }>();
  const campaignId = params?.id ?? "";
  return <CampaignTeamsPage campaignId={campaignId} />;
}