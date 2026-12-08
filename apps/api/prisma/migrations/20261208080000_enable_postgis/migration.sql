-- PostGIS must exist before migrations create geometry/geography columns.
CREATE EXTENSION IF NOT EXISTS postgis;
