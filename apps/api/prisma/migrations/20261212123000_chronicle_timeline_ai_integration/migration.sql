-- Chronicle event privacy, revision guards, and complete same-chronicle links.
CREATE TYPE "ChronicleEventVisibility" AS ENUM (
  'NARRATOR_ONLY',
  'CHRONICLE_PARTICIPANTS',
  'SELECTED_PLAYERS'
);

ALTER TABLE "chronicles"
  ADD COLUMN "timelineRevision" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "chronicle_events"
  ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "visibility" "ChronicleEventVisibility" NOT NULL DEFAULT 'NARRATOR_ONLY',
  ADD COLUMN "audienceUserIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "chronicle_session_scenes"
  ADD CONSTRAINT "chronicle_session_scenes_id_chronicleId_key"
  UNIQUE ("id", "chronicleId");

ALTER TABLE "chronicle_resource_bindings"
  ADD CONSTRAINT "chronicle_resource_bindings_id_chronicleId_key"
  UNIQUE ("id", "chronicleId");

CREATE TABLE "chronicle_event_resource_links" (
  "eventId" UUID NOT NULL,
  "bindingId" UUID NOT NULL,
  "chronicleId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chronicle_event_resource_links_pkey" PRIMARY KEY ("eventId", "bindingId"),
  CONSTRAINT "chronicle_event_resource_links_eventId_chronicleId_fkey"
    FOREIGN KEY ("eventId", "chronicleId")
    REFERENCES "chronicle_events"("id", "chronicleId")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "chronicle_event_resource_links_bindingId_chronicleId_fkey"
    FOREIGN KEY ("bindingId", "chronicleId")
    REFERENCES "chronicle_resource_bindings"("id", "chronicleId")
    ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "chronicle_event_resource_links_chronicleId_eventId_idx"
  ON "chronicle_event_resource_links"("chronicleId", "eventId");
CREATE INDEX "chronicle_event_resource_links_bindingId_idx"
  ON "chronicle_event_resource_links"("bindingId");

CREATE TABLE "chronicle_event_scene_links" (
  "eventId" UUID NOT NULL,
  "sceneId" UUID NOT NULL,
  "chronicleId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chronicle_event_scene_links_pkey" PRIMARY KEY ("eventId", "sceneId"),
  CONSTRAINT "chronicle_event_scene_links_eventId_chronicleId_fkey"
    FOREIGN KEY ("eventId", "chronicleId")
    REFERENCES "chronicle_events"("id", "chronicleId")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "chronicle_event_scene_links_sceneId_chronicleId_fkey"
    FOREIGN KEY ("sceneId", "chronicleId")
    REFERENCES "chronicle_session_scenes"("id", "chronicleId")
    ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "chronicle_event_scene_links_chronicleId_eventId_idx"
  ON "chronicle_event_scene_links"("chronicleId", "eventId");
CREATE INDEX "chronicle_event_scene_links_sceneId_idx"
  ON "chronicle_event_scene_links"("sceneId");
