CREATE TABLE "chronicle_ai_proposal_imports" (
  "id" UUID NOT NULL,
  "chronicleId" UUID NOT NULL,
  "actorUserId" UUID NOT NULL,
  "sourceExportGeneratedAt" TIMESTAMPTZ(3),
  "proposalCount" INTEGER NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMPTZ(3),
  CONSTRAINT "chronicle_ai_proposal_imports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chronicle_ai_proposal_imports_count_check" CHECK ("proposalCount" BETWEEN 1 AND 50),
  CONSTRAINT "chronicle_ai_proposal_imports_chronicleId_fkey" FOREIGN KEY ("chronicleId") REFERENCES "chronicles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "chronicle_ai_proposal_imports_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "chronicle_ai_proposal_imports_chronicleId_actorUserId_createdAt_idx"
  ON "chronicle_ai_proposal_imports"("chronicleId", "actorUserId", "createdAt");

CREATE TABLE "chronicle_ai_proposal_import_items" (
  "id" UUID NOT NULL,
  "batchId" UUID NOT NULL,
  "clientId" TEXT NOT NULL,
  "operation" TEXT NOT NULL,
  "targetKind" TEXT,
  "targetId" UUID,
  "proposal" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "resultCode" TEXT,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "chronicle_ai_proposal_import_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "chronicle_ai_proposal_import_items_status_check" CHECK ("status" IN ('pending', 'applied', 'failed')),
  CONSTRAINT "chronicle_ai_proposal_import_items_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "chronicle_ai_proposal_imports"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "chronicle_ai_proposal_import_items_batchId_clientId_key"
  ON "chronicle_ai_proposal_import_items"("batchId", "clientId");
CREATE INDEX "chronicle_ai_proposal_import_items_batchId_status_idx"
  ON "chronicle_ai_proposal_import_items"("batchId", "status");
