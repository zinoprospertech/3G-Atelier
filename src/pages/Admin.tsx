import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  ArrowUpRight,
  Activity,
  ClipboardList,
  ExternalLink,
  Eye,
  EyeOff,
  Images,
  Inbox,
  LayoutDashboard,
  LogOut,
  Package,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  FormsEditor,
  PageManagementEditor,
  PagesEditor,
  SeoEditor,
  SocialLinksEditor,
  VideosEditor,
} from "../components/admin/ContentSectionEditors";
import TeamWorkspace from "../components/admin/TeamWorkspace";
import ImageUploadField from "../components/admin/ImageUploadField";
import { ContentDraftsPanel, ContentReviewPanel } from "../components/admin/ContentWorkflow";
import TeamMeetings from "../components/admin/TeamMeetings";
import NotificationInbox from "../components/admin/NotificationInbox";
import RichText from "../components/RichText";
import {
  cmsPermissions,
  type CmsAdmin,
  type CmsPermission,
  type CmsRole,
  type CmsSection,
  type CmsSession,
  type FormKey,
  type SiteContent,
  type SitePageSetting,
  sitePageDefaults,
} from "../cms";
import { useContent } from "../data/content-context";
import { defaultContent } from "../data/default-content";

const RichTextEditor = lazy(() => import("../components/admin/RichTextEditor"));

type ApiError = { message?: string };
type Submission = {
  id: number;
  data: Record<string, string>;
  createdAt: string;
};
type OverviewSubmission = Submission & { type: FormKey };
type SiteAnalytics = {
  viewsLast7Days: number;
  viewsPrevious7Days: number;
  daily: Array<{ date: string; views: number }>;
  topPages: Array<{ path: string; views: number }>;
};
type DashboardOverview = {
  submissionCounts: Record<FormKey, number> | null;
  recentSubmissions: OverviewSubmission[];
  siteAnalytics: SiteAnalytics | null;
  reviewCounts: { pending: number; approved: number; rejected: number } | null;
};
type MediaItem = { key: string; url: string; size: number; uploadedAt: string };
type AdminPanel = "overview" | "content" | "contentReviews" | "submissions" | "reviews" | "admins" | "workspace" | "meetings" | "account";
type AdminActivity = { actor: string; action: string; target: string; details: string; createdAt: string };
type RoleHistoryEntry = {
  id: number;
  roleId: string;
  actor: string;
  targetAdmin: string;
  action: string;
  before: unknown;
  after: unknown;
  createdAt: string;
};
type ModeratedReview = {
  id: number;
  name: string;
  review: string;
  rating: string;
  publicConsent: boolean;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
};

const formLabels: Record<FormKey, string> = {
  orders: "Orders",
  feedback: "Feedback",
  registrations: "Registrations",
  newsletter: "Newsletter",
};

const sections: Array<{ id: CmsSection; label: string; permission: CmsPermission }> = [
  { id: "site", label: "Business details", permission: "site_info" },
  { id: "socialLinks", label: "Contact and social links", permission: "site_info" },
  { id: "pageSettings", label: "Site pages", permission: "pages_navigation" },
  { id: "pages", label: "Page content", permission: "pages_navigation" },
  { id: "catalog", label: "Products and prices", permission: "catalog" },
  { id: "gallery", label: "Gallery", permission: "gallery" },
  { id: "videos", label: "Video gallery", permission: "gallery" },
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

function cmsSection(value: string): CmsSection | undefined {
  return sections.find((section) => section.id === value)?.id;
}

function siteDetails(value: unknown): SiteContent["site"] | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const record = value as Record<string, unknown>;
  const keys: Array<keyof SiteContent["site"]> = ["name", "logo", "email", "phone", "wa", "hours", "address", "map"];
  return keys.every((key) => typeof record[key] === "string")
    ? Object.fromEntries(keys.map((key) => [key, record[key]])) as SiteContent["site"]
    : undefined;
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
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [content, setLocalContent] = useState<SiteContent>(defaultContent);
  const [siteDraft, setSiteDraft] = useState<SiteContent["site"]>(defaultContent.site);
  const [loadError, setLoadError] = useState("");
  const [activeSection, setActiveSection] = useState<CmsSection>("site");
  const [activePanel, setActivePanel] = useState<AdminPanel>("overview");
  const [draft, setDraft] = useState("");
  const [draftSection, setDraftSection] = useState<CmsSection>("site");
  const [draftRevisionId, setDraftRevisionId] = useState<string>();
  const [workflowRefreshToken, setWorkflowRefreshToken] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [showEmailPassword, setShowEmailPassword] = useState(false);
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
    setDraftSection(activeSection);
    if (activeSection === "site") setSiteDraft(content.site);
    setDraftRevisionId(undefined);
  }, [activeSection, content]);

  function updateSiteField(key: keyof SiteContent["site"], value: string) {
    const updated = { ...siteDraft, [key]: value };
    setSiteDraft(updated);
    setDraft(JSON.stringify(updated, null, 2));
    setDraftSection("site");
    setMessage("Unsaved changes — save to publish them.");
  }

  function updateSectionDraft(value: unknown) {
    setDraft(JSON.stringify(value, null, 2));
    setDraftSection(activeSection);
    setMessage("Unsaved changes — save to publish them.");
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
    if (draftSection !== activeSection) {
      setMessage("Please wait for this section to finish loading.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const value: unknown = JSON.parse(draft);
      const result = await api<{ id: string }>("/api/admin/content-workflow", {
        method: "POST",
        body: JSON.stringify({ action: "save", id: draftRevisionId, section: activeSection, value }),
      });
      setDraftRevisionId(result.id);
      setWorkflowRefreshToken((token) => token + 1);
      setMessage("Draft saved. It is not public until approved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save these changes.");
    } finally {
      setBusy(false);
    }
  }

  async function submitContentForReview() {
    if (!draftRevisionId) {
      setMessage("Save a draft before requesting review.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const result = await api<{ message: string }>("/api/admin/content-workflow", {
        method: "POST",
        body: JSON.stringify({ action: "submit", id: draftRevisionId }),
      });
      setDraftRevisionId(undefined);
      setWorkflowRefreshToken((token) => token + 1);
      setMessage(result.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not submit this draft.");
    } finally {
      setBusy(false);
    }
  }

  function resumeContentDraft(revision: { id: string; section: string; data: unknown }) {
    const section = cmsSection(revision.section);
    if (!section) return;
    setActiveSection(section);
    setDraftSection(section);
    setDraft(JSON.stringify(revision.data, null, 2));
    if (section === "site") {
      const restored = siteDetails(revision.data);
      if (restored) setSiteDraft(restored);
    }
    setDraftRevisionId(revision.id);
    setMessage("Draft loaded. Save updates before requesting review.");
  }

  async function restoreContentRevision(historyId: number) {
    const result = await api<{ id: string; section: string; data: unknown; message: string }>("/api/admin/content-workflow", {
      method: "POST",
      body: JSON.stringify({ action: "restore", historyId }),
    });
    const section = cmsSection(result.section);
    if (!section) throw new Error("The restored revision refers to an unknown section.");
    setActiveSection(section);
    setDraftSection(section);
    setDraft(JSON.stringify(result.data, null, 2));
    if (section === "site") {
      const restored = siteDetails(result.data);
      if (!restored) throw new Error("The restored business details are invalid.");
      setSiteDraft(restored);
    }
    setDraftRevisionId(result.id);
    setWorkflowRefreshToken((token) => token + 1);
    setMessage(result.message);
  }

  if (!session) {
    return (
      <main className="cms-login">
        <div className="cms-login-shell">
          <aside className="cms-login-brand">
            <span className="cms-brand-mark">3G</span>
            <p className="cms-eyebrow">3G FASHION ATELIER</p>
            <h1>Your atelier,<br />beautifully organized.</h1>
            <p>Manage the site, coordinate with your team, and keep every detail in good hands.</p>
          </aside>
          <section className="cms-login-card">
          <p className="cms-eyebrow">TEAM WORKSPACE</p>
          <h2>Welcome back</h2>
          <p>Sign in with the account details provided by your administrator.</p>
          {authRequired ? (
            <form onSubmit={(event) => void signIn(event)}>
              <label className="cms-field-label">
                Email
                <input className="cms-input" type="email" autoComplete="username" value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} required />
              </label>
              <label className="cms-field-label">
                Password
                <span className="cms-password-field">
                  <input className="cms-input" type={showLoginPassword ? "text" : "password"} autoComplete="current-password" value={loginPassword} onChange={(event) => setLoginPassword(event.target.value)} required />
                  <button type="button" className="cms-password-toggle" onClick={() => setShowLoginPassword((show) => !show)} aria-label={showLoginPassword ? "Hide password" : "Show password"} aria-pressed={showLoginPassword}>
                    {showLoginPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    <span>{showLoginPassword ? "Hide" : "Show"}</span>
                  </button>
                </span>
              </label>
              <button className="cms-primary-button" disabled={loginBusy}>{loginBusy ? "Signing in…" : "Sign in"}</button>
              {loadError && <p className="cms-error" role="alert">{loadError}</p>}
            </form>
          ) : loadError ? (
            <>
              <p className="cms-error" role="alert">{loadError}</p>
              <p>The public site remains available. Check the CMS session secret and database migrations.</p>
            </>
          ) : (
            <p>Checking CMS sign-in…</p>
          )}
          <a className="cms-text-button" href="/">Return to the public site</a>
          </section>
        </div>
      </main>
    );
  }

  const panelDetails: Record<AdminPanel, { title: string; description: string }> = {
    overview: { title: "Overview", description: "A quick look at your atelier website." },
    content: { title: "Site content", description: "Keep the public website accurate and up to date." },
    contentReviews: { title: "Content approvals", description: "Review team drafts before they appear on the public website." },
    submissions: { title: "Submissions", description: "Review customer requests and messages." },
    reviews: { title: "Customer reviews", description: "Approve the reviews that appear publicly." },
    admins: { title: "Team access", description: "Manage administrators and their permissions." },
    workspace: { title: "Team workspace", description: "Coordinate work, ownership, and decisions together." },
    meetings: { title: "Team meetings", description: "Record decisions and keep meeting actions connected to team tasks." },
    account: { title: "Account settings", description: "Keep your CMS sign-in details secure." },
  };
  const canViewSubmissions = hasPermission(session, "submissions");
  const canViewAnalytics = hasPermission(session, "site_analytics");
  const canDeleteSubmissions = hasPermission(session, "delete_submissions");
  const canModerateReviews = hasPermission(session, "review_moderation");

  return (
    <main className="cms-app">
      <div className="cms-layout">
        <aside className="cms-sidebar">
          <a className="cms-brand" href="/" aria-label="3G Atelier CMS home">
            <span className="cms-brand-mark">3G</span>
            <span><strong>3G Atelier</strong><small>CONTENT STUDIO</small></span>
          </a>
          <div className="cms-sidebar-label">WORKSPACE</div>
          <nav className="cms-nav" aria-label="CMS sections">
            <PanelButton active={activePanel === "overview"} onClick={() => setActivePanel("overview")} icon={<LayoutDashboard size={18} />}>
              Overview
            </PanelButton>
            {allowedSections.length > 0 && (
              <PanelButton active={activePanel === "content"} onClick={() => setActivePanel("content")} icon={<Package size={18} />}>
                Site content
              </PanelButton>
            )}
            {canViewSubmissions && (
              <PanelButton active={activePanel === "submissions"} onClick={() => setActivePanel("submissions")} icon={<Inbox size={18} />}>
                Submissions
              </PanelButton>
            )}
            {canModerateReviews && (
              <PanelButton active={activePanel === "reviews"} onClick={() => setActivePanel("reviews")} icon={<Activity size={18} />}>
                Reviews
              </PanelButton>
            )}
            {hasPermission(session, "content_approval") && (
              <PanelButton active={activePanel === "contentReviews"} onClick={() => setActivePanel("contentReviews")} icon={<Activity size={18} />}>
                Content approvals
              </PanelButton>
            )}
            {hasPermission(session, "admins") && (
              <PanelButton active={activePanel === "admins"} onClick={() => setActivePanel("admins")} icon={<Users size={18} />}>
                Team access
              </PanelButton>
            )}
            {hasPermission(session, "team_workspace") && (
              <PanelButton active={activePanel === "workspace"} onClick={() => setActivePanel("workspace")} icon={<ClipboardList size={18} />}>
                Team workspace
              </PanelButton>
            )}
            {hasPermission(session, "team_meetings") && (
              <PanelButton active={activePanel === "meetings"} onClick={() => setActivePanel("meetings")} icon={<ClipboardList size={18} />}>
                Team meetings
              </PanelButton>
            )}
            <PanelButton active={activePanel === "account"} onClick={() => setActivePanel("account")} icon={<Settings size={18} />}>
              My account
            </PanelButton>
          </nav>
          <div className="cms-sidebar-spacer" />
          <a className="cms-public-link" href="/" target="_blank" rel="noreferrer">
            <span>View public website</span><ExternalLink size={16} />
          </a>
          <div className="cms-user-card">
            {session.avatarUrl
              ? <img className="cms-avatar" src={session.avatarUrl} alt="" />
              : <span className="cms-avatar">{(session.displayName || session.email).slice(0, 1).toUpperCase()}</span>}
            <span className="cms-user-details">
              <strong>{session.displayName || session.email}</strong>
              <small>{session.jobTitle || (session.isSuperAdmin ? "Super admin" : "Administrator")}</small>
            </span>
            <button className="cms-icon-button" aria-label="Sign out" title="Sign out" onClick={() => void signOut()}>
              <LogOut size={17} />
            </button>
          </div>
        </aside>

        <section className="cms-workspace">
          <header className="cms-page-header">
            <div>
              <p className="cms-eyebrow">3G FASHION ATELIER / CMS</p>
              <h1>{panelDetails[activePanel].title}</h1>
              <p>{panelDetails[activePanel].description}</p>
            </div>
            <div className="cms-header-actions">
              <NotificationInbox />
              <span className="cms-online-status"><span />Website workspace</span>
            </div>
          </header>

          {activePanel === "overview" && (
            <DashboardOverview
              session={session}
              content={content}
              canViewSubmissions={canViewSubmissions}
              canViewAnalytics={canViewAnalytics}
              canModerateReviews={canModerateReviews}
              canManageCatalog={allowedSections.some(({ id }) => id === "catalog")}
              canManageGallery={allowedSections.some(({ id }) => id === "gallery")}
              onOpen={(panel, section) => {
                setActivePanel(panel);
                if (section) setActiveSection(section);
              }}
            />
          )}

          {activePanel === "content" && allowedSections.length > 0 && (
            <section className="cms-card cms-content-panel">
              <div className="cms-section-tabs" aria-label="Editable content">
                {allowedSections.map((section) => (
                  <button
                    key={section.id}
                    className={activeSection === section.id ? "cms-section-tab active" : "cms-section-tab"}
                    onClick={() => setActiveSection(section.id)}
                  >
                    {section.label}
                  </button>
                ))}
              </div>
              <div className="cms-content-heading">
                <div>
                  <h2>{sections.find(({ id }) => id === activeSection)?.label}</h2>
                  <p>
                    {activeSection === "pageSettings"
                      ? "Manage every route available on the public website, including which pages are published and shown in the menu."
                      : activeSection === "socialLinks"
                        ? "Add public social profiles and extra contact channels."
                      : activeSection === "pages"
                        ? "Edit each page with structured fields and rich-text formatting."
                        : activeSection === "videos"
                          ? "Feature public YouTube videos alongside your gallery images."
                        : activeSection === "forms"
                          ? "Update form headings, field labels, and rich-text introductions."
                          : activeSection === "seo"
                            ? "Manage titles, search descriptions, and preview images by page."
                            : activeSection === "catalog" || activeSection === "gallery"
                              ? "Create, edit, and remove items shown on your public website."
                              : "Update your atelier details and save them to the public website."}
                  </p>
                </div>
              </div>
              {activeSection === "site" ? (
                <div className="cms-form-grid">
                  {siteFields.map(({ key, label, multiline }) => (
                    key === "logo" ? (
                      <ImageUploadField
                        key={key}
                        label={label}
                        value={siteDraft.logo}
                        permission="site_info"
                        description="The logo shown in the public site header."
                        onChange={(value) => updateSiteField(key, value)}
                      />
                    ) : (
                      <label key={key} className="cms-field-label">
                        {label}
                        {multiline ? (
                          <textarea
                            className="cms-input"
                            value={siteDraft[key]}
                            onChange={(event) => updateSiteField(key, event.target.value)}
                          />
                        ) : (
                          <input
                            className="cms-input"
                            type={key === "email" ? "email" : "text"}
                            value={siteDraft[key]}
                            onChange={(event) => updateSiteField(key, event.target.value)}
                          />
                        )}
                      </label>
                    )
                  ))}
                </div>
              ) : activeSection === "socialLinks" ? (
                <SocialLinksEditor
                  links={parseDraft<SiteContent["socialLinks"]>(draft, content.socialLinks)}
                  onChange={updateSectionDraft}
                />
              ) : activeSection === "catalog" ? (
                <ProductEditor
                  catalog={parseDraft<SiteContent["catalog"]>(draft, content.catalog)}
                  onChange={updateSectionDraft}
                />
              ) : activeSection === "gallery" ? (
                <GalleryEditor
                  gallery={parseDraft<SiteContent["gallery"]>(draft, content.gallery)}
                  onChange={updateSectionDraft}
                />
              ) : activeSection === "videos" ? (
                <VideosEditor
                  videos={parseDraft<SiteContent["videos"]>(draft, content.videos)}
                  onChange={updateSectionDraft}
                />
              ) : activeSection === "pageSettings" ? (
                <PageManagementEditor
                  pages={parseDraft<SitePageSetting[]>(draft, content.pageSettings)}
                  onChange={updateSectionDraft}
                />
              ) : activeSection === "pages" ? (
                <PagesEditor
                  pages={parseDraft<SiteContent["pages"]>(draft, content.pages)}
                  onChange={updateSectionDraft}
                />
              ) : activeSection === "forms" ? (
                <FormsEditor
                  forms={parseDraft<SiteContent["forms"]>(draft, content.forms)}
                  onChange={updateSectionDraft}
                />
              ) : (
                <SeoEditor
                  seo={parseDraft<SiteContent["seo"]>(draft, content.seo)}
                  onChange={updateSectionDraft}
                />
              )}
              <div className="cms-save-row">
                <button className="cms-primary-button" onClick={() => void saveContent()} disabled={busy || draftSection !== activeSection}>
                  {busy ? "Saving…" : draftRevisionId ? "Update draft" : "Save draft"}
                </button>
                <button className="cms-secondary-button" type="button" onClick={() => void submitContentForReview()} disabled={busy || !draftRevisionId}>
                  Request review
                </button>
                <span role="status">{message}</span>
              </div>
              <ContentDraftsPanel
                section={activeSection}
                refreshToken={workflowRefreshToken}
                onResume={resumeContentDraft}
                onRestore={restoreContentRevision}
              />
              {(activeSection === "catalog" || activeSection === "gallery") && (
                <MediaManager permission={activeSection} onMessage={setMessage} />
              )}
            </section>
          )}

          {activePanel === "submissions" && canViewSubmissions && <SubmissionManager canDelete={canDeleteSubmissions} />}
          {activePanel === "reviews" && canModerateReviews && <ReviewManager />}
          {activePanel === "contentReviews" && hasPermission(session, "content_approval") && <ContentReviewPanel actorEmail={session.email} />}
          {activePanel === "admins" && hasPermission(session, "admins") && <RoleManager session={session} />}
          {activePanel === "workspace" && hasPermission(session, "team_workspace") && <TeamWorkspace session={session} />}
          {activePanel === "meetings" && hasPermission(session, "team_meetings") && <TeamMeetings session={session} />}
          {activePanel === "account" && (
            <section className="cms-account-grid">
              <AdminProfileForm
                session={session}
                onSaved={(profile) => setSession({ ...session, ...profile })}
              />
              <form className="cms-card cms-account-form" onSubmit={(event) => void changePassword(event)}>
                <div><h2>Change password</h2><p>Use at least 8 characters and keep it private.</p></div>
                <label className="cms-field-label">
                  Current password
                  <span className="cms-password-field">
                    <input className="cms-input" type={showCurrentPassword ? "text" : "password"} autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} required />
                    <button type="button" className="cms-password-toggle" onClick={() => setShowCurrentPassword((show) => !show)} aria-label={showCurrentPassword ? "Hide current password" : "Show current password"} aria-pressed={showCurrentPassword}>{showCurrentPassword ? <EyeOff size={17} /> : <Eye size={17} />}<span>{showCurrentPassword ? "Hide" : "Show"}</span></button>
                  </span>
                </label>
                <label className="cms-field-label">
                  New password (8+ characters)
                  <input className="cms-input" type={showNewPassword ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={256} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} required />
                </label>
                <div className="cms-inline-actions">
                  <button type="button" className="cms-text-button" onClick={() => setNewPassword(generateStrongPassword())}>Generate strong password</button>
                  <button type="button" className="cms-text-button" onClick={() => setShowNewPassword((show) => !show)}>{showNewPassword ? "Hide" : "Show"}</button>
                  <button type="button" className="cms-text-button" onClick={() => void copyNewPassword()} disabled={!newPassword}>Copy</button>
                </div>
                <button className="cms-primary-button" disabled={busy}>Change password</button>
                <p role="status" className="cms-status-message">{passwordMessage}</p>
              </form>
              <form className="cms-card cms-account-form" onSubmit={(event) => void changeAccountEmail(event)}>
                <div><h2>Sign-in email</h2><p>Changing this updates the login email for this admin account only.</p></div>
                <label className="cms-field-label">
                  Current password
                  <span className="cms-password-field">
                    <input className="cms-input" type={showEmailPassword ? "text" : "password"} autoComplete="current-password" value={emailPassword} onChange={(event) => setEmailPassword(event.target.value)} required />
                    <button type="button" className="cms-password-toggle" onClick={() => setShowEmailPassword((show) => !show)} aria-label={showEmailPassword ? "Hide current password" : "Show current password"} aria-pressed={showEmailPassword}>{showEmailPassword ? <EyeOff size={17} /> : <Eye size={17} />}<span>{showEmailPassword ? "Hide" : "Show"}</span></button>
                  </span>
                </label>
                <label className="cms-field-label">
                  New CMS email
                  <input className="cms-input" type="email" autoComplete="email" value={newAccountEmail} onChange={(event) => setNewAccountEmail(event.target.value)} required />
                </label>
                <button className="cms-primary-button" disabled={busy}>Update sign-in email</button>
                <p role="status" className="cms-status-message">{emailMessage}</p>
              </form>
            </section>
          )}
        </section>
      </div>
    </main>
  );
}

function PanelButton({
  active,
  icon,
  children,
  onClick,
}: {
  active: boolean;
  icon: ReactNode;
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button className={active ? "cms-nav-link active" : "cms-nav-link"} onClick={onClick} aria-current={active ? "page" : undefined}>
      {icon}<span>{children}</span>
    </button>
  );
}

function parseDraft<T>(draft: string, fallback: T): T {
  try {
    const parsed: unknown = JSON.parse(draft);
    if (Array.isArray(fallback)) return Array.isArray(parsed) ? parsed as T : fallback;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fallback;
    const record = parsed as Record<string, unknown>;
    for (const [key, expected] of Object.entries(fallback as Record<string, unknown>)) {
      if (!(key in record) || (Array.isArray(expected) && !Array.isArray(record[key]))) {
        return fallback;
      }
    }
    return record as T;
  } catch {
    return fallback;
  }
}

function formatDate(value: string) {
  const normalized = value.includes("T") ? value : `${value.replace(" ", "T")}Z`;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function DashboardOverview({
  session,
  content,
  canViewSubmissions,
  canViewAnalytics,
  canModerateReviews,
  canManageCatalog,
  canManageGallery,
  onOpen,
}: {
  session: CmsSession;
  content: SiteContent;
  canViewSubmissions: boolean;
  canViewAnalytics: boolean;
  canModerateReviews: boolean;
  canManageCatalog: boolean;
  canManageGallery: boolean;
  onOpen: (panel: AdminPanel, section?: CmsSection) => void;
}) {
  const [overview, setOverview] = useState<DashboardOverview>();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void api<DashboardOverview>("/api/admin/overview")
      .then((result) => {
        if (active) setOverview(result);
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load dashboard information.");
      });
    return () => {
      active = false;
    };
  }, []);

  const totalSubmissions = overview?.submissionCounts
    ? Object.values(overview.submissionCounts).reduce((total, count) => total + count, 0)
    : "—";
  const analytics = overview?.siteAnalytics;
  const highestDailyViews = Math.max(0, ...(analytics?.daily.map((day) => day.views) ?? []));
  const weeklyChange = analytics && analytics.viewsPrevious7Days > 0
    ? Math.round(((analytics.viewsLast7Days - analytics.viewsPrevious7Days) / analytics.viewsPrevious7Days) * 100)
    : undefined;

  return (
    <div className="cms-dashboard">
      <section className="cms-card cms-personal-dashboard">
        <div>
          <p className="cms-eyebrow">YOUR WORKSPACE</p>
          <h2>Welcome{session.displayName ? `, ${session.displayName}` : ""}</h2>
          <p>{session.roleName} · {session.email}</p>
        </div>
        <button className="cms-secondary-button" onClick={() => onOpen("account")}>View profile and security <ArrowUpRight size={15} /></button>
      </section>
      <section className="cms-stat-grid" aria-label="Website summary">
        <StatCard icon={<Package size={19} />} label="Products" value={content.catalog.products.length} caption="In your collection" />
        <StatCard icon={<Images size={19} />} label="Gallery pieces" value={content.gallery.items.length} caption="Published images" />
        <StatCard icon={<Inbox size={19} />} label="Submissions" value={canViewSubmissions ? totalSubmissions : "—"} caption={canViewSubmissions ? "Across all forms" : "No access"} />
        <StatCard icon={<LayoutDashboard size={19} />} label="Navigation links" value={content.navigation.length} caption="Public site pages" />
      </section>

      {canViewAnalytics && (
        <section className="cms-card cms-analytics-panel">
          <div className="cms-analytics-heading">
            <div>
              <p className="cms-eyebrow">PUBLIC SITE ANALYTICS</p>
              <h2>Page views</h2>
              <p>Daily totals for the last seven days. No visitor IDs are stored.</p>
            </div>
            <div className="cms-analytics-total">
              <strong>{analytics ? analytics.viewsLast7Days.toLocaleString() : "—"}</strong>
              <span>page views</span>
              <small>
                {weeklyChange === undefined
                  ? "No previous-week baseline"
                  : `${weeklyChange > 0 ? "+" : ""}${weeklyChange}% vs. previous 7 days`}
              </small>
            </div>
          </div>
          {error && <p className="cms-error" role="alert">{error}</p>}
          {!analytics ? (
            <p className="cms-empty-state">{overview ? "Analytics are not available to this account." : "Loading page-view totals…"}</p>
          ) : (
            <div className="cms-analytics-content">
              <div className="cms-views-chart" role="list" aria-label="Daily page views for the last seven days">
                {analytics.daily.map((day) => {
                  const barHeight = highestDailyViews === 0
                    ? 0
                    : Math.max(5, (day.views / highestDailyViews) * 100);
                  return (
                    <div className="cms-view-day" key={day.date} role="listitem" aria-label={`${day.date}: ${day.views} page views`}>
                      <span aria-hidden="true">{day.views.toLocaleString()}</span>
                      <div className="cms-view-bar-track" aria-hidden="true">
                        <span style={{ height: `${barHeight}%` }} />
                      </div>
                      <small aria-hidden="true">{new Date(`${day.date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" })}</small>
                    </div>
                  );
                })}
              </div>
              <div className="cms-top-pages">
                <h3>Most viewed pages</h3>
                {analytics.topPages.length ? (
                  <ol>
                    {analytics.topPages.map((pageView) => (
                      <li key={pageView.path}>
                        <span>{sitePageDefaults.find((page) => page.path === pageView.path)?.label ?? pageView.path}</span>
                        <strong>{pageView.views.toLocaleString()}</strong>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="cms-empty-state">Page totals will appear after visits are counted.</p>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {canModerateReviews && overview?.reviewCounts && (
        <section className="cms-card cms-review-metrics">
          <div>
            <p className="cms-eyebrow">MODERATION</p>
            <h2>Review validation</h2>
          </div>
          <div className="cms-review-counts">
            <span><strong>{overview.reviewCounts.pending}</strong> Pending</span>
            <span><strong>{overview.reviewCounts.approved}</strong> Published</span>
            <span><strong>{overview.reviewCounts.rejected}</strong> Rejected</span>
          </div>
          <button className="cms-text-button" onClick={() => onOpen("reviews")}>Open review queue <ArrowUpRight size={15} /></button>
        </section>
      )}

      <div className="cms-dashboard-grid">
        <section className="cms-card cms-recent-card">
          <div className="cms-card-heading">
            <div><p className="cms-eyebrow">CUSTOMER ACTIVITY</p><h2>Recent submissions</h2></div>
            {canViewSubmissions && <button className="cms-text-button" onClick={() => onOpen("submissions")}>View all <ArrowUpRight size={15} /></button>}
          </div>
          {error && <p className="cms-error" role="alert">{error}</p>}
          {!canViewSubmissions ? (
            <p className="cms-empty-state">Submission access is not included in your administrator role.</p>
          ) : overview?.recentSubmissions.length ? (
            <div className="cms-recent-list">
              {overview.recentSubmissions.map((submission) => (
                <article className="cms-recent-row" key={`${submission.type}-${submission.id}`}>
                  <span className="cms-activity-icon"><Inbox size={16} /></span>
                  <div className="cms-recent-summary">
                    <strong>{formLabels[submission.type]}</strong>
                    <span>{submission.data.name || submission.data.email || submission.data.phone || `Submission #${submission.id}`}</span>
                  </div>
                  <time>{formatDate(submission.createdAt)}</time>
                </article>
              ))}
            </div>
          ) : overview ? (
            <p className="cms-empty-state">No customer submissions yet. New orders and messages will appear here.</p>
          ) : !error ? (
            <p className="cms-empty-state">Loading recent activity…</p>
          ) : null}
        </section>

        <section className="cms-card cms-quick-actions">
          <p className="cms-eyebrow">QUICK ACTIONS</p>
          <h2>What would you like to update?</h2>
          {canManageCatalog && (
            <button className="cms-action-link" onClick={() => onOpen("content", "catalog")}>
              <span className="cms-action-icon"><Package size={18} /></span>
              <span><strong>Manage products</strong><small>Update styles, prices, and photos</small></span>
              <ArrowUpRight size={16} />
            </button>
          )}
          {canManageGallery && (
            <button className="cms-action-link" onClick={() => onOpen("content", "gallery")}>
              <span className="cms-action-icon"><Images size={18} /></span>
              <span><strong>Update the gallery</strong><small>Add or remove atelier work</small></span>
              <ArrowUpRight size={16} />
            </button>
          )}
          {canViewSubmissions && (
            <button className="cms-action-link" onClick={() => onOpen("submissions")}>
              <span className="cms-action-icon"><Inbox size={18} /></span>
              <span><strong>Review submissions</strong><small>Respond to customer requests</small></span>
              <ArrowUpRight size={16} />
            </button>
          )}
        </section>
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  caption,
}: {
  icon: ReactNode;
  label: string;
  value: string | number;
  caption: string;
}) {
  return (
    <article className="cms-card cms-stat-card">
      <div className="cms-stat-icon">{icon}</div>
      <p>{label}</p>
      <strong>{value}</strong>
      <span>{caption}</span>
    </article>
  );
}

function ProductEditor({
  catalog,
  onChange,
}: {
  catalog: SiteContent["catalog"];
  onChange: (value: SiteContent["catalog"]) => void;
}) {
  type Product = SiteContent["catalog"]["products"][number];
  const emptyProduct: Product = { id: "", name: "", desc: "", price: "", img: "", published: true };
  const [form, setForm] = useState<Product>(emptyProduct);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  function startNew() {
    setForm(emptyProduct);
    setEditingId(null);
    setFormOpen(true);
  }

  function startEdit(product: Product) {
    setForm({ ...product });
    setEditingId(product.id);
    setFormOpen(true);
  }

  function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const product = { ...form, id: editingId ?? crypto.randomUUID() };
    const products = editingId
      ? catalog.products.map((item) => item.id === editingId ? product : item)
      : [...catalog.products, product];
    onChange({ ...catalog, products });
    setFormOpen(false);
    setForm(emptyProduct);
    setEditingId(null);
  }

  function removeProduct(product: Product) {
    if (!window.confirm(`Remove "${product.name}" from the public collection?`)) return;
    onChange({ ...catalog, products: catalog.products.filter((item) => item.id !== product.id) });
  }

  function togglePublished(product: Product) {
    onChange({
      ...catalog,
      products: catalog.products.map((item) =>
        item.id === product.id ? { ...item, published: !item.published } : item,
      ),
    });
  }

  return (
    <div className="cms-collection">
      <div className="cms-collection-toolbar">
        <p>{catalog.products.length} {catalog.products.length === 1 ? "product" : "products"}</p>
        <button className="cms-primary-button" onClick={startNew}><Plus size={17} /> Add product</button>
      </div>
      {formOpen && (
        <form className="cms-editor-form" onSubmit={(event) => saveProduct(event)}>
          <div className="cms-form-title"><h3>{editingId ? "Edit product" : "New product"}</h3><button type="button" className="cms-icon-button light" aria-label="Close product form" onClick={() => setFormOpen(false)}><X size={18} /></button></div>
          <div className="cms-form-grid">
            <label className="cms-field-label">Product name<input className="cms-input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} maxLength={120} required /></label>
            <label className="cms-field-label">Price<input className="cms-input" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} maxLength={80} placeholder="e.g. ₦45,000" required /></label>
            <ImageUploadField
              label="Product image"
              value={form.img}
              permission="catalog"
              wide
              description="The product photo shown on the Home and Gallery pages."
              onChange={(img) => setForm({ ...form, img })}
            />
            <label className="cms-checkbox-label cms-field-wide"><input type="checkbox" checked={form.published} onChange={(event) => setForm({ ...form, published: event.target.checked })} />Publish on the website</label>
            <div className="cms-field-label cms-field-wide cms-rich-field">
              <span>Description</span>
              <Suspense fallback={<div className="cms-rich-text-editor">Loading rich-text editor…</div>}>
                <RichTextEditor key={editingId ?? "new-product"} value={form.desc} onChange={(desc) => setForm({ ...form, desc })} label="Product description" />
              </Suspense>
            </div>
          </div>
          <div className="cms-inline-actions"><button className="cms-primary-button">{editingId ? "Save product" : "Add product"}</button><button type="button" className="cms-text-button" onClick={() => setFormOpen(false)}>Cancel</button></div>
        </form>
      )}
      {catalog.products.length ? (
        <div className="cms-item-grid">
          {catalog.products.map((product) => (
            <article className="cms-item-card" key={product.id}>
              <img src={product.img} alt="" />
              <div className="cms-item-details">
                <div className="cms-item-title"><h3>{product.name}</h3><strong>{product.price}</strong></div>
                <span className={product.published ? "cms-status-pill published" : "cms-status-pill draft"}>{product.published ? "Published" : "Draft"}</span>
                <RichText value={product.desc} className="cms-item-rich-description" />
                <div className="cms-item-actions"><button className="cms-text-button" onClick={() => togglePublished(product)}>{product.published ? "Unpublish" : "Publish"}</button><button className="cms-text-button" onClick={() => startEdit(product)}><Pencil size={15} /> Edit</button><button className="cms-text-button danger" onClick={() => removeProduct(product)}><Trash2 size={15} /> Remove</button></div>
              </div>
            </article>
          ))}
        </div>
      ) : !formOpen && <p className="cms-empty-state">No products yet. Add the first item to your public collection.</p>}
    </div>
  );
}

function GalleryEditor({
  gallery,
  onChange,
}: {
  gallery: SiteContent["gallery"];
  onChange: (value: SiteContent["gallery"]) => void;
}) {
  type GalleryItem = SiteContent["gallery"]["items"][number];
  const emptyItem: GalleryItem = { id: "", img: "", caption: "", published: true };
  const [form, setForm] = useState<GalleryItem>(emptyItem);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);

  function startNew() {
    setForm(emptyItem);
    setEditingId(null);
    setFormOpen(true);
  }

  function startEdit(item: GalleryItem) {
    setForm({ ...item });
    setEditingId(item.id);
    setFormOpen(true);
  }

  function saveItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const item = { ...form, id: editingId ?? crypto.randomUUID() };
    const items = editingId
      ? gallery.items.map((entry) => entry.id === editingId ? item : entry)
      : [...gallery.items, item];
    onChange({ ...gallery, items });
    setFormOpen(false);
    setForm(emptyItem);
    setEditingId(null);
  }

  function removeItem(item: GalleryItem) {
    if (!window.confirm("Remove this image from the public gallery?")) return;
    onChange({ ...gallery, items: gallery.items.filter((entry) => entry.id !== item.id) });
  }

  function togglePublished(item: GalleryItem) {
    onChange({
      ...gallery,
      items: gallery.items.map((entry) =>
        entry.id === item.id ? { ...entry, published: !entry.published } : entry,
      ),
    });
  }

  return (
    <div className="cms-collection">
      <div className="cms-collection-toolbar">
        <p>{gallery.items.length} {gallery.items.length === 1 ? "gallery image" : "gallery images"}</p>
        <button className="cms-primary-button" onClick={startNew}><Plus size={17} /> Add image</button>
      </div>
      {formOpen && (
        <form className="cms-editor-form" onSubmit={(event) => saveItem(event)}>
          <div className="cms-form-title"><h3>{editingId ? "Edit gallery image" : "New gallery image"}</h3><button type="button" className="cms-icon-button light" aria-label="Close gallery form" onClick={() => setFormOpen(false)}><X size={18} /></button></div>
          <div className="cms-form-grid">
            <ImageUploadField
              label="Gallery image"
              value={form.img}
              permission="gallery"
              wide
              description="The photo shown in the public gallery."
              onChange={(img) => setForm({ ...form, img })}
            />
            <label className="cms-field-label cms-field-wide">Caption<input className="cms-input" value={form.caption} onChange={(event) => setForm({ ...form, caption: event.target.value })} maxLength={200} required /></label>
            <label className="cms-checkbox-label cms-field-wide"><input type="checkbox" checked={form.published} onChange={(event) => setForm({ ...form, published: event.target.checked })} />Publish on the website</label>
          </div>
          <div className="cms-inline-actions"><button className="cms-primary-button">{editingId ? "Save image" : "Add image"}</button><button type="button" className="cms-text-button" onClick={() => setFormOpen(false)}>Cancel</button></div>
        </form>
      )}
      {gallery.items.length ? (
        <div className="cms-gallery-grid">
          {gallery.items.map((item) => (
            <article className="cms-gallery-card" key={item.id}>
              <img src={item.img} alt={item.caption} />
              <div><p>{item.caption}</p><span className={item.published ? "cms-status-pill published" : "cms-status-pill draft"}>{item.published ? "Published" : "Draft"}</span><button className="cms-text-button" onClick={() => togglePublished(item)}>{item.published ? "Unpublish" : "Publish"}</button><button className="cms-text-button" onClick={() => startEdit(item)}><Pencil size={15} /> Edit</button><button className="cms-text-button danger" onClick={() => removeItem(item)}><Trash2 size={15} /> Remove</button></div>
            </article>
          ))}
        </div>
      ) : !formOpen && <p className="cms-empty-state">Your gallery is empty. Add an image to showcase your work.</p>}
    </div>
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
      onMessage(`Uploaded ${result.url}. Copy this URL into the image field above.`);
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
    <section className="cms-media-manager">
      <h3>Image library</h3>
      <p>JPEG, PNG, or WebP; maximum 1 MB. Images are stored in D1 on the free plan.</p>
      <label className="cms-secondary-button">
        {busy ? "Uploading…" : "Upload image"}
        <input
          aria-label="Upload an image"
          className="sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => void upload(event)}
          disabled={busy}
        />
      </label>
      {media.length > 0 && (
        <ul className="cms-media-list">
          {media.map((item) => (
            <li key={item.key} className="cms-media-item">
              <img src={item.url} alt="" />
              <code>{item.url}</code>
              <button
                className="cms-text-button"
                onClick={() => void copyUrl(item.url)}
              >
                Copy URL for image field
              </button>
              <button
                className="cms-text-button danger"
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

function SubmissionManager({ canDelete }: { canDelete: boolean }) {
  const [type, setType] = useState<FormKey>("orders");
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [search, setSearch] = useState("");

  const fetchPage = useCallback(async (pageOffset: number) => {
    return api<{ submissions: Submission[] }>(
      `/api/admin/submissions?type=${type}&limit=51&offset=${pageOffset}`,
    );
  }, [type]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setSubmissions([]);
    setOffset(0);
    setHasMore(false);
    setMessage("");
    void fetchPage(0)
      .then((result) => {
        if (!active) return;
        setSubmissions(result.submissions.slice(0, 50));
        setOffset(Math.min(result.submissions.length, 50));
        setHasMore(result.submissions.length > 50);
      })
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load submissions.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchPage]);

  async function loadMore() {
    setLoading(true);
    setMessage("");
    try {
      const result = await fetchPage(offset);
      const page = result.submissions.slice(0, 50);
      setSubmissions((current) => [...current, ...page]);
      setOffset((current) => current + page.length);
      setHasMore(result.submissions.length > 50);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not load more submissions.");
    } finally {
      setLoading(false);
    }
  }

  async function removeSubmission(id: number) {
    if (!window.confirm("Delete this submission permanently?")) return;
    setBusy(true);
    setMessage("");
    try {
      await api(`/api/admin/submissions?type=${type}&id=${id}`, { method: "DELETE" });
      setSubmissions((current) => current.filter((submission) => submission.id !== id));
      setMessage("Submission deleted.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not delete this submission.");
    } finally {
      setBusy(false);
    }
  }

  const filteredSubmissions = submissions.filter((submission) =>
    JSON.stringify(submission.data).toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <section className="cms-card cms-submissions-panel">
      <div className="cms-card-heading">
        <div><p className="cms-eyebrow">CUSTOMER MESSAGES</p><h2>Form submissions</h2></div>
        <span className="cms-result-count">{submissions.length}{hasMore ? "+" : ""} loaded</span>
      </div>
      <div className="cms-submission-toolbar">
        <label className="cms-field-label">
          Form type
          <select className="cms-input" value={type} onChange={(event) => setType(event.target.value as FormKey)} disabled={loading || busy}>
            {Object.entries(formLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="cms-search-field">
          <Search size={17} />
          <input aria-label="Search submissions" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email, message…" />
        </label>
      </div>
      <p role="status" className={message ? "cms-status-message" : "sr-only"}>{message}</p>
      {loading && !submissions.length ? (
        <p className="cms-empty-state">Loading submissions…</p>
      ) : filteredSubmissions.length ? (
        <div className="cms-submission-list">
          {filteredSubmissions.map((submission) => (
            <article key={submission.id} className="cms-submission-card">
              <div className="cms-submission-heading">
                <div>
                  <span className="cms-submission-type">{formLabels[type]}</span>
                  <time>{formatDate(submission.createdAt)}</time>
                </div>
                {canDelete && (
                  <button className="cms-text-button danger" onClick={() => void removeSubmission(submission.id)} disabled={busy || loading}>
                    <Trash2 size={15} /> Delete
                  </button>
                )}
              </div>
              <dl className="cms-submission-data">
                {Object.entries(submission.data).map(([key, value]) => (
                  <div key={key}>
                    <dt>{key}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      ) : (
        <p className="cms-empty-state">{search ? "No submissions match your search." : "No submissions found for this form."}</p>
      )}
      {hasMore && (
        <div className="cms-load-more">
          <button className="cms-secondary-button" onClick={() => void loadMore()} disabled={loading}>
            {loading ? "Loading…" : "Load more submissions"}
          </button>
        </div>
      )}
    </section>
  );
}

function ReviewManager() {
  const [status, setStatus] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [reviews, setReviews] = useState<ModeratedReview[]>([]);
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState<number>();
  const [loading, setLoading] = useState(true);

  const loadReviews = useCallback(async () => {
    const result = await api<{ reviews: ModeratedReview[] }>(
      `/api/admin/reviews?status=${status}&limit=100`,
    );
    setReviews(result.reviews);
  }, [status]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setMessage("");
    void loadReviews()
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load reviews.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadReviews]);

  async function updateReview(review: ModeratedReview, nextStatus: ModeratedReview["status"]) {
    setBusyId(review.id);
    setMessage("");
    try {
      await api("/api/admin/reviews", {
        method: "PUT",
        body: JSON.stringify({ id: review.id, status: nextStatus }),
      });
      await loadReviews();
      setMessage("Review status updated.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update this review.");
    } finally {
      setBusyId(undefined);
    }
  }

  return (
    <section className="cms-card cms-submissions-panel">
      <div className="cms-card-heading">
        <div>
          <p className="cms-eyebrow">PUBLIC FEEDBACK</p>
          <h2>Review moderation</h2>
          <p>Only reviews with explicit permission are eligible to appear on the public site.</p>
        </div>
        <span className="cms-result-count">{reviews.length} reviews</span>
      </div>
      <label className="cms-field-label">
        Review status
        <select className="cms-input" value={status} onChange={(event) => setStatus(event.target.value as typeof status)} disabled={loading || !!busyId}>
          <option value="pending">Pending</option>
          <option value="approved">Published</option>
          <option value="rejected">Rejected</option>
          <option value="all">All reviews</option>
        </select>
      </label>
      <p role="status" className={message ? "cms-status-message" : "sr-only"}>{message}</p>
      {loading ? (
        <p className="cms-empty-state">Loading reviews…</p>
      ) : reviews.length ? (
        <div className="cms-submission-list">
          {reviews.map((review) => (
            <article key={review.id} className="cms-submission-card">
              <div className="cms-submission-heading">
                <div>
                  <span className="cms-submission-type">{review.status}</span>
                  <time>{formatDate(review.createdAt)}</time>
                </div>
                <span aria-label={`${review.rating} out of 5 stars`}>{review.rating} / 5 stars</span>
              </div>
              <p><strong>{review.name}</strong></p>
              <p className="whitespace-pre-wrap">{review.review}</p>
              {!review.publicConsent && (
                <p className="cms-status-message">Private feedback: the customer did not grant permission to publish this review.</p>
              )}
              <div className="cms-inline-actions">
                {review.status === "pending" && review.publicConsent && (
                  <button className="cms-primary-button" onClick={() => void updateReview(review, "approved")} disabled={busyId === review.id}>
                    {busyId === review.id ? "Saving…" : "Approve and publish"}
                  </button>
                )}
                {review.status === "approved" && (
                  <button className="cms-secondary-button" onClick={() => void updateReview(review, "pending")} disabled={busyId === review.id}>
                    Unpublish
                  </button>
                )}
                {review.status !== "rejected" && (
                  <button className="cms-text-button danger" onClick={() => void updateReview(review, "rejected")} disabled={busyId === review.id}>
                    Reject
                  </button>
                )}
                {review.status === "rejected" && (
                  <button className="cms-secondary-button" onClick={() => void updateReview(review, "pending")} disabled={busyId === review.id}>
                    Return to pending
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="cms-empty-state">No reviews found for this status.</p>
      )}
    </section>
  );
}

type AdminProfile = {
  displayName: string;
  jobTitle: string;
  bio: string;
  avatarUrl: string;
};

function AdminProfileForm({
  session,
  onSaved,
}: {
  session: CmsSession;
  onSaved: (profile: Pick<CmsSession, "displayName" | "jobTitle" | "avatarUrl">) => void;
}) {
  const [profile, setProfile] = useState<AdminProfile>({
    displayName: session.displayName ?? "",
    jobTitle: session.jobTitle ?? "",
    bio: "",
    avatarUrl: session.avatarUrl ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Loading your profile…");

  useEffect(() => {
    let active = true;
    void api<{ profile: AdminProfile }>("/api/admin/profile")
      .then(({ profile: saved }) => {
        if (!active) return;
        setProfile(saved);
        setMessage("");
      })
      .catch((error: unknown) => {
        if (active) setMessage(error instanceof Error ? error.message : "Could not load your profile.");
      });
    return () => {
      active = false;
    };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = await api<{ profile: AdminProfile }>("/api/admin/profile", {
        method: "PUT",
        body: JSON.stringify(profile),
      });
      setProfile(result.profile);
      onSaved({
        displayName: result.profile.displayName,
        jobTitle: result.profile.jobTitle,
        avatarUrl: result.profile.avatarUrl,
      });
      setMessage("Profile saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="cms-card cms-account-form" onSubmit={(event) => void save(event)}>
      <div><h2>Your team profile</h2><p>Help teammates identify you and understand your responsibilities.</p></div>
      <label className="cms-field-label">
        Display name
        <input className="cms-input" value={profile.displayName} onChange={(event) => setProfile({ ...profile, displayName: event.target.value })} maxLength={80} />
      </label>
      <label className="cms-field-label">
        Job title or team
        <input className="cms-input" value={profile.jobTitle} onChange={(event) => setProfile({ ...profile, jobTitle: event.target.value })} maxLength={80} />
      </label>
      <label className="cms-field-label">
        Short bio
        <textarea className="cms-input" value={profile.bio} onChange={(event) => setProfile({ ...profile, bio: event.target.value })} maxLength={500} rows={3} />
      </label>
      <label className="cms-field-label">
        Profile image URL
        <input className="cms-input" value={profile.avatarUrl} onChange={(event) => setProfile({ ...profile, avatarUrl: event.target.value })} maxLength={2000} placeholder="https://… or /images/…" />
      </label>
      <button className="cms-primary-button" disabled={busy}>{busy ? "Saving…" : "Save profile"}</button>
      <p role="status" className="cms-status-message">{message}</p>
    </form>
  );
}

function RoleManager({ session }: { session: CmsSession }) {
  const [roles, setRoles] = useState<CmsRole[]>([]);
  const [admins, setAdmins] = useState<CmsAdmin[]>([]);
  const [roleHistory, setRoleHistory] = useState<RoleHistoryEntry[]>([]);
  const [adminRoleDrafts, setAdminRoleDrafts] = useState<Record<string, string>>({});
  const [activity, setActivity] = useState<AdminActivity[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [roleName, setRoleName] = useState("");
  const [roleDescription, setRoleDescription] = useState("");
  const [roleColor, setRoleColor] = useState("plum");
  const [rolePermissions, setRolePermissions] = useState<CmsPermission[]>([]);
  const [editingRoleId, setEditingRoleId] = useState<string>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  function canManageRole(role: CmsRole) {
    return session.isSuperAdmin || role.permissions.every((permission) => session.permissions.includes(permission));
  }

  const loadRoles = useCallback(async () => {
    const result = await api<{ roles: CmsRole[]; admins: CmsAdmin[]; history: RoleHistoryEntry[] }>("/api/admin/roles");
    setRoles(result.roles);
    setAdmins(result.admins);
    setRoleHistory(result.history);
    setAdminRoleDrafts(Object.fromEntries(result.admins.map((admin) => [admin.email, admin.roleId])));
    const assignable = result.roles.filter(
      (role) => role.id !== "superadmin" && canManageRole(role),
    );
    setSelectedRoleId((current) =>
      assignable.some((role) => role.id === current)
        ? current
        : assignable[0]?.id ?? "",
    );
  }, [session]);

  const loadActivity = useCallback(async () => {
    const result = await api<{ activity: AdminActivity[] }>("/api/admin/audit");
    setActivity(result.activity);
  }, []);

  useEffect(() => {
    void loadRoles().catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : "Could not load roles.");
    });
    void loadActivity().catch((error: unknown) => {
      setMessage(error instanceof Error ? error.message : "Could not load recent activity.");
    });
  }, [loadActivity, loadRoles]);

  function togglePermission(permission: CmsPermission) {
    setRolePermissions((current) => {
      if (permission === "delete_submissions" && !current.includes("submissions")) return current;
      if (permission === "team_meetings" && !current.includes("team_workspace")) return current;
      if (permission === "submissions" && current.includes(permission)) {
        return current.filter((item) => item !== permission && item !== "delete_submissions");
      }
      if (permission === "team_workspace" && current.includes(permission)) {
        return current.filter((item) => item !== permission && item !== "team_meetings");
      }
      return current.includes(permission)
        ? current.filter((item) => item !== permission)
        : [...current, permission];
    });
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
          description: roleDescription,
          color: roleColor,
          permissions: rolePermissions,
        }),
      });
      setRoleName("");
      setRoleDescription("");
      setRoleColor("plum");
      setRolePermissions([]);
      setEditingRoleId(undefined);
      await loadRoles();
      await loadActivity();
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
      setAdminPassword("");
      await loadRoles();
      await loadActivity();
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
      await loadActivity();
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
    setRoleDescription(role.description);
    setRoleColor(role.color);
    setRolePermissions(role.permissions);
  }

  function duplicateRole(role: CmsRole) {
    setEditingRoleId(undefined);
    setRoleName(`${role.name} copy`.slice(0, 60));
    setRoleDescription(role.description);
    setRoleColor(role.color);
    setRolePermissions([...role.permissions]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveAdminRole(admin: CmsAdmin) {
    const roleId = adminRoleDrafts[admin.email] ?? admin.roleId;
    setBusy(true);
    setMessage("");
    try {
      await api("/api/admin/roles", {
        method: "PUT",
        body: JSON.stringify({ kind: "admin-role", email: admin.email, roleId }),
      });
      await loadRoles();
      await loadActivity();
      setMessage("Administrator role updated.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not update this administrator's role.");
    } finally {
      setBusy(false);
    }
  }

  const assignableRoles = roles.filter((role) => role.id !== "superadmin" && canManageRole(role));
  const originalRole = roles.find((role) => role.id === editingRoleId);
  const addedCapabilities = originalRole
    ? rolePermissions.filter((permission) => !originalRole.permissions.includes(permission))
    : rolePermissions;
  const removedCapabilities = originalRole
    ? originalRole.permissions.filter((permission) => !rolePermissions.includes(permission))
    : [];
  const capabilityGroups = [...new Set(cmsPermissions.map(({ group }) => group))];

  return (
    <section className="space-y-6">
      <h2>Admins and delegated roles</h2>
      <p>
        Build role profiles, assign capabilities, and coordinate access. Changes apply immediately;
        system administrators retain their protected full-access capabilities.
      </p>
      <form className="space-y-3 border p-4" onSubmit={(event) => void saveRole(event)}>
        <h3>{editingRoleId === "superadmin" ? "Edit system role profile" : editingRoleId ? "Edit role profile" : "Create role profile"}</h3>
        {editingRoleId && (admins.filter((admin) => admin.roleId === editingRoleId).length > 0) && (
          <p>Changes apply immediately to {admins.filter((admin) => admin.roleId === editingRoleId).length} assigned administrator(s).</p>
        )}
        <label className="block max-w-md">
          Role name
          <input
            className="field"
            value={roleName}
            onChange={(event) => setRoleName(event.target.value)}
            disabled={editingRoleId === "superadmin"}
            maxLength={60}
            required
          />
        </label>
        <label className="block max-w-2xl">
          Role purpose and profile
          <textarea
            className="field"
            value={roleDescription}
            onChange={(event) => setRoleDescription(event.target.value)}
            maxLength={280}
            rows={2}
            placeholder="Describe this team's responsibilities."
          />
        </label>
        <label className="block max-w-md">
          Role color
          <select className="field" value={roleColor} onChange={(event) => setRoleColor(event.target.value)}>
            {["plum", "terracotta", "sage", "sand", "slate", "blue"].map((color) => (
              <option key={color} value={color}>{color[0].toUpperCase() + color.slice(1)}</option>
            ))}
          </select>
        </label>
        <fieldset className="cms-capability-groups">
          <legend>Capabilities ({rolePermissions.length} selected)</legend>
          {capabilityGroups.map((group) => (
            <section className="cms-capability-group" key={group}>
              <h4>{group}</h4>
              <div className="grid gap-2 sm:grid-cols-2">
                {cmsPermissions.filter((permission) => permission.group === group).map(({ id, label, description }) => {
                  const allowed = (session.isSuperAdmin || session.permissions.includes(id)) &&
                    editingRoleId !== "superadmin";
                  const dependencyMissing =
                    (id === "delete_submissions" && !rolePermissions.includes("submissions")) ||
                    (id === "team_meetings" && !rolePermissions.includes("team_workspace"));
                  return (
                    <label key={id} className={`cms-capability-option${allowed && !dependencyMissing ? "" : " disabled"}`}>
                      <input
                        type="checkbox"
                        checked={rolePermissions.includes(id)}
                        disabled={!allowed || dependencyMissing}
                        onChange={() => togglePermission(id)}
                      />
                      <span><strong>{label}</strong><small>{description}</small></span>
                    </label>
                  );
                })}
              </div>
            </section>
          ))}
        </fieldset>
        <section className="cms-role-preview" aria-live="polite">
          <h4>Access preview</h4>
          {rolePermissions.length ? (
            <ul>{rolePermissions.map((permission) => (
              <li key={permission}>{cmsPermissions.find((item) => item.id === permission)?.label ?? permission}</li>
            ))}</ul>
          ) : <p>This role will have no CMS capabilities.</p>}
          {(addedCapabilities.length > 0 || removedCapabilities.length > 0) && (
            <p className="cms-role-diff">
              {addedCapabilities.length > 0 && <>Granting: {addedCapabilities.map((cap) => cmsPermissions.find((item) => item.id === cap)?.label ?? cap).join(", ")}. </>}
              {removedCapabilities.length > 0 && <>Removing: {removedCapabilities.map((cap) => cmsPermissions.find((item) => item.id === cap)?.label ?? cap).join(", ")}.</>}
            </p>
          )}
        </section>
        <div className="flex flex-wrap gap-3">
          <button className="btn" disabled={busy}>{editingRoleId ? "Save role" : "Create role"}</button>
          {editingRoleId && (
            <button
              type="button"
              className="underline"
              onClick={() => {
                setEditingRoleId(undefined);
                setRoleName("");
                setRoleDescription("");
                setRoleColor("plum");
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
          <article key={role.id} className={`cms-role-card cms-role-accent-${role.color}`}>
            <div>
              <div className="cms-role-card-title">
                <span className={`cms-role-color-dot cms-role-color-${role.color}`} />
                <strong>{role.name}</strong>
                {role.id === "superadmin" && <span className="cms-status-pill published">Protected system role</span>}
              </div>
              <p className="cms-role-description">{role.description || "Add a short purpose statement for this role."}</p>
              <p>{admins.filter((admin) => admin.roleId === role.id).length} assigned administrator(s)</p>
              <div className="cms-capability-list">
                {role.permissions.map((permission) => (
                  <span key={permission}>
                    {cmsPermissions.find((entry) => entry.id === permission)?.label ?? permission}
                  </span>
                ))}
                {!role.permissions.length && <span>No capabilities assigned</span>}
              </div>
            </div>
            <div className="cms-role-actions">
                <button type="button" className="cms-text-button" onClick={() => editRole(role)} disabled={!canManageRole(role)}>
                  {role.id === "superadmin" ? "Edit profile" : "Edit role"}
                </button>
                {role.id !== "superadmin" && (
                  <button type="button" className="cms-text-button" onClick={() => duplicateRole(role)} disabled={!canManageRole(role)}>
                    Duplicate
                  </button>
                )}
                {role.id !== "superadmin" && (
                <button
                  type="button"
                  className="underline"
                  onClick={() => void deleteEntry("role", role)}
                  disabled={busy || !canManageRole(role) || admins.some((admin) => admin.roleId === role.id)}
                >
                  Delete
                </button>
                )}
            </div>
          </article>
        ))}
      </div>

      <section className="cms-role-history">
        <div className="cms-card-heading"><div><h3>Role and access history</h3><p>Recorded before-and-after snapshots for role and account access changes.</p></div><Activity size={18} /></div>
        {roleHistory.length ? (
          <ol>
            {roleHistory.slice(0, 20).map((entry) => (
              <li key={entry.id}>
                <div><strong>{entry.action.replace(/[._]/g, " ")}</strong><span>{entry.targetAdmin || entry.roleId}</span><small>{formatDate(entry.createdAt)} · by {entry.actor}</small></div>
                <details>
                  <summary>View change</summary>
                  <pre>{JSON.stringify({ before: entry.before, after: entry.after }, null, 2)}</pre>
                </details>
              </li>
            ))}
          </ol>
        ) : <p className="cms-empty-state">No role changes recorded yet.</p>}
      </section>

      <form className="space-y-3 border p-4" onSubmit={(event) => void assignAdmin(event)}>
        <h3>Add or reset a team member</h3>
        <p>Creates login access for the selected role. Resetting an existing account changes its password and role.</p>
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
          Temporary password (8+ characters)
          <input
            className="field"
            type={showAdminPassword ? "text" : "password"}
            autoComplete="new-password"
            minLength={8}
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
          <article key={admin.email} className="cms-team-admin-card">
            <div className="cms-team-admin-profile">
              {admin.avatarUrl
                ? <img className="cms-avatar" src={admin.avatarUrl} alt="" />
                : <span className="cms-avatar">{(admin.displayName || admin.email).slice(0, 1).toUpperCase()}</span>}
              <div>
                <strong>{admin.displayName || admin.email}</strong>
                {admin.displayName && <small className="block">{admin.email}</small>}
                {admin.jobTitle && <small className="block">{admin.jobTitle}</small>}
                <p>{admin.isSuperAdmin ? "Super admin" : admin.roleName}</p>
                {admin.bio && <p className="cms-role-description">{admin.bio}</p>}
              </div>
            </div>
            {!admin.isSuperAdmin && (
              <div className="flex flex-wrap items-center gap-3">
                {(() => {
                  const currentRole = roles.find((role) => role.id === admin.roleId);
                  const canManageAdmin = admin.email !== session.email && !!currentRole && canManageRole(currentRole);
                  return canManageAdmin ? (
                    <>
                      <label className="cms-field-label">
                        Role
                        <select
                          className="cms-input"
                          aria-label={`Role for ${admin.email}`}
                          value={adminRoleDrafts[admin.email] ?? admin.roleId}
                          onChange={(event) => setAdminRoleDrafts((current) => ({ ...current, [admin.email]: event.target.value }))}
                          disabled={busy}
                        >
                          {assignableRoles.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
                        </select>
                      </label>
                      <button
                        className="underline"
                        onClick={() => void saveAdminRole(admin)}
                        disabled={busy || (adminRoleDrafts[admin.email] ?? admin.roleId) === admin.roleId}
                      >
                        Save role
                      </button>
                      <button
                        className="underline"
                        onClick={() => void deleteEntry("admin", admin)}
                        disabled={busy}
                      >
                        Remove
                      </button>
                    </>
                  ) : null;
                })()}
              </div>
            )}
          </article>
        ))}
      </div>
      <div className="space-y-2">
        <div className="cms-card-heading">
          <div><h3>Recent activity</h3><p>Role, account, content, and moderation changes.</p></div>
          <Activity size={18} />
        </div>
        {activity.length ? (
          <ul className="cms-activity-list">
            {activity.map((entry, index) => (
              <li key={`${entry.createdAt}-${entry.action}-${index}`}>
                <time>{formatDate(entry.createdAt)}</time>
                <strong>{entry.action.replace(/[._]/g, " ")}</strong>
                <span>{entry.target}</span>
                {entry.details && <small>{entry.details}</small>}
                <small>by {entry.actor}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p className="cms-empty-state">No administrative activity recorded yet.</p>
        )}
      </div>
      <p role="status">{message}</p>
    </section>
  );
}
