/*
  Warnings:

  - A unique constraint covering the columns `[campaignId,userId]` on the table `Personnel` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex

-- DropIndex

-- AlterTable
ALTER TABLE "Personnel" ADD COLUMN     "userId" UUID;

-- CreateIndex
CREATE INDEX "Personnel_userId_idx" ON "Personnel"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Personnel_campaignId_userId_key" ON "Personnel"("campaignId", "userId");

-- AddForeignKey
ALTER TABLE "Personnel" ADD CONSTRAINT "Personnel_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
