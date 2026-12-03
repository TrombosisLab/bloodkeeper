ALTER TABLE "chronicle_sessions"
ADD COLUMN "narrativeContext" JSONB;

ALTER TABLE "chronicle_session_scenes"
ADD COLUMN "narrativeContext" JSONB;
