-- Add optional ward geometry and registered voter count.
-- Existing Ward records are preserved.

ALTER TABLE "Ward"
ADD COLUMN "boundary" geometry(MultiPolygon, 4326);

ALTER TABLE "Ward"
ADD COLUMN "registeredVoters" INTEGER;
