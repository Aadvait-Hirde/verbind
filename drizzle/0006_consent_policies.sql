ALTER TABLE "workspaces" ADD COLUMN IF NOT EXISTS "consent_policies" jsonb DEFAULT '{"transfer":"ask","location":"ask","binary":"ask","identity":"ask"}'::jsonb NOT NULL;
