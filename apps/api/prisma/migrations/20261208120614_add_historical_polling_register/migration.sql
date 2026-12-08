/*
  Warnings:

  - A unique constraint covering the columns `[sourceCode]` on the table `PollingStream` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "PollingStream" ADD COLUMN     "sourceCode" TEXT;

-- CreateTable
CREATE TABLE "PollingRegister" (
    "id" UUID NOT NULL,
    "datasetId" UUID NOT NULL,
    "pollingStreamId" UUID NOT NULL,
    "electionYear" INTEGER NOT NULL,
    "registeredVoters" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PollingRegister_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PollingRegister_electionYear_idx" ON "PollingRegister"("electionYear");

-- CreateIndex
CREATE UNIQUE INDEX "PollingRegister_datasetId_pollingStreamId_key" ON "PollingRegister"("datasetId", "pollingStreamId");

-- CreateIndex
CREATE UNIQUE INDEX "PollingStream_sourceCode_key" ON "PollingStream"("sourceCode");

-- AddForeignKey
ALTER TABLE "PollingRegister" ADD CONSTRAINT "PollingRegister_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "GeographicDataset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PollingRegister" ADD CONSTRAINT "PollingRegister_pollingStreamId_fkey" FOREIGN KEY ("pollingStreamId") REFERENCES "PollingStream"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
