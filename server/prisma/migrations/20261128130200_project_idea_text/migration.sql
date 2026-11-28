-- Ensure Project.idea uses PostgreSQL TEXT for up to 20,000+ character project blueprints
ALTER TABLE "Project" ALTER COLUMN "idea" TYPE TEXT;
