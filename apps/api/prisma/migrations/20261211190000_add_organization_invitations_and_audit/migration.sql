
CREATE TYPE "OrganizationInvitationStatus" AS ENUM (
  'PENDING',
  'ACCEPTED',
  'REVOKED'
);

CREATE TABLE "OrganizationInvitation" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "email" TEXT NOT NULL,
  "role" "OrganizationRole" NOT NULL DEFAULT 'MEMBER',
  "status" "OrganizationInvitationStatus" NOT NULL DEFAULT 'PENDING',
  "tokenHash" TEXT NOT NULL,
  "pendingKey" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "invitedByUserId" UUID NOT NULL,
  "acceptedAt" TIMESTAMP(3),
  "acceptedByUserId" UUID,
  "revokedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "OrganizationInvitation_pkey"
    PRIMARY KEY ("id")
);

CREATE TABLE "OrganizationAuditEvent" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "actorUserId" UUID,
  "action" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT,
  "before" JSONB,
  "after" JSONB,
  "metadata" JSONB,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "OrganizationAuditEvent_pkey"
    PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrganizationInvitation_tokenHash_key"
  ON "OrganizationInvitation"("tokenHash");

CREATE UNIQUE INDEX "OrganizationInvitation_pendingKey_key"
  ON "OrganizationInvitation"("pendingKey");

CREATE INDEX "OrganizationInvitation_organizationId_status_expiresAt_idx"
  ON "OrganizationInvitation"("organizationId", "status", "expiresAt");

CREATE INDEX "OrganizationInvitation_email_status_idx"
  ON "OrganizationInvitation"("email", "status");

CREATE INDEX "OrganizationInvitation_invitedByUserId_idx"
  ON "OrganizationInvitation"("invitedByUserId");

CREATE INDEX "OrganizationAuditEvent_organizationId_createdAt_idx"
  ON "OrganizationAuditEvent"("organizationId", "createdAt");

CREATE INDEX "OrganizationAuditEvent_actorUserId_createdAt_idx"
  ON "OrganizationAuditEvent"("actorUserId", "createdAt");

CREATE INDEX "OrganizationAuditEvent_organizationId_entityType_entityId_idx"
  ON "OrganizationAuditEvent"("organizationId", "entityType", "entityId");

CREATE INDEX "OrganizationAuditEvent_organizationId_action_idx"
  ON "OrganizationAuditEvent"("organizationId", "action");

ALTER TABLE "OrganizationInvitation"
  ADD CONSTRAINT "OrganizationInvitation_organizationId_fkey"
  FOREIGN KEY ("organizationId")
  REFERENCES "Organization"("id")
  ON DELETE CASCADE
  ON UPDATE CASCADE;

ALTER TABLE "OrganizationInvitation"
  ADD CONSTRAINT "OrganizationInvitation_invitedByUserId_fkey"
  FOREIGN KEY ("invitedByUserId")
  REFERENCES "User"("id")
  ON DELETE RESTRICT
  ON UPDATE CASCADE;

ALTER TABLE "OrganizationInvitation"
  ADD CONSTRAINT "OrganizationInvitation_acceptedByUserId_fkey"
  FOREIGN KEY ("acceptedByUserId")
  REFERENCES "User"("id")
  ON DELETE SET NULL
  ON UPDATE CASCADE;

ALTER TABLE "OrganizationAuditEvent"
  ADD CONSTRAINT "OrganizationAuditEvent_organizationId_fkey"
  FOREIGN KEY ("organizationId")
  REFERENCES "Organization"("id")
  ON DELETE RESTRICT
  ON UPDATE CASCADE;

ALTER TABLE "OrganizationAuditEvent"
  ADD CONSTRAINT "OrganizationAuditEvent_actorUserId_fkey"
  FOREIGN KEY ("actorUserId")
  REFERENCES "User"("id")
  ON DELETE SET NULL
  ON UPDATE CASCADE;
