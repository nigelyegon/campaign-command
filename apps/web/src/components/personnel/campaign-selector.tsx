
"use client";

import type { Campaign } from "./types";

type CampaignSelectorProps = {
  campaigns: Campaign[];
  selectedCampaignId: string;
  campaign?: Campaign | null;
  disabled?: boolean;
  onChange: (campaignId: string) => void;
};

export function CampaignSelector({
  campaigns,
  selectedCampaignId,
  campaign,
  disabled = false,
  onChange,
}: CampaignSelectorProps) {
  const target = campaign?.ward?.name
    ? {
        type: "WARD",
        name: campaign.ward.name,
      }
    : campaign?.constituency?.name
      ? {
          type: "CONSTITUENCY",
          name: campaign.constituency.name,
        }
      : null;

  return (
    <div className="personnel-campaign-select">
      <div className="personnel-campaign-field">
        <label htmlFor="personnel-campaign">
          Select campaign
        </label>

        <select
          id="personnel-campaign"
          value={selectedCampaignId}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
        >
          {campaigns.length === 0 && (
            <option value="">No campaigns available</option>
          )}

          {campaigns.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </div>

      {campaign && (
        <div className="personnel-campaign-context">
          <div className="personnel-campaign-context-top">
            <span className="personnel-campaign-status-dot" />
            <span className="personnel-campaign-status">
              {campaign.status.replaceAll("_", " ")}
            </span>
          </div>

          <div className="personnel-campaign-target">
            <span className="personnel-campaign-target-label">
              CAMPAIGN TARGET · {target?.type ?? "UNASSIGNED"}
            </span>

            <strong>
              {target?.name ?? "Geographic scope not assigned"}
            </strong>

            {target?.type === "WARD" &&
              campaign.constituency?.name && (
                <span className="personnel-campaign-parent">
                  {campaign.constituency.name} Constituency
                </span>
              )}
          </div>
        </div>
      )}
    </div>
  );
}
