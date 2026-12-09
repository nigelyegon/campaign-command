-- Create the campaign-to-ward join table.
CREATE TABLE "CampaignWard" (
    "campaignId" UUID NOT NULL,
    "wardId" UUID NOT NULL,

    CONSTRAINT "CampaignWard_pkey"
        PRIMARY KEY ("campaignId", "wardId"),

    CONSTRAINT "CampaignWard_campaignId_fkey"
        FOREIGN KEY ("campaignId")
        REFERENCES "Campaign"("id")
        ON DELETE CASCADE
        ON UPDATE CASCADE,

    CONSTRAINT "CampaignWard_wardId_fkey"
        FOREIGN KEY ("wardId")
        REFERENCES "Ward"("id")
        ON DELETE CASCADE
        ON UPDATE CASCADE
);

-- Preserve all existing single-ward campaign assignments.
INSERT INTO "CampaignWard" ("campaignId", "wardId")
SELECT "id", "wardId"
FROM "Campaign"
WHERE "wardId" IS NOT NULL;

-- Index ward lookups.
CREATE INDEX "CampaignWard_wardId_idx"
ON "CampaignWard"("wardId");

-- Remove the former direct relationship.
ALTER TABLE "Campaign"
DROP CONSTRAINT "Campaign_wardId_fkey";

ALTER TABLE "Campaign"
DROP COLUMN "wardId";
