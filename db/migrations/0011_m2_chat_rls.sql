-- Custom SQL migration file, put your code below! --
ALTER TABLE "conversations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "conversations" FORCE ROW LEVEL SECURITY;

CREATE POLICY "conversations_tenant_isolation"
ON "conversations"
FOR ALL
TO atlas_app
USING (
  org_id = nullif(
    current_setting('app.current_org_id', true), ''
  )::uuid
)
WITH CHECK (
  org_id = nullif(
    current_setting('app.current_org_id', true), ''
  )::uuid
);
--> statement-breakpoint

ALTER TABLE "messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "messages" FORCE ROW LEVEL SECURITY;

CREATE POLICY "messages_tenant_isolation"
ON "messages"
FOR ALL
TO atlas_app
USING (
  org_id = nullif(
    current_setting('app.current_org_id', true), ''
  )::uuid
)
WITH CHECK (
  org_id = nullif(
    current_setting('app.current_org_id', true), ''
  )::uuid
);