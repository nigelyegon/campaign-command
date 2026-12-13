-- AlterTable
ALTER TABLE "Activity" ADD COLUMN     "constituencyId" UUID,
ADD COLUMN     "locationArea" geometry(MultiPolygon, 4326),
ADD COLUMN     "locationPoint" geography(Point, 4326),
ADD COLUMN     "wardId" UUID;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "constituencyId" UUID,
ADD COLUMN     "locationArea" geometry(MultiPolygon, 4326),
ADD COLUMN     "locationPoint" geography(Point, 4326),
ADD COLUMN     "wardId" UUID;

-- CreateIndex
CREATE INDEX "Activity_wardId_idx" ON "Activity"("wardId");

-- CreateIndex
CREATE INDEX "Activity_constituencyId_idx" ON "Activity"("constituencyId");

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_wardId_fkey" FOREIGN KEY ("wardId") REFERENCES "Ward"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_constituencyId_fkey" FOREIGN KEY ("constituencyId") REFERENCES "Constituency"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_wardId_fkey" FOREIGN KEY ("wardId") REFERENCES "Ward"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_constituencyId_fkey" FOREIGN KEY ("constituencyId") REFERENCES "Constituency"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX IF NOT EXISTS task_location_point_gist ON "Task" USING GIST ("locationPoint");
CREATE INDEX IF NOT EXISTS task_location_area_gist ON "Task" USING GIST ("locationArea");
CREATE INDEX IF NOT EXISTS activity_location_point_gist ON "Activity" USING GIST ("locationPoint");
CREATE INDEX IF NOT EXISTS activity_location_area_gist ON "Activity" USING GIST ("locationArea");
