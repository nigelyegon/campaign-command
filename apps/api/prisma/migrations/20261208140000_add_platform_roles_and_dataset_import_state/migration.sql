CREATE TYPE "PlatformRole" AS ENUM (
    'USER',
    'GEOGRAPHY_ADMIN',
    'SUPER_ADMIN'
);

ALTER TABLE "User"
ADD COLUMN "platformRole" "PlatformRole" NOT NULL DEFAULT 'USER';

ALTER TABLE "GeographicDataset"
ALTER COLUMN "importedAt" DROP DEFAULT,
ALTER COLUMN "importedAt" DROP NOT NULL;
