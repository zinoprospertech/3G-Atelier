CREATE TABLE cms_content (
  section TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_by TEXT NOT NULL
);

CREATE TABLE cms_roles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  permissions TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE cms_admins (
  email TEXT PRIMARY KEY,
  role_id TEXT NOT NULL REFERENCES cms_roles(id),
  is_superadmin INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE cms_audit_log (
  id INTEGER PRIMARY KEY,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO cms_roles (id, name, permissions) VALUES
  ('superadmin', 'Super admin', '["site_info","pages_navigation","catalog","gallery","forms","seo","submissions","admins"]'),
  ('content-editor', 'Content editor', '["site_info","pages_navigation","catalog","gallery","forms","seo"]');
