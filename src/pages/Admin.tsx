import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import {
  cmsPermissions,
  type CmsAdmin,
  type CmsPermission,
  type CmsRole,
  type CmsSection,
  type CmsSession,
  type SiteContent,
} from "../cms";
import { useContent } from "../data/content-context";
import { defaultContent } from "../data/default-content";

type ApiError = { message?: string };
type Submission = {
  id: number;
  data: Record<string, string>;
  createdAt: string;
};
type MediaItem = { key: string; url: string; size: number; uploadedAt: string };

const sections: Array<{ id: CmsSection; label: string; permission: CmsPermission }> = [
  { id: "site", label: "Business details", permission: "site_info" },
  { id: "navigation", label: "Navigation", permission: "pages_navigation" },
  { id: "pages", label: "Pages", permission: "pages_navigation" },
  { id: "catalog", label: "Products and prices", permission: "catalog" },
  { id: "gallery", label: "Gallery", permission: "gallery" },
  { id: "forms", label: "Form copy", permission: "forms" },
  { id: "seo", label: "SEO", permission: "seo" },
];

const siteFields: Array<{
  key: keyof SiteContent["site"];
  label: string;
  multiline?: boolean;
}> = [
  { key: "name", label: "Atelier name" },
  { key: "logo", label: "Logo image URL" },
  { key: "email", label: "Public contact / owner email" },
  { key: "phone", label: "Phone number" },
  { key: "wa", label: "WhatsApp number" },
  { key: "hours", label: "Opening hours", multiline: true },
  { key: "address", label: "Business address", multiline: true },
  { key: "map", label: "Map or directions URL" },
];

class CmsApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      accept: "application/json",
      ...(init?.body instanceof FormData ? {} : { "content-type": "application/json" }),
      ...init?.headers,
    },
  });
  let result: T & ApiError;
  try {
    result = (await response.json()) as T & ApiError;
  } catch {
    throw new CmsApiError(`CMS request failed with HTTP ${response.status}.`, response.status);
  }
  if (!response.ok) {
    throw new CmsApiError(
      result.message || `CMS request failed with HTTP ${response.status}.`,
      response.status,
    );
  }
  return result;
}

function hasPermission(session: CmsSession, permission: CmsPermission) {
  return session.isSuperAdmin || session.permissions.includes(permission);
}

function generateStrongPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export default function Admin() {
  const { setContent } = useContent();
  const [session, setSession] = useState<CmsSession>();
  const [authRequired, setAuthRequired] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);
  const [content, setLocalContent] = useState<SiteContent>(defaultContent);
  const [siteDraft, setSiteDraft] = useState<SiteContent["site"]>(defaultContent.site);
  const [loadError, setLoadError] = useState("");
  const [activeSection, setActiveSection] = useState<CmsSection>("site");
  const [activePanel, setActivePanel] = useState<"content" | "submissions" | "admins">("content");
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [newAccountEmail, setNewAccountEmail] = useState("");
  const [emailMessage, setEmailMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const result = await api<{ user: CmsSession }>("/api/admin/session");
        const contentResult = await api<{ content: SiteContent }>("/api/admin/content");
        if (!active) return;
        setSession(result.user);
        setLocalContent(contentResult.content);
        setContent(contentResult.content);
      } catch (error) {
        if (!active) return;
        if (error instanceof CmsApiError && error.status === 401) {
          setAuthRequired(true);
        } else {
          setLoadError(error instanceof Error ? error.message : "Could not load the CMS.");
        }
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [setContent]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginBusy(true);
    setLoadError("");
    try {
      const result = await api<{ user: CmsSession }>("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const contentResult = await api<{ content: SiteContent }>("/api/admin/content");
      setSession(result.user);
      setAuthRequired(false);
      setLoginPassword("");
      setLocalContent(contentResult.content);
      setContent(contentResult.content);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not sign in.");
    } finally {
      setLoginBusy(false);
    }
  }

  async function signOut() {
    try {
      await api("/api/admin/logout", { method: "POST" });
      setSession(undefined);
      setAuthRequired(true);
      setLoginPassword("");
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not sign out.");
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setPasswordMessage("");
    try {
      await api("/api/admin/password", {
        method: "PUT",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setPasswordMessage("Password changed.");
    } catch (error) {
      setPasswordMessage(error instanceof Error ? error.message : "Could not change your password.");
    } finally {
      setBusy(false);
    }
  }

  async function changeAccountEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setEmailMessage("");
    try {
      const result = await api<{ user: CmsSession }>("/api/admin/account", {
        method: "PUT",
        body: JSON.stringify({ currentPassword: emailPassword, email: newAccountEmail }),
      });
      setSession(result.user);
      setEmailPassword("");
      setNewAccountEmail("");
      setEmailMessage("CMS sign-in email updated.");
    } catch (error) {
      setEmailMessage(error instanceof Error ? error.message : "Could not change your CMS email.");
    } finally {
      setBusy(false);
    }
  }

  async function copyNewPassword() {
    try {
      await navigator.clipboard.writeText(newPassword);
      setPasswordMessage("Generated password copied.");
    } catch {
      setPasswordMessage("Clipboard access failed. Select and copy the password manually.");
    }
  }

  useEffect(() => {
    setDraft(JSON.stringify(content[activeSection], null, 2));
    if (activeSection === "site") setSiteDraft(content.site);
  }, [activeSection, content]);

  function updateSiteField(key: keyof SiteContent["site"], value: string) {
    const updated = { ...siteDraft, [key]: value };
    setSiteDraft(updated);
    setDraft(JSON.stringify(updated, null, 2));
  }

  const allowedSections = session
    ? sections.filter((section) => hasPermission(session, section.permission))
    : [];

  useEffect(() => {
    if (!session) return;
    const currentSectionIsAllowed = sections.some(
      (section) => section.id === activeSection && hasPermission(session, section.permission),
    );
    if (!currentSectionIsAllowed) {
      const firstAllowed = sections.find((section) => hasPermission(session, section.permission));
      if (firstAllowed) setActiveSection(firstAllowed.id);
    }
  }, [activeSection, session]);

  async function saveContent() {
    setBusy(true);
    setMessage("");
    try {
      const value: unknown = JSON.parse(draft);
      await api("/api/admin/content", {
        method: "PUT",
        body: JSON.stringify({ section: activeSection, value }),
      });
      const updated = { ...content, [activeSection]: value } as SiteContent;
      setLocalContent(updated);
      setContent(updated);
      setMessage("Changes saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save these changes.");
    } finally {
      setBusy(false);
    }
  }

  if (!session) {
    return (
      <main className="mx-auto max-w-xl space-y-4 px-5 py-12">
        <h1>3G Atelier CMS</h1>
        {authRequired ? (
          <form className="space-y-4" onSubmit={(event) => void signIn(event)}>
            <p>Sign in with your CMS email and password.</p>
            <label className="block">
              Email
              <input
                className="field"
                type="email"
                autoComplete="username"
                value={loginEmail}
                onChange={(event) => setLoginEmail(event.target.value)}
                required
              />
            </label>
            <label className="block">
              Password
              <input
                className="field"
                type="password"
                autoComplete="current-password"
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
                required
              />
            </label>
            <button className="btn" disabled={loginBusy}>
              {loginBusy ? "Signing in…" : "Sign in"}
            </button>
            {loadError && <p role="alert">{loadError}</p>}
          </form>
        ) : loadError ? (
          <p role="alert">{loadError}</p>
        ) : (
          <p>Checking CMS sign-in…</p>
        )}
        {!authRequired && loadError && (
          <p>
            The public site remains available. If this is a new CMS deployment, check its required
            session secret and database migrations.
          </p>
        )}
        <a className="underline" href="/">Return to the public site</a>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-5 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <div>
          <h1>3G Atelier CMS</h1>
          <p>Signed in as {session.email}{session.isSuperAdmin ? " · Super admin" : ""}</p>
        </div>
        <div className="flex gap-4">
          <a className="underline" href="/">View public site</a>
          <button className="underline" onClick={() => void signOut()}>Sign out</button>
        </div>
      </header>

      <details className="border p-4">
        <summary className="cursor-pointer font-bold">Change your password</summary>
        <form className="mt-4 max-w-md space-y-3" onSubmit={(event) => void changePassword(event)}>
          <label className="block">
            Current password
            <input
              className="field"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
            />
          </label>
          <label className="block">
            New password (32+ random characters)
            <input
              className="field"
              type={showNewPassword ? "text" : "password"}
              autoComplete="new-password"
              minLength={32}
              maxLength={256}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="underline" onClick={() => setNewPassword(generateStrongPassword())}>
              Generate strong password
            </button>
            <button type="button" className="underline" onClick={() => setShowNewPassword((show) => !show)}>
              {showNewPassword ? "Hide" : "Show"}
            </button>
            <button type="button" className="underline" onClick={() => void copyNewPassword()} disabled={!newPassword}>
              Copy
            </button>
          </div>
          <button className="btn" disabled={busy}>Change password</button>
          <p role="status">{passwordMessage}</p>
        </form>
      </details>

      <details className="border p-4">
        <summary className="cursor-pointer font-bold">Change CMS sign-in email</summary>
        <form className="mt-4 max-w-md space-y-3" onSubmit={(event) => void changeAccountEmail(event)}>
          <p>Changing this updates the login email for this admin account only.</p>
          <label className="block">
            Current password
            <input
              className="field"
              type="password"
              autoComplete="current-password"
              value={emailPassword}
              onChange={(event) => setEmailPassword(event.target.value)}
              required
            />
          </label>
          <label className="block">
            New CMS email
            <input
              className="field"
              type="email"
              autoComplete="email"
              value={newAccountEmail}
              onChange={(event) => setNewAccountEmail(event.target.value)}
              required
            />
          </label>
          <button className="btn" disabled={busy}>Update sign-in email</button>
          <p role="status">{emailMessage}</p>
        </form>
      </details>

      <nav className="flex flex-wrap gap-3" aria-label="CMS sections">
        {allowedSections.length > 0 && (
          <button className="btn" onClick={() => setActivePanel("content")}>Content</button>
        )}
        {hasPermission(session, "submissions") && (
          <button className="btn" onClick={() => setActivePanel("submissions")}>Submissions</button>
        )}
        {hasPermission(session, "admins") && (
          <button className="btn" onClick={() => setActivePanel("admins")}>Admins & roles</button>
        )}
      </nav>

      {activePanel === "content" && allowedSections.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2" aria-label="Editable content">
            {allowedSections.map((section) => (
              <button
                key={section.id}
                className={activeSection === section.id ? "btn" : "border px-4 py-2"}
                onClick={() => setActiveSection(section.id)}
              >
                {section.label}
              </button>
            ))}
          </div>
          <p>
            Edit this section as JSON. Keep every displayed field, use double quotes, and save to
            publish it to the public site.
          </p>
          {activeSection === "site" ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {siteFields.map(({ key, label, multiline }) => (
                <label key={key} className="block">
                  {label}
                  {multiline ? (
                    <textarea
                      className="field"
                      value={siteDraft[key]}
                      onChange={(event) => updateSiteField(key, event.target.value)}
                    />
                  ) : (
                    <input
                      className="field"
                      type={key === "email" ? "email" : "text"}
                      value={siteDraft[key]}
                      onChange={(event) => updateSiteField(key, event.target.value)}
                    />
                  )}
                </label>
              ))}
            </div>
          ) : (
            <textarea
              aria-label={`${activeSection} content JSON`}
              className="field min-h-[30rem] font-mono text-sm"
              spellCheck={false}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
          )}
          <div className="flex flex-wrap items-center gap-4">
            <button className="btn" onClick={() => void saveContent()} disabled={busy}>
              {busy ? "Saving…" : "Save content"}
            </button>
            <span role="status">{message}</span>
          </div>
          {(activeSection === "catalog" || activeSection === "gallery") && (
            <MediaManager permission={activeSection} onMessage={setMessage} />
          )}
        </section>
      )}

      {activePanel === "submissions" && hasPermission(session, "submissions") && (
        <SubmissionManager />
      )}
      {activePanel === "admins" && hasPermission(session, "admins") && (
        <RoleManager session={session} />
      )}
    </main>
  );
}

function MediaManager({
  permission,
  onMessage,
}: {
  permission: "catalog" | "gallery";
  onMessage: (message: string) => void;
}) {
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [busy, setBusy] = useState(false);

  const loadMedia = useCallback(async () => {
    const result = await api<{ media: MediaItem[] }>(
      `/api/admin/media?permission=${permission}`,
    );
    setMedia(result.media);
  }, [permission]);

  useEffect(() => {
    void loadMedia().catch((error: unknown) => {
      onMessage(error instanceof Error ? error.message : "Could not load uploaded media.");
    });
  }, [loadMedia, onMessage]);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    setBusy(true);
    onMessage("");
    try {
      const form = new FormData();
      form.set("file", file);
      const result = await api<{ url: string }>(
        `/api/admin/media?permission=${permission}`,
        { method: "POST", body: form },
      );
      onMessage(`Uploaded ${result.url}. Add this URL to the image field in the JSON above.`);
      await loadMedia();
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "Could not upload this image.");
    } finally {
      setBusy(false);
      input.value = "";
    }
  }

  async function deleteImage(item: MediaItem) {
    if (!window.confirm("Delete this uploaded image? Any content still using it will show a broken image.")) {
      return;
    }
    setBusy(true);
    onMessage("");
    try {
      await api(
        `/api/admin/media?permission=${permission}&key=${encodeURIComponent(item.key)}`,
        { method: "DELETE" },
      );
      await loadMedia();
      onMessage("Image deleted.");
    } catch (error) {
      onMessage(error instanceof Error ? error.message : "Could not delete this image.");
    } finally {
      setBusy(false);
    }
  }

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      onMessage("Image URL copied.");
    } catch {
      onMessage(`Copy this image URL manually: ${url}`);
    }
  }

  return (
    <section className="space-y-3 border-t pt-4">
      <h2>Upload an image to D1</h2>
      <p>JPEG, PNG, or WebP; maximum 1 MB. Images are stored in D1 on the free plan.</p>
      <input
        aria-label="Upload an image"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(event) => void upload(event)}
        disabled={busy}
      />
      {media.length > 0 && (
        <ul className="space-y-2">
          {media.map((item) => (
            <li key={item.key} className="flex flex-wrap items-center gap-3">
              <img src={item.url} alt="" className="h-16 w-16 object-cover" />
              <code>{item.url}</code>
              <button
                className="underline"
                onClick={() => void copyUrl(item.url)}
              >
                Copy URL
              </button>
              <button
                className="underline"
                onClick={() => void deleteImage(item)}
                disabled={busy}
              >
                Delete image
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SubmissionManager() {
  const [type, setType] = useState("orders");
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const loadSubmissions = useCallback(async () => {
    const result = await api<{ submissions: Submission[] }>(
      `/api/admin/submissions?type=${type}`,
    );
    setSubmissions(result.submissions);
  }, [type]);

  useEffect(() => {
    setMessage("");
    void loadSubmissions().catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : "Could not load submissions.");
    });
  }, [loadSubmissions]);

  async function removeSubmission(id: number) {
    if (!window.confirm("Delete this submission permanently?")) return;
    setBusy(true);
    setMessage("");
    try {
      await api(`/api/admin/submissions?type=${type}&id=${id}`, { method: "DELETE" });
      await loadSubmissions();
      setMessage("Submission deleted.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not delete this submission.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <h2>Form submissions</h2>
      <label className="block max-w-xs">
        Form
        <select className="field" value={type} onChange={(event) => setType(event.target.value)}>
          <option value="orders">Orders</option>
          <option value="feedback">Feedback</option>
          <option value="registrations">Registrations</option>
          <option value="newsletter">Newsletter</option>
        </select>
      </label>
      <p role="status">{message}</p>
      {submissions.map((submission) => (
        <article key={submission.id} className="space-y-2 border p-4">
          <div className="flex flex-wrap justify-between gap-2">
            <strong>{submission.createdAt}</strong>
            <button
              className="underline"
              onClick={() => void removeSubmission(submission.id)}
              disabled={busy}
            >
              Delete
            </button>
          </div>
          <dl className="grid gap-2 sm:grid-cols-2">
            {Object.entries(submission.data).map(([key, value]) => (
              <div key={key}>
                <dt className="font-bold">{key}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </article>
      ))}
      {!submissions.length && !message && <p>No submissions found.</p>}
    </section>
  );
}

function RoleManager({ session }: { session: CmsSession }) {
  const [roles, setRoles] = useState<CmsRole[]>([]);
  const [admins, setAdmins] = useState<CmsAdmin[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [roleName, setRoleName] = useState("");
  const [rolePermissions, setRolePermissions] = useState<CmsPermission[]>([]);
  const [editingRoleId, setEditingRoleId] = useState<string>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const loadRoles = useCallback(async () => {
    const result = await api<{ roles: CmsRole[]; admins: CmsAdmin[] }>("/api/admin/roles");
    setRoles(result.roles);
    setAdmins(result.admins);
    setSelectedRoleId((current) =>
      result.roles.some((role) => role.id === current && role.id !== "superadmin")
        ? current
        : result.roles.find((role) => role.id !== "superadmin")?.id ?? "",
    );
  }, []);

  useEffect(() => {
    void loadRoles().catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : "Could not load roles.");
    });
  }, [loadRoles]);

  function togglePermission(permission: CmsPermission) {
    setRolePermissions((current) =>
      current.includes(permission)
        ? current.filter((item) => item !== permission)
        : [...current, permission],
    );
  }

  async function saveRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await api("/api/admin/roles", {
        method: editingRoleId ? "PUT" : "POST",
        body: JSON.stringify({
          kind: "role",
          id: editingRoleId,
          name: roleName,
          permissions: rolePermissions,
        }),
      });
      setRoleName("");
      setRolePermissions([]);
      setEditingRoleId(undefined);
      await loadRoles();
      setMessage("Role saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save this role.");
    } finally {
      setBusy(false);
    }
  }

  async function assignAdmin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await api("/api/admin/roles", {
        method: "POST",
        body: JSON.stringify({
          kind: "admin",
          email: adminEmail,
          roleId: selectedRoleId,
          password: adminPassword,
        }),
      });
      setAdminEmail("");
      await loadRoles();
      setMessage("Administrator saved. Share their initial password with them privately.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save this administrator.");
    } finally {
      setBusy(false);
    }
  }

  async function copyAdminPassword() {
    try {
      await navigator.clipboard.writeText(adminPassword);
      setMessage("Initial password copied.");
    } catch {
      setMessage("Clipboard access failed. Select and copy the password manually.");
    }
  }

  async function deleteEntry(kind: "role" | "admin", item: CmsRole | CmsAdmin) {
    const label = kind === "role" ? (item as CmsRole).name : (item as CmsAdmin).email;
    if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;
    setBusy(true);
    setMessage("");
    try {
      await api("/api/admin/roles", {
        method: "DELETE",
        body: JSON.stringify(
          kind === "role"
            ? { kind, id: (item as CmsRole).id }
            : { kind, email: (item as CmsAdmin).email },
        ),
      });
      await loadRoles();
      setMessage(`${kind === "role" ? "Role" : "Administrator"} deleted.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `Could not delete this ${kind}.`);
    } finally {
      setBusy(false);
    }
  }

  function editRole(role: CmsRole) {
    setEditingRoleId(role.id);
    setRoleName(role.name);
    setRolePermissions(role.permissions);
  }

  const assignableRoles = roles.filter((role) => role.id !== "superadmin");

  return (
    <section className="space-y-6">
      <h2>Admins and delegated roles</h2>
      <p>
        Super admins can grant any permission. Other administrators can only delegate permissions
        they already have. Each admin uses an individual password and can change it after signing in.
      </p>
      <form className="space-y-3 border p-4" onSubmit={(event) => void saveRole(event)}>
        <h3>{editingRoleId ? "Edit role" : "Create role"}</h3>
        <label className="block max-w-md">
          Role name
          <input
            className="field"
            value={roleName}
            onChange={(event) => setRoleName(event.target.value)}
            maxLength={60}
            required
          />
        </label>
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend>Permissions</legend>
          {cmsPermissions.map(({ id, label }) => {
            const allowed = session.isSuperAdmin || session.permissions.includes(id);
            return (
              <label key={id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={rolePermissions.includes(id)}
                  disabled={!allowed}
                  onChange={() => togglePermission(id)}
                />
                {label}
              </label>
            );
          })}
        </fieldset>
        <div className="flex flex-wrap gap-3">
          <button className="btn" disabled={busy}>{editingRoleId ? "Save role" : "Create role"}</button>
          {editingRoleId && (
            <button
              type="button"
              className="underline"
              onClick={() => {
                setEditingRoleId(undefined);
                setRoleName("");
                setRolePermissions([]);
              }}
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="space-y-2">
        <h3>Existing roles</h3>
        {roles.map((role) => (
          <article key={role.id} className="flex flex-wrap items-center justify-between gap-3 border p-3">
            <div>
              <strong>{role.name}</strong>
              <p>{role.permissions.map((permission) =>
                cmsPermissions.find((entry) => entry.id === permission)?.label ?? permission,
              ).join(", ") || "No permissions"}</p>
            </div>
            {role.id !== "superadmin" && (
              <div className="flex gap-3">
                <button className="underline" onClick={() => editRole(role)}>Edit</button>
                <button className="underline" onClick={() => void deleteEntry("role", role)} disabled={busy}>
                  Delete
                </button>
              </div>
            )}
          </article>
        ))}
      </div>

      <form className="space-y-3 border p-4" onSubmit={(event) => void assignAdmin(event)}>
        <h3>Assign administrator</h3>
        <label className="block max-w-md">
          Email
          <input
            className="field"
            type="email"
            value={adminEmail}
            onChange={(event) => setAdminEmail(event.target.value)}
            required
          />
        </label>
        <label className="block max-w-md">
          Initial password (32+ random characters)
          <input
            className="field"
            type={showAdminPassword ? "text" : "password"}
            autoComplete="new-password"
            minLength={32}
            maxLength={256}
            value={adminPassword}
            onChange={(event) => setAdminPassword(event.target.value)}
            required
          />
        </label>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="underline"
            onClick={() => setAdminPassword(generateStrongPassword())}
          >
            Generate strong password
          </button>
          <button
            type="button"
            className="underline"
            onClick={() => setShowAdminPassword((show) => !show)}
          >
            {showAdminPassword ? "Hide" : "Show"}
          </button>
          <button
            type="button"
            className="underline"
            onClick={() => void copyAdminPassword()}
            disabled={!adminPassword}
          >
            Copy password
          </button>
        </div>
        <label className="block max-w-md">
          Role
          <select
            className="field"
            value={selectedRoleId}
            onChange={(event) => setSelectedRoleId(event.target.value)}
            required
          >
            {assignableRoles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select>
        </label>
        <button className="btn" disabled={busy || !assignableRoles.length}>Save administrator</button>
      </form>

      <div className="space-y-2">
        <h3>Current administrators</h3>
        {admins.map((admin) => (
          <article key={admin.email} className="flex flex-wrap items-center justify-between gap-3 border p-3">
            <div>
              <strong>{admin.email}</strong>
              <p>{admin.isSuperAdmin ? "Super admin" : admin.roleName}</p>
            </div>
            {!admin.isSuperAdmin && (
              <button
                className="underline"
                onClick={() => void deleteEntry("admin", admin)}
                disabled={busy}
              >
                Remove
              </button>
            )}
          </article>
        ))}
      </div>
      <p role="status">{message}</p>
    </section>
  );
}
