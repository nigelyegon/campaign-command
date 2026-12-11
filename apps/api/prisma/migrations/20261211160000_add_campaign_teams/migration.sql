CREATE TABLE "Team" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "deletedAt" TIMESTAMP(3),
    "deletedBy" UUID,
    "deletionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Team_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TeamMembership" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "personnelId" UUID NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMP(3),

    CONSTRAINT "TeamMembership_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Team"
ADD CONSTRAINT "Team_campaignId_fkey"
FOREIGN KEY ("campaignId")
REFERENCES "Campaign"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

ALTER TABLE "Team"
ADD CONSTRAINT "Team_deletedBy_fkey"
FOREIGN KEY ("deletedBy")
REFERENCES "User"("id")
ON DELETE SET NULL
ON UPDATE CASCADE;

ALTER TABLE "TeamMembership"
ADD CONSTRAINT "TeamMembership_teamId_fkey"
FOREIGN KEY ("teamId")
REFERENCES "Team"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;

ALTER TABLE "TeamMembership"
ADD CONSTRAINT "TeamMembership_personnelId_fkey"
FOREIGN KEY ("personnelId")
REFERENCES "Personnel"("id")
ON DELETE RESTRICT
ON UPDATE CASCADE;

CREATE INDEX "Team_campaignId_status_idx"
ON "Team"("campaignId", "status");

CREATE INDEX "Team_campaignId_deletedAt_idx"
ON "Team"("campaignId", "deletedAt");

CREATE INDEX "Team_deletedBy_idx"
ON "Team"("deletedBy");

CREATE INDEX "TeamMembership_teamId_leftAt_idx"
ON "TeamMembership"("teamId", "leftAt");

CREATE INDEX "TeamMembership_personnelId_leftAt_idx"
ON "TeamMembership"("personnelId", "leftAt");

CREATE UNIQUE INDEX "TeamMembership_active_unique_idx"
ON "TeamMembership"("teamId", "personnelId")
WHERE "leftAt" IS NULL;

CREATE UNIQUE INDEX "Team_campaignId_name_active_unique_idx"
ON "Team" ("campaignId", LOWER(TRIM("name")))
WHERE "deletedAt" IS NULL;
