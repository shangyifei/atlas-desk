-- Custom SQL migration file, put your code below! --
CREATE INDEX "messages_org_role_created_idx"
ON "messages" USING btree ("org_id","role","created_at");