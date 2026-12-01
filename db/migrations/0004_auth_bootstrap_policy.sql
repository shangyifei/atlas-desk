CREATE POLICY users_auth_email_read
ON users
FOR SELECT
TO atlas_app
USING (
  lower(email) = lower(
    nullif(
      current_setting('app.current_auth_email', true),
      ''
    )
  )
);

CREATE POLICY memberships_self_read
ON memberships
FOR SELECT
TO atlas_app
USING (
  user_id = nullif(
    current_setting('app.current_user_id', true),
    ''
  )::uuid
);

CREATE POLICY organizations_member_read
ON organizations
FOR SELECT
TO atlas_app
USING (
  EXISTS (
    SELECT 1
    FROM memberships
    WHERE memberships.org_id = organizations.id
      AND memberships.user_id = nullif(
        current_setting('app.current_user_id', true),
        ''
      )::uuid
  )
);