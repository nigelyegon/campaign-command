-- Restore manually managed PostGIS spatial indexes.
-- Prisma does not represent these unsupported geometry/geography indexes
-- in the Prisma schema.

CREATE INDEX IF NOT EXISTS "GeographicBoundary_geometry_gist_idx"
ON "GeographicBoundary" USING GIST (geometry);

CREATE INDEX IF NOT EXISTS "OperationalZone_geometry_gist_idx"
ON "OperationalZone" USING GIST (geometry);

CREATE INDEX IF NOT EXISTS task_location_point_gist
ON "Task" USING GIST ("locationPoint");

CREATE INDEX IF NOT EXISTS task_location_area_gist
ON "Task" USING GIST ("locationArea");

CREATE INDEX IF NOT EXISTS activity_location_point_gist
ON "Activity" USING GIST ("locationPoint");

CREATE INDEX IF NOT EXISTS activity_location_area_gist
ON "Activity" USING GIST ("locationArea");
