-- CreateEnum
CREATE TYPE "GeographicBoundaryLevel" AS ENUM ('COUNTY', 'CONSTITUENCY', 'WARD');

-- CreateEnum
CREATE TYPE "OperationalZoneStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ARCHIVED');

-- CreateTable
CREATE TABLE "GeographicDataset" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "publisher" TEXT NOT NULL,
    "sourceName" TEXT NOT NULL,
    "sourceUrl" TEXT,
    "licence" TEXT,
    "version" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "retrievedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "checksum" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeographicDataset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeographicBoundary" (
    "id" UUID NOT NULL,
    "datasetId" UUID NOT NULL,
    "level" "GeographicBoundaryLevel" NOT NULL,
    "countyId" UUID,
    "constituencyId" UUID,
    "wardId" UUID,
    "sourceFeatureId" TEXT,
    "properties" JSONB,
    "geometry" geometry(MultiPolygon, 4326) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeographicBoundary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PollingStream" (
    "id" UUID NOT NULL,
    "pollingCentreId" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PollingStream_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperationalZone" (
    "id" UUID NOT NULL,
    "campaignId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "OperationalZoneStatus" NOT NULL DEFAULT 'DRAFT',
    "geometry" geometry(MultiPolygon, 4326) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OperationalZone_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "GeographicDataset_publisher_idx" ON "GeographicDataset"("publisher");

-- CreateIndex
CREATE UNIQUE INDEX "GeographicDataset_publisher_sourceName_version_key" ON "GeographicDataset"("publisher", "sourceName", "version");

-- CreateIndex
CREATE INDEX "GeographicBoundary_datasetId_level_idx" ON "GeographicBoundary"("datasetId", "level");

-- CreateIndex
CREATE INDEX "GeographicBoundary_countyId_idx" ON "GeographicBoundary"("countyId");

-- CreateIndex
CREATE INDEX "GeographicBoundary_constituencyId_idx" ON "GeographicBoundary"("constituencyId");

-- CreateIndex
CREATE INDEX "GeographicBoundary_wardId_idx" ON "GeographicBoundary"("wardId");

-- CreateIndex
CREATE UNIQUE INDEX "GeographicBoundary_datasetId_sourceFeatureId_key" ON "GeographicBoundary"("datasetId", "sourceFeatureId");

-- CreateIndex
CREATE INDEX "PollingStream_pollingCentreId_isActive_idx" ON "PollingStream"("pollingCentreId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "PollingStream_pollingCentreId_code_key" ON "PollingStream"("pollingCentreId", "code");

-- CreateIndex
CREATE INDEX "OperationalZone_campaignId_status_idx" ON "OperationalZone"("campaignId", "status");

-- AddForeignKey
ALTER TABLE "GeographicBoundary" ADD CONSTRAINT "GeographicBoundary_datasetId_fkey" FOREIGN KEY ("datasetId") REFERENCES "GeographicDataset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeographicBoundary" ADD CONSTRAINT "GeographicBoundary_countyId_fkey" FOREIGN KEY ("countyId") REFERENCES "County"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeographicBoundary" ADD CONSTRAINT "GeographicBoundary_constituencyId_fkey" FOREIGN KEY ("constituencyId") REFERENCES "Constituency"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeographicBoundary" ADD CONSTRAINT "GeographicBoundary_wardId_fkey" FOREIGN KEY ("wardId") REFERENCES "Ward"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PollingStream" ADD CONSTRAINT "PollingStream_pollingCentreId_fkey" FOREIGN KEY ("pollingCentreId") REFERENCES "PollingCentre"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperationalZone" ADD CONSTRAINT "OperationalZone_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "Campaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- --------------------------------------
-- POSTGIS SPATIAL INDEXES
-- --------------------------------------

CREATE INDEX "GeographicBoundary_geometry_gist_idx"
ON "GeographicBoundary"
USING GIST ("geometry");

CREATE INDEX "OperationalZone_geometry_gist_idx"
ON "OperationalZone"
USING GIST ("geometry");

-- --------------------------------------
-- GEOGRAPHIC BOUNDARY INTEGRITY
-- Exactly one administrative level per boundary
-- --------------------------------------

ALTER TABLE "GeographicBoundary"
ADD CONSTRAINT "GeographicBoundary_level_reference_check"
CHECK (
    (
        "level" = 'COUNTY'
        AND "countyId" IS NOT NULL
        AND "constituencyId" IS NULL
        AND "wardId" IS NULL
    )
    OR
    (
        "level" = 'CONSTITUENCY'
        AND "countyId" IS NULL
        AND "constituencyId" IS NOT NULL
        AND "wardId" IS NULL
    )
    OR
    (
        "level" = 'WARD'
        AND "countyId" IS NULL
        AND "constituencyId" IS NULL
        AND "wardId" IS NOT NULL
    )
);

-- Prevent duplicate administrative boundaries within a dataset.

CREATE UNIQUE INDEX "GeographicBoundary_dataset_county_unique_idx"
ON "GeographicBoundary" ("datasetId", "countyId")
WHERE "countyId" IS NOT NULL;

CREATE UNIQUE INDEX "GeographicBoundary_dataset_constituency_unique_idx"
ON "GeographicBoundary" ("datasetId", "constituencyId")
WHERE "constituencyId" IS NOT NULL;

CREATE UNIQUE INDEX "GeographicBoundary_dataset_ward_unique_idx"
ON "GeographicBoundary" ("datasetId", "wardId")
WHERE "wardId" IS NOT NULL;

-- --------------------------------------
-- GEOMETRY VALIDITY
-- --------------------------------------

ALTER TABLE "GeographicBoundary"
ADD CONSTRAINT "GeographicBoundary_geometry_valid_check"
CHECK (ST_IsValid("geometry") AND NOT ST_IsEmpty("geometry"));

ALTER TABLE "OperationalZone"
ADD CONSTRAINT "OperationalZone_geometry_valid_check"
CHECK (ST_IsValid("geometry") AND NOT ST_IsEmpty("geometry"));

