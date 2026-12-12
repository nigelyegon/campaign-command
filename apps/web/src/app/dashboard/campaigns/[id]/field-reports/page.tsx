"use client";

import { useParams } from "next/navigation";
import { FieldReportsPage } from "@/components/field-operations/field-reports-page";

export default function CampaignFieldReportsRoute() {
  const params = useParams<{ id: string }>();
  const campaignId = params?.id ?? "";

  return <FieldReportsPage campaignId={campaignId} />;
}