CREATE TABLE "chronicle_world_move_transitions" (
  "id" UUID NOT NULL,
  "chronicleId" UUID NOT NULL,
  "noteId" UUID NOT NULL,
  "actorUserId" UUID NOT NULL,
  "backdropRevision" INTEGER NOT NULL,
  "action" TEXT NOT NULL,
  "beforeMove" JSONB,
  "afterMove" JSONB,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chronicle_world_move_transitions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chronicle_world_move_transitions_revision_check" CHECK ("backdropRevision" > 0),
  CONSTRAINT "chronicle_world_move_transitions_action_check" CHECK ("action" IN ('created', 'removed', 'status_changed', 'clock_changed', 'details_changed')),
  CONSTRAINT "chronicle_world_move_transitions_chronicleId_fkey" FOREIGN KEY ("chronicleId") REFERENCES "chronicles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chronicle_world_move_transitions_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "chronicle_world_move_transitions_chronicleId_noteId_createdAt_idx"
  ON "chronicle_world_move_transitions"("chronicleId", "noteId", "createdAt");
CREATE INDEX "chronicle_world_move_transitions_actorUserId_createdAt_idx"
  ON "chronicle_world_move_transitions"("actorUserId", "createdAt");
