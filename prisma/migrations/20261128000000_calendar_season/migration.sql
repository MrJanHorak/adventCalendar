-- Preserve existing calendars in their creation year. Owners can change this in settings.
ALTER TABLE "Calendar" ADD COLUMN "seasonYear" INTEGER;
ALTER TABLE "Calendar" ADD COLUMN "timeZone" TEXT NOT NULL DEFAULT 'UTC';
UPDATE "Calendar" SET "seasonYear" = EXTRACT(YEAR FROM "createdAt")::INTEGER;
ALTER TABLE "Calendar" ALTER COLUMN "seasonYear" SET NOT NULL;
