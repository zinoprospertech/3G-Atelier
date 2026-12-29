ALTER TABLE cms_audit_log ADD COLUMN details TEXT NOT NULL DEFAULT '';

UPDATE cms_roles
SET permissions = json_insert(permissions, '$[#]', 'content_approval')
WHERE id = 'superadmin'
  AND NOT EXISTS (
    SELECT 1 FROM json_each(cms_roles.permissions)
    WHERE json_each.value = 'content_approval'
  );

UPDATE cms_roles
SET permissions = json_insert(permissions, '$[#]', 'team_meetings')
WHERE id = 'superadmin'
  AND NOT EXISTS (
    SELECT 1 FROM json_each(cms_roles.permissions)
    WHERE json_each.value = 'team_meetings'
  );

CREATE TABLE cms_role_history (
  id INTEGER PRIMARY KEY,
  role_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  target_admin TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  before_data TEXT,
  after_data TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX cms_role_history_role ON cms_role_history(role_id, id DESC);

CREATE TABLE cms_content_revisions (
  id TEXT PRIMARY KEY,
  section TEXT NOT NULL,
  data TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending', 'published', 'rejected')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  submitted_at TEXT,
  reviewed_by TEXT,
  reviewed_at TEXT,
  review_note TEXT NOT NULL DEFAULT '',
  review_token TEXT NOT NULL DEFAULT ''
);

CREATE INDEX cms_content_revisions_status ON cms_content_revisions(status, submitted_at DESC);
CREATE INDEX cms_content_revisions_author ON cms_content_revisions(created_by, section, created_at DESC);

CREATE TABLE cms_content_history (
  id INTEGER PRIMARY KEY,
  revision_id TEXT NOT NULL,
  section TEXT NOT NULL,
  data TEXT NOT NULL,
  published_by TEXT NOT NULL,
  published_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX cms_content_history_section ON cms_content_history(section, id DESC);

INSERT INTO cms_content_history (revision_id, section, data, published_by, published_at)
SELECT 'baseline-' || section, section, data, updated_by, updated_at
FROM cms_content;

CREATE TABLE cms_notifications (
  id TEXT PRIMARY KEY,
  recipient_email TEXT NOT NULL REFERENCES cms_admins(email) ON UPDATE CASCADE ON DELETE CASCADE,
  actor_email TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  target_path TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at TEXT
);

CREATE INDEX cms_notifications_recipient ON cms_notifications(recipient_email, read_at, created_at DESC);

CREATE TABLE cms_task_watchers (
  task_id TEXT NOT NULL REFERENCES cms_tasks(id) ON DELETE CASCADE,
  email TEXT NOT NULL REFERENCES cms_admins(email) ON UPDATE CASCADE ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (task_id, email)
);

CREATE TABLE cms_meetings (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  meeting_date TEXT NOT NULL DEFAULT '',
  attendees TEXT NOT NULL DEFAULT '[]',
  agenda TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX cms_meetings_date ON cms_meetings(meeting_date DESC, updated_at DESC);

ALTER TABLE cms_tasks ADD COLUMN meeting_id TEXT REFERENCES cms_meetings(id) ON DELETE SET NULL;
