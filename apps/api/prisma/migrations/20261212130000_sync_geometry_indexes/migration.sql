CREATE INDEX IF NOT EXISTS "GeographicBoundary_geometry_gist_idx"
  ON "GeographicBoundary" USING GIST (geometry);

CREATE INDEX IF NOT EXISTS "OperationalZone_geometry_gist_idx"
  ON "OperationalZone" USING GIST (geometry);
