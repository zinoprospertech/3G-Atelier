ALTER TABLE feedback
  ADD COLUMN review_status TEXT NOT NULL DEFAULT 'pending'
  CHECK (review_status IN ('pending', 'approved', 'rejected'));

UPDATE cms_roles
SET permissions = '["site_info","pages_navigation","catalog","gallery","forms","seo","submissions","delete_submissions","review_moderation","admins"]'
WHERE id = 'superadmin';

UPDATE cms_content
SET data = json_insert(data, '$[#]', json_object('path', '/services', 'label', 'Services'))
WHERE section = 'navigation'
  AND NOT EXISTS (
    SELECT 1 FROM json_each(cms_content.data)
    WHERE json_extract(json_each.value, '$.path') = '/services'
  );

UPDATE cms_content
SET data = json_insert(data, '$[#]', json_object('path', '/reviews', 'label', 'Reviews'))
WHERE section = 'navigation'
  AND NOT EXISTS (
    SELECT 1 FROM json_each(cms_content.data)
    WHERE json_extract(json_each.value, '$.path') = '/reviews'
  );

UPDATE cms_content
SET data = json_set(
  data,
  '$."/services"',
  json_object(
    'title', 'Services | 3G Fashion Atelier',
    'description', 'Explore tailoring, couture, ready-to-wear, and styling services.',
    'image', '/images/p1.png'
  ),
  '$."/reviews"',
  json_object(
    'title', 'Client Reviews | 3G Fashion Atelier',
    'description', 'Read approved client reviews and share your experience.',
    'image', '/images/p1.png'
  )
)
WHERE section = 'seo';

UPDATE cms_content
SET data = json_set(
  data,
  '$.privacy.body',
  'Details you send through our forms are stored to respond to your request. Reviews stay private unless you choose to share them publicly and an administrator approves them. Cloudflare Turnstile checks for spam. Contact us to have your details removed.'
)
WHERE section = 'pages'
  AND json_extract(data, '$.privacy.body') =
    'Details you send through our forms are stored in our database and used only to respond to your request. Cloudflare Turnstile checks for spam. Contact us to have your details removed.';

UPDATE cms_content
SET data = json_set(
  data,
  '$.feedback.labels.publicConsent',
  'I agree to share my review publicly with my name and rating (optional).'
)
WHERE section = 'forms'
  AND json_type(data, '$.feedback.labels') = 'object';
