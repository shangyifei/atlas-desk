-- Custom SQL migration file, put your code below! --
-- organizations
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organizations FORCE ROW LEVEL SECURITY;

CREATE POLICY organizations_tenant_isolation
ON organizations
FOR ALL
TO atlas_app
USING (
  id = nullif(
    current_setting('app.current_org_id', true),
    ''
  )::uuid
)
WITH CHECK (
  id = nullif(
    current_setting('app.current_org_id', true),
    ''
  )::uuid
);

-- memberships
ALTER TABLE memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE memberships FORCE ROW LEVEL SECURITY;

CREATE POLICY memberships_tenant_isolation
ON memberships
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

-- knowledge_spaces
ALTER TABLE knowledge_spaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE knowledge_spaces FORCE ROW LEVEL SECURITY;

CREATE POLICY knowledge_spaces_tenant_isolation
ON knowledge_spaces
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

-- users
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;

CREATE POLICY users_tenant_read
ON users
FOR SELECT
TO atlas_app
USING (
  id = nullif(
    current_setting('app.current_user_id', true),
    ''
  )::uuid
  OR EXISTS (
    SELECT 1
    FROM memberships
    WHERE memberships.user_id = users.id
      AND memberships.org_id = nullif(
        current_setting('app.current_org_id', true),
        ''
      )::uuid
  )
);

CREATE POLICY users_self_update
ON users
FOR UPDATE
TO atlas_app
USING (
  id = nullif(
    current_setting('app.current_user_id', true),
    ''
  )::uuid
)
WITH CHECK (
  id = nullif(
    current_setting('app.current_user_id', true),
    ''
  )::uuid
);