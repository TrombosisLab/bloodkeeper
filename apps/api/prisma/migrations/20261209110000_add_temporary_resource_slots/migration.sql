-- Add reusable temporal resource slots with immutable identity rows per use.
CREATE TABLE "temporary_resource_slots" (
  "id" UUID NOT NULL,
  "ownerId" UUID NOT NULL,
  "chronicleId" UUID NOT NULL,
  "kind" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'active',
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "temporary_resource_slots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "temporary_resource_slots_kind_check" CHECK ("kind" IN ('npc','location','organization','artifact','document'))
);

CREATE TABLE "temporary_resource_instances" (
  "id" UUID NOT NULL,
  "slotId" UUID NOT NULL,
  "resourceId" UUID NOT NULL,
  "state" TEXT NOT NULL DEFAULT 'IN_USE',
  "startedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "releasedAt" TIMESTAMPTZ(3),
  "promotedAt" TIMESTAMPTZ(3),
  CONSTRAINT "temporary_resource_instances_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "temporary_resource_instances_state_check" CHECK ("state" IN ('IN_USE','RELEASED','PROMOTED'))
);

CREATE UNIQUE INDEX "temporary_resource_instances_resourceId_key" ON "temporary_resource_instances"("resourceId");
CREATE INDEX "temporary_resource_slots_ownerId_chronicleId_status_idx" ON "temporary_resource_slots"("ownerId","chronicleId","status");
CREATE INDEX "temporary_resource_instances_slotId_state_idx" ON "temporary_resource_instances"("slotId","state");
CREATE UNIQUE INDEX "temporary_resource_instances_one_in_use_per_slot" ON "temporary_resource_instances"("slotId") WHERE "state" = 'IN_USE';

ALTER TABLE "temporary_resource_slots"
  ADD CONSTRAINT "temporary_resource_slots_ownerId_fkey"
  FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "temporary_resource_slots"
  ADD CONSTRAINT "temporary_resource_slots_chronicleId_fkey"
  FOREIGN KEY ("chronicleId") REFERENCES "chronicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "temporary_resource_instances"
  ADD CONSTRAINT "temporary_resource_instances_slotId_fkey"
  FOREIGN KEY ("slotId") REFERENCES "temporary_resource_slots"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "temporary_resource_instances"
  ADD CONSTRAINT "temporary_resource_instances_resourceId_fkey"
  FOREIGN KEY ("resourceId") REFERENCES "library_resources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
