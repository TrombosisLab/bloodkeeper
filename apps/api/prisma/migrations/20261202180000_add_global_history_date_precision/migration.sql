ALTER TABLE "global_history_entries"
  ADD COLUMN "startMonth" INTEGER,
  ADD COLUMN "startDay" INTEGER,
  ADD COLUMN "endMonth" INTEGER,
  ADD COLUMN "endDay" INTEGER;

CREATE INDEX "global_history_entries_date_order_idx"
  ON "global_history_entries"("status", "visibility", "startYear", "startMonth", "startDay");
