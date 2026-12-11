-- AlterTable
ALTER TABLE "Activity" ADD COLUMN "deletedAt" TIMESTAMP(3),
ADD COLUMN "deletedBy" UUID,
ADD COLUMN "deletionReason" TEXT;

-- AlterTable
ALTER TABLE "Personnel" ADD COLUMN "deletedAt" TIMESTAMP(3),
ADD COLUMN "deletedBy" UUID,
ADD COLUMN "deletionReason" TEXT;

-- CreateIndex
CREATE INDEX "Activity_campaignId_deletedAt_idx"
ON "Activity"("campaignId", "deletedAt");

-- CreateIndex
CREATE INDEX "Activity_deletedBy_idx"
ON "Activity"("deletedBy");

-- CreateIndex
CREATE INDEX "Personnel_campaignId_deletedAt_idx"
ON "Personnel"("campaignId", "deletedAt");

-- CreateIndex
CREATE INDEX "Personnel_deletedBy_idx"
ON "Personnel"("deletedBy");

-- AddForeignKey
ALTER TABLE "Personnel"
ADD CONSTRAINT "Personnel_deletedBy_fkey"
FOREIGN KEY ("deletedBy") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity"
ADD CONSTRAINT "Activity_deletedBy_fkey"
FOREIGN KEY ("deletedBy") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
