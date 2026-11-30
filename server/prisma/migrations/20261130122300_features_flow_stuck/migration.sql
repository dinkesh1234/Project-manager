-- Non-destructive migration: adds projectType, detectedFeatures, features, flowStage, isStuck, stuckNote
ALTER TABLE "Project"
  ADD COLUMN IF NOT EXISTS "projectType" TEXT NOT NULL DEFAULT 'other',
  ADD COLUMN IF NOT EXISTS "detectedFeatures" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "Step"
  ADD COLUMN IF NOT EXISTS "features" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN IF NOT EXISTS "flowStage" TEXT,
  ADD COLUMN IF NOT EXISTS "isStuck" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "stuckNote" TEXT;
