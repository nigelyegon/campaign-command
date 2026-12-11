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
    ? { type: "WARD", name: campaign.ward.name }
    : campaign?.constituency?.name
      ? { type: "CONSTITUENCY", name: campaign.constituency.name }
      : null;

  const statusLabel = campaign
    ? campaign.status.replaceAll("_", " ").toLowerCase()
    : "";

  const isOnline =
    campaign?.status === "ACTIVE" || campaign?.status === "ONGOING";

  return (
    <div className="campaign-selector">
      {/* Selector row */}
      <div className="campaign-selector__field">
        <label
          htmlFor="personnel-campaign"
          className="campaign-selector__label"
        >
          Select campaign
        </label>

        <select
          id="personnel-campaign"
          className="campaign-selector__select"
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

      {/* Campaign context card — light green background */}
      {campaign && (
        <div className="campaign-selector__card">
          <div className="campaign-selector__card-header">
            <div className="campaign-selector__title-row">
              <h3 className="campaign-selector__title">
                {campaign.name}
              </h3>

              <span
                className={`campaign-selector__status ${
                  isOnline
                    ? "campaign-selector__status--online"
                    : "campaign-selector__status--offline"
                }`}
              >
                <span className="campaign-selector__status-dot" />
                {isOnline ? "Online" : statusLabel}
              </span>
            </div>
          </div>

          <div className="campaign-selector__card-body">
            <div className="campaign-selector__target">
              <div className="campaign-selector__target-inline">
                <span className="campaign-selector__target-label">
                  Campaign target
                </span>

                <span
                  className="campaign-selector__target-sep"
                  aria-hidden="true"
                >
                  ·
                </span>

                <span className="campaign-selector__target-type">
                  {target?.type ?? "UNASSIGNED"}
                </span>
              </div>

              <strong className="campaign-selector__target-name">
                {target?.name ?? "Geographic scope not assigned"}
              </strong>

              {target?.type === "WARD" &&
                campaign.constituency?.name && (
                  <span className="campaign-selector__target-parent">
                    {campaign.constituency.name} Constituency
                  </span>
                )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
