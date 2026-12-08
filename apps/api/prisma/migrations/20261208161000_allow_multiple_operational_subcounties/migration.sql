-- Allow operational sub-county boundaries to reference their parent county.
ALTER TABLE "GeographicBoundary"
DROP CONSTRAINT "GeographicBoundary_level_reference_check";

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
    OR
    (
        "level" = 'OPERATIONAL_SUBCOUNTY'
        AND "countyId" IS NOT NULL
        AND "constituencyId" IS NULL
        AND "wardId" IS NULL
    )
);

-- County uniqueness applies only to actual county boundaries.
-- Multiple operational sub-counties may reference the same county.
DROP INDEX "GeographicBoundary_dataset_county_unique_idx";

CREATE UNIQUE INDEX "GeographicBoundary_dataset_county_unique_idx"
ON "GeographicBoundary" ("datasetId", "countyId")
WHERE "level" = 'COUNTY'
  AND "countyId" IS NOT NULL;
