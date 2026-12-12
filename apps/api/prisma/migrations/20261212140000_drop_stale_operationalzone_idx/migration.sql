-- The old two-column index was superseded by the _deletedAt variant.
-- This migration is a no-op at the DB level (index already gone) but
-- aligns Prisma's migration history with the actual schema.
DROP INDEX IF EXISTS "OperationalZone_campaignId_status_idx";
