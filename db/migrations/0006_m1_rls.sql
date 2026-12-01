-- Custom SQL migration file, put your code below! --
-- documents
ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE documents FORCE ROW LEVEL SECURITY;

CREATE POLICY documents_tenant_isolation
ON documents
FOR ALL
TO atlas_app
USING (
  org_id = nullif(
    current_setting('app.current_org_id', true),
    ''
  )::uuid
)
WITH CHECK (
  org_id = nullif(
    current_setting('app.current_org_id', true),
    ''
  )::uuid
);

-- document_versions
ALTER TABLE document_versions
ENABLE ROW LEVEL SECURITY;

ALTER TABLE document_versions
FORCE ROW LEVEL SECURITY;

CREATE POLICY document_versions_tenant_isolation
ON document_versions
FOR ALL
TO atlas_app
USING (
  org_id = nullif(
    current_setting('app.current_org_id', true),
    ''
  )::uuid
)
WITH CHECK (
  org_id = nullif(
    current_setting('app.current_org_id', true),
    ''
  )::uuid
);

-- ingestion_jobs
ALTER TABLE ingestion_jobs
ENABLE ROW LEVEL SECURITY;

ALTER TABLE ingestion_jobs
FORCE ROW LEVEL SECURITY;

CREATE POLICY ingestion_jobs_tenant_isolation
ON ingestion_jobs
FOR ALL
TO atlas_app
USING (
  org_id = nullif(
    current_setting('app.current_org_id', true),
    ''
  )::uuid
)
WITH CHECK (
  org_id = nullif(
    current_setting('app.current_org_id', true),
    ''
  )::uuid
);

-- chunks
ALTER TABLE chunks ENABLE ROW LEVEL SECURITY;
ALTER TABLE chunks FORCE ROW LEVEL SECURITY;

CREATE POLICY chunks_tenant_isolation
ON chunks
FOR ALL
TO atlas_app
USING (
  org_id = nullif(
    current_setting('app.current_org_id', true),
    ''
  )::uuid
)
WITH CHECK (
  org_id = nullif(
    current_setting('app.current_org_id', true),
    ''
  )::uuid
);