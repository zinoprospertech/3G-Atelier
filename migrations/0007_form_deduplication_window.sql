ALTER TABLE orders RENAME TO orders_before_dedupe_window;
CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  hash TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO orders (id, hash, data, created_at)
  SELECT id, hash, data, created_at FROM orders_before_dedupe_window;
CREATE INDEX orders_recent_duplicate ON orders(hash, created_at);

ALTER TABLE feedback RENAME TO feedback_before_dedupe_window;
CREATE TABLE feedback (
  id INTEGER PRIMARY KEY,
  hash TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  review_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (review_status IN ('pending', 'approved', 'rejected'))
);
INSERT INTO feedback (id, hash, data, created_at, review_status)
  SELECT id, hash, data, created_at, review_status FROM feedback_before_dedupe_window;
CREATE INDEX feedback_recent_duplicate ON feedback(hash, created_at);

ALTER TABLE registrations RENAME TO registrations_before_dedupe_window;
CREATE TABLE registrations (
  id INTEGER PRIMARY KEY,
  hash TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO registrations (id, hash, data, created_at)
  SELECT id, hash, data, created_at FROM registrations_before_dedupe_window;
CREATE INDEX registrations_recent_duplicate ON registrations(hash, created_at);

ALTER TABLE newsletter RENAME TO newsletter_before_dedupe_window;
CREATE TABLE newsletter (
  id INTEGER PRIMARY KEY,
  hash TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
INSERT INTO newsletter (id, hash, data, created_at)
  SELECT id, hash, data, created_at FROM newsletter_before_dedupe_window;
CREATE INDEX newsletter_recent_duplicate ON newsletter(hash, created_at);
