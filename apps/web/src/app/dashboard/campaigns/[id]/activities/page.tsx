"use client";

import { useParams } from "next/navigation";
import { CampaignActivitiesPage } from "@/components/field-operations/campaign-activities-page";

export default function CampaignActivitiesRoute() {
  const params = useParams<{ id: string }>();
  const campaignId = params?.id ?? "";
  return <CampaignActivitiesPage campaignId={campaignId} />;
}