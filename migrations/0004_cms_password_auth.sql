ALTER TABLE cms_admins ADD COLUMN password_hash TEXT;

CREATE TABLE cms_login_attempts (
  ip_hash TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  window_started_at INTEGER NOT NULL
);
