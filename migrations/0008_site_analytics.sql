CREATE TABLE cms_page_view_daily (
  view_date TEXT NOT NULL,
  path TEXT NOT NULL,
  view_count INTEGER NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  PRIMARY KEY (view_date, path)
);

UPDATE cms_roles
SET permissions = json_insert(permissions, '$[#]', 'site_analytics')
WHERE id = 'superadmin'
  AND NOT EXISTS (
    SELECT 1 FROM json_each(cms_roles.permissions)
    WHERE json_each.value = 'site_analytics'
  );
