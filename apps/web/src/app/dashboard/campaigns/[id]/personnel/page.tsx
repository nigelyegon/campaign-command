"use client";

import { useParams } from "next/navigation";
import { CampaignPersonnelPage } from "@/components/field-operations/campaign-personnel-page";

export default function CampaignPersonnelRoute() {
  const params = useParams<{ id: string }>();
  const campaignId = params?.id ?? "";
  return <CampaignPersonnelPage campaignId={campaignId} />;
}