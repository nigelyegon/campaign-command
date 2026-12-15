-- DropIndex
DROP INDEX "activity_location_area_gist";

-- DropIndex
DROP INDEX "activity_location_point_gist";

-- DropIndex
DROP INDEX "GeographicBoundary_geometry_gist_idx";

-- DropIndex
DROP INDEX "OperationalZone_geometry_gist_idx";

-- DropIndex
DROP INDEX "task_location_area_gist";

-- DropIndex
DROP INDEX "task_location_point_gist";

-- AlterTable
ALTER TABLE "Activity" ADD COLUMN     "locationPoints" JSONB;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "locationPoints" JSONB;
