ALTER TABLE "chronicle_story_milestones"
ADD COLUMN "status" TEXT NOT NULL DEFAULT 'planned';

UPDATE "chronicle_story_milestones"
SET "status" = 'achieved'
WHERE "completedAt" IS NOT NULL;
