/*
  Warnings:

  - Added the required column `createdById` to the `OperationalZone` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('DRAFT', 'OPEN', 'IN_PROGRESS', 'SUBMITTED', 'VERIFIED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AssignmentTargetType" AS ENUM ('PERSONNEL', 'TEAM');

-- CreateEnum
CREATE TYPE "FieldReportStatus" AS ENUM ('SUBMITTED', 'VERIFIED', 'REJECTED');

-- DropIndex

-- DropIndex

-- DropIndex

-- AlterTable
ALTER TABLE "OperationalZone" ADD COLUMN     "createdById" UUID NOT NULL,
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "deletedById" UUID,
ADD COLUMN     "deletionReason" TEXT;

-- CreateTable
CREATE TABLE "Task" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "activityId" UUID,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "TaskStatus" NOT NULL DEFAULT 'OPEN',
    "dueAt" TIMESTAMP(3),
    "createdById" UUID NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "deletedById" UUID,
    "deletionReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TaskAssignment" (
    "id" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "targetType" "AssignmentTargetType" NOT NULL,
    "personnelId" UUID,
    "teamId" UUID,
    "assignedById" UUID NOT NULL,
    "status" "TaskStatus" NOT NULL DEFAULT 'OPEN',
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaskAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FieldReport" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "submittedById" UUID NOT NULL,
    "summary" TEXT NOT NULL,
    "evidenceUrls" TEXT[],
    "status" "FieldReportStatus" NOT NULL DEFAULT 'SUBMITTED',
    "verifiedById" UUID,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FieldReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Task_campaignId_status_deletedAt_idx" ON "Task"("campaignId", "status", "deletedAt");

-- CreateIndex
CREATE INDEX "Task_campaignId_activityId_idx" ON "Task"("campaignId", "activityId");

-- CreateIndex
CREATE INDEX "Task_createdById_idx" ON "Task"("createdById");

-- CreateIndex
CREATE INDEX "Task_deletedById_idx" ON "Task"("deletedById");

-- CreateIndex
CREATE INDEX "TaskAssignment_personnelId_idx" ON "TaskAssignment"("personnelId");

-- CreateIndex
CREATE INDEX "TaskAssignment_teamId_idx" ON "TaskAssignment"("teamId");

-- CreateIndex
CREATE INDEX "TaskAssignment_assignedById_idx" ON "TaskAssignment"("assignedById");

-- CreateIndex
CREATE UNIQUE INDEX "TaskAssignment_taskId_personnelId_key" ON "TaskAssignment"("taskId", "personnelId");

-- CreateIndex
CREATE UNIQUE INDEX "TaskAssignment_taskId_teamId_key" ON "TaskAssignment"("taskId", "teamId");

-- CreateIndex
CREATE INDEX "FieldReport_campaignId_status_idx" ON "FieldReport"("campaignId", "status");

-- CreateIndex
CREATE INDEX "FieldReport_assignmentId_idx" ON "FieldReport"("assignmentId");

-- CreateIndex
CREATE INDEX "FieldReport_submittedById_idx" ON "FieldReport"("submittedById");

-- CreateIndex
CREATE INDEX "FieldReport_verifiedById_idx" ON "FieldReport"("verifiedById");

-- CreateIndex
CREATE INDEX "OperationalZone_campaignId_status_deletedAt_idx" ON "OperationalZone"("campaignId", "status", "deletedAt");

-- CreateIndex
CREATE INDEX "OperationalZone_createdById_idx" ON "OperationalZone"("createdById");

-- CreateIndex
CREATE INDEX "OperationalZone_deletedById_idx" ON "OperationalZone"("deletedById");

-- AddForeignKey
ALTER TABLE "OperationalZone" ADD CONSTRAINT "OperationalZone_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperationalZone" ADD CONSTRAINT "OperationalZone_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_deletedById_fkey" FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskAssignment" ADD CONSTRAINT "TaskAssignment_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskAssignment" ADD CONSTRAINT "TaskAssignment_personnelId_fkey" FOREIGN KEY ("personnelId") REFERENCES "Personnel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskAssignment" ADD CONSTRAINT "TaskAssignment_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "Team"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TaskAssignment" ADD CONSTRAINT "TaskAssignment_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldReport" ADD CONSTRAINT "FieldReport_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldReport" ADD CONSTRAINT "FieldReport_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "TaskAssignment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldReport" ADD CONSTRAINT "FieldReport_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldReport" ADD CONSTRAINT "FieldReport_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "TaskAssignment"
  ADD CONSTRAINT task_assignment_target_check CHECK (
    ("targetType" = 'PERSONNEL' AND "personnelId" IS NOT NULL AND "teamId" IS NULL)
    OR
    ("targetType" = 'TEAM' AND "teamId" IS NOT NULL AND "personnelId" IS NULL)
  );
