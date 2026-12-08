-- Add official administrative identifiers.
-- Existing internal codes remain unchanged.

ALTER TABLE "Constituency"
ADD COLUMN "officialCode" TEXT;

ALTER TABLE "Ward"
ADD COLUMN "officialCode" TEXT;

-- Nullable unique indexes allow existing records to remain unpopulated.
CREATE UNIQUE INDEX "Constituency_officialCode_key"
ON "Constituency"("officialCode");

CREATE UNIQUE INDEX "Ward_officialCode_key"
ON "Ward"("officialCode");
