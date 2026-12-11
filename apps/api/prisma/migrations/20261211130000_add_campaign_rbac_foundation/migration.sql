-- CreateTable
CREATE TABLE "CampaignRole" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CampaignRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignPermission" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "description" TEXT,
    "isSensitive" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignPermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CampaignRolePermission" (
    "roleId" UUID NOT NULL,
    "permissionId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignRolePermission_pkey" PRIMARY KEY ("roleId","permissionId")
);

-- CreateTable
CREATE TABLE "MembershipRole" (
    "campaignId" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MembershipRole_pkey" PRIMARY KEY ("membershipId","roleId")
);

-- CreateTable
CREATE TABLE "CampaignAuditEvent" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "actorUserId" UUID,
    "actorMembershipId" UUID,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "before" JSONB,
    "after" JSONB,
    "metadata" JSONB,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CampaignAuditEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CampaignRole_campaignId_isActive_idx" ON "CampaignRole"("campaignId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignRole_campaignId_key_key" ON "CampaignRole"("campaignId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignRole_id_campaignId_key" ON "CampaignRole"("id", "campaignId");

-- CreateIndex
CREATE UNIQUE INDEX "CampaignPermission_code_key" ON "CampaignPermission"("code");

-- CreateIndex
CREATE INDEX "CampaignPermission_module_idx" ON "CampaignPermission"("module");

-- CreateIndex
CREATE INDEX "CampaignRolePermission_permissionId_idx" ON "CampaignRolePermission"("permissionId");

-- CreateIndex
CREATE INDEX "MembershipRole_campaignId_roleId_idx" ON "MembershipRole"("campaignId", "roleId");

-- CreateIndex
CREATE INDEX "CampaignAuditEvent_campaignId_createdAt_idx" ON "CampaignAuditEvent"("campaignId", "createdAt");

-- CreateIndex
CREATE INDEX "CampaignAuditEvent_entityType_entityId_idx" ON "CampaignAuditEvent"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "CampaignAuditEvent_actorUserId_idx" ON "CampaignAuditEvent"("actorUserId");

-- CreateIndex
CREATE INDEX "CampaignAuditEvent_actorMembershipId_idx" ON "CampaignAuditEvent"("actorMembershipId");

-- CreateIndex
CREATE UNIQUE INDEX "Membership_id_campaignId_key" ON "Membership"("id", "campaignId");

-- AddForeignKey
ALTER TABLE "CampaignRole" ADD CONSTRAINT "CampaignRole_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignRolePermission" ADD CONSTRAINT "CampaignRolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "CampaignRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignRolePermission" ADD CONSTRAINT "CampaignRolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "CampaignPermission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembershipRole" ADD CONSTRAINT "MembershipRole_membershipId_campaignId_fkey" FOREIGN KEY ("membershipId", "campaignId") REFERENCES "Membership"("id", "campaignId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MembershipRole" ADD CONSTRAINT "MembershipRole_roleId_campaignId_fkey" FOREIGN KEY ("roleId", "campaignId") REFERENCES "CampaignRole"("id", "campaignId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignAuditEvent" ADD CONSTRAINT "CampaignAuditEvent_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CampaignAuditEvent" ADD CONSTRAINT "CampaignAuditEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

