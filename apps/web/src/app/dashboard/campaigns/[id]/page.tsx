"use client";

import { useParams } from "next/navigation";
import { CampaignOverviewPage } from "@/components/campaigns/campaign-overview-page";

export default function CampaignDetailIndex() {
  const params = useParams<{ id: string }>();
  const campaignId = params?.id ?? "";
  return <CampaignOverviewPage campaignId={campaignId} />;
}