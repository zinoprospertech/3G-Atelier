ALTER TABLE cms_roles ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE cms_roles ADD COLUMN color TEXT NOT NULL DEFAULT 'plum';
ALTER TABLE cms_roles ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';
UPDATE cms_roles SET updated_at = created_at WHERE updated_at = '';

ALTER TABLE cms_admins ADD COLUMN display_name TEXT NOT NULL DEFAULT '';
ALTER TABLE cms_admins ADD COLUMN job_title TEXT NOT NULL DEFAULT '';
ALTER TABLE cms_admins ADD COLUMN bio TEXT NOT NULL DEFAULT '';
ALTER TABLE cms_admins ADD COLUMN avatar_url TEXT NOT NULL DEFAULT '';
ALTER TABLE cms_admins ADD COLUMN profile_updated_at TEXT NOT NULL DEFAULT '';

UPDATE cms_roles
SET permissions = json_insert(permissions, '$[#]', 'team_workspace')
WHERE id = 'superadmin'
  AND NOT EXISTS (
    SELECT 1 FROM json_each(cms_roles.permissions)
    WHERE json_each.value = 'team_workspace'
  );

CREATE TABLE cms_tasks (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'in_progress', 'done')),
  priority TEXT NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'urgent')),
  assignee_email TEXT REFERENCES cms_admins(email) ON UPDATE CASCADE ON DELETE SET NULL,
  created_by TEXT NOT NULL,
  due_date TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX cms_tasks_updated_at ON cms_tasks(updated_at DESC);
CREATE INDEX cms_tasks_assignee ON cms_tasks(assignee_email);

CREATE TABLE cms_task_comments (
  id TEXT PRIMARY KEY,
  task_id TEXT NOT NULL REFERENCES cms_tasks(id) ON DELETE CASCADE,
  author_email TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX cms_task_comments_task ON cms_task_comments(task_id, created_at);
