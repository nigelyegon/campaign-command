
CREATE TYPE "OrganizationRole" AS ENUM (
    'OWNER',
    'ADMIN',
    'MEMBER'
);

CREATE TYPE "OrganizationMembershipStatus" AS ENUM (
    'ACTIVE',
    'INVITED',
    'SUSPENDED'
);

ALTER TABLE "Organization"
ADD COLUMN "ownerAssignmentRequired" BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE "OrganizationMembership" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "role" "OrganizationRole" NOT NULL DEFAULT 'MEMBER',
    "status" "OrganizationMembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "assignmentSource" TEXT NOT NULL DEFAULT 'MANUAL',
    "assignmentNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganizationMembership_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrganizationMembership_organizationId_userId_key"
ON "OrganizationMembership"("organizationId", "userId");

CREATE INDEX "OrganizationMembership_userId_status_idx"
ON "OrganizationMembership"("userId", "status");

CREATE INDEX "OrganizationMembership_organizationId_status_idx"
ON "OrganizationMembership"("organizationId", "status");

CREATE INDEX "OrganizationMembership_organizationId_role_idx"
ON "OrganizationMembership"("organizationId", "role");

ALTER TABLE "OrganizationMembership"
ADD CONSTRAINT "OrganizationMembership_organizationId_fkey"
FOREIGN KEY ("organizationId")
REFERENCES "Organization"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrganizationMembership"
ADD CONSTRAINT "OrganizationMembership_userId_fkey"
FOREIGN KEY ("userId")
REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;


-- 1. Backfill users associated with existing campaigns.
-- A user is active in an organization if at least one of their
-- campaign memberships in that organization is ACTIVE.
INSERT INTO "OrganizationMembership" (
    "id",
    "organizationId",
    "userId",
    "role",
    "status",
    "assignmentSource",
    "assignmentNote",
    "createdAt",
    "updatedAt"
)
SELECT
    gen_random_uuid(),
    c."organizationId",
    m."userId",
    'MEMBER'::"OrganizationRole",
    CASE
        WHEN BOOL_OR(UPPER(m."status") = 'ACTIVE')
        THEN 'ACTIVE'::"OrganizationMembershipStatus"
        ELSE 'SUSPENDED'::"OrganizationMembershipStatus"
    END,
    'LEGACY_CAMPAIGN_MEMBERSHIP',
    'Backfilled from existing campaign memberships.',
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "Campaign" c
JOIN "Membership" m ON m."campaignId" = c.id
GROUP BY c."organizationId", m."userId"
ON CONFLICT ("organizationId", "userId") DO NOTHING;


-- 2. Prefer the earliest identifiable CAMPAIGN_CREATED audit event.
-- Resolve actor from actorUserId, falling back to actorMembershipId.
WITH audit_candidates AS (
    SELECT DISTINCT ON (c."organizationId")
        c."organizationId",
        COALESCE(e."actorUserId", am."userId") AS "userId",
        'AUDIT_EVENT'::TEXT AS "assignmentSource",
        'Owner identified from the earliest CAMPAIGN_CREATED audit event.'
            ::TEXT AS "assignmentNote"
    FROM "CampaignAuditEvent" e
    JOIN "Campaign" c
        ON c.id = e."campaignId"
    LEFT JOIN "Membership" am
        ON am.id = e."actorMembershipId"
    JOIN "User" u
        ON u.id = COALESCE(e."actorUserId", am."userId")
    WHERE e.action = 'CAMPAIGN_CREATED'
      AND COALESCE(e."actorUserId", am."userId") IS NOT NULL
    ORDER BY
        c."organizationId",
        e."createdAt" ASC,
        e.id ASC
),

-- 3. Only when no creator audit event exists, use the earliest
-- campaign's earliest ACTIVE membership as historical fallback.
fallback_candidates AS (
    SELECT DISTINCT ON (c."organizationId")
        c."organizationId",
        m."userId",
        'CAMPAIGN_CREATION_MEMBERSHIP_FALLBACK'::TEXT
            AS "assignmentSource",
        'Historical test-data fallback: earliest campaign membership; creator audit event unavailable.'
            ::TEXT AS "assignmentNote"
    FROM "Campaign" c
    JOIN "Membership" m
        ON m."campaignId" = c.id
    JOIN "User" u
        ON u.id = m."userId"
    WHERE UPPER(m."status") = 'ACTIVE'
      AND NOT EXISTS (
          SELECT 1
          FROM audit_candidates ac
          WHERE ac."organizationId" = c."organizationId"
      )
    ORDER BY
        c."organizationId",
        c."createdAt" ASC,
        m."createdAt" ASC,
        m.id ASC
),

owner_candidates AS (
    SELECT * FROM audit_candidates
    UNION ALL
    SELECT * FROM fallback_candidates
)

-- 4. Assign identified owners.
INSERT INTO "OrganizationMembership" (
    "id",
    "organizationId",
    "userId",
    "role",
    "status",
    "assignmentSource",
    "assignmentNote",
    "createdAt",
    "updatedAt"
)
SELECT
    gen_random_uuid(),
    oc."organizationId",
    oc."userId",
    'OWNER'::"OrganizationRole",
    'ACTIVE'::"OrganizationMembershipStatus",
    oc."assignmentSource",
    oc."assignmentNote",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM owner_candidates oc
ON CONFLICT ("organizationId", "userId")
DO UPDATE SET
    "role" = 'OWNER',
    "status" = 'ACTIVE',
    "assignmentSource" = EXCLUDED."assignmentSource",
    "assignmentNote" = EXCLUDED."assignmentNote",
    "updatedAt" = CURRENT_TIMESTAMP;


-- 5. Flag organizations for which no owner could be identified.
UPDATE "Organization" o
SET "ownerAssignmentRequired" = NOT EXISTS (
    SELECT 1
    FROM "OrganizationMembership" om
    WHERE om."organizationId" = o.id
      AND om.role = 'OWNER'
      AND om.status = 'ACTIVE'
);
