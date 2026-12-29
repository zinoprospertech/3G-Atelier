import {
  cmsPermissions,
  contentPermission,
  type CmsAdmin,
  type CmsPermission,
  type CmsRole,
  type CmsSection,
  type CmsSession,
  type SiteContent,
  type SitePageSetting,
  canonicalSitePath,
  navigationFromPageSettings,
  sitePageDefaults,
} from "../../src/cms";
import { defaultContent } from "../../src/data/default-content";

export type CmsEnv = {
  DB: D1Database;
  CMS_SESSION_SECRET?: string;
  CMS_PASSWORD_PEPPER?: string;
  CMS_DEV_EMAIL?: string;
  CMS_LOCAL_DEV?: string;
};

export type CmsActor = CmsSession;
export type AuthResult = { actor?: CmsActor; response?: Response };

const permissionIds = new Set<string>(cmsPermissions.map(({ id }) => id));
const contentSections = new Set<CmsSection>([
  "site",
  "socialLinks",
  "navigation",
  "pageSettings",
  "pages",
  "catalog",
  "gallery",
  "videos",
  "forms",
  "seo",
]);

const sessionCookieName = "atelier_cms_session";
const sessionDurationSeconds = 8 * 60 * 60;

export function jsonResponse(body: unknown, status = 200, headers?: HeadersInit) {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("content-type", "application/json; charset=utf-8");
  responseHeaders.set("cache-control", "no-store");
  return new Response(JSON.stringify(body), { status, headers: responseHeaders });
}

export function isCmsSection(value: string): value is CmsSection {
  return contentSections.has(value as CmsSection);
}

export function sectionPermission(section: CmsSection) {
  return contentPermission[section];
}

export function normalizeSiteContent(content: SiteContent, hasSavedPageSettings: boolean) {
  const showPublished = <T extends { published?: boolean }>(items: T[]) =>
    items.map((item) => ({ ...item, published: item.published !== false }));

  content.socialLinks = showPublished(content.socialLinks);
  content.pages.home.offers = showPublished(content.pages.home.offers);
  content.catalog.products = showPublished(content.catalog.products);
  content.gallery.items = showPublished(content.gallery.items);
  content.videos = showPublished(content.videos);
  if (!Array.isArray(content.pages.home.trustItems)) {
    content.pages.home.trustItems = [...defaultContent.pages.home.trustItems];
  }

  if (hasSavedPageSettings) {
    content.navigation = navigationFromPageSettings(content.pageSettings);
    return content;
  }

  const existingLinks = new Map(
    content.navigation.map((item, index) => [
      canonicalSitePath(item.path),
      { ...item, index },
    ]),
  );
  content.pageSettings = sitePageDefaults
    .map((page, index) => {
      const existing = existingLinks.get(page.path);
      return {
        ...page,
        label: existing?.label ?? page.label,
        showInNavigation: !!existing,
        order: existing?.index ?? content.navigation.length + index,
      };
    })
    .sort((left, right) => left.order - right.order)
    .map(({ path, label, published, showInNavigation }) => ({
      path,
      label,
      published,
      showInNavigation,
    }));
  return content;
}

function decodeBase64Url(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

function decodeJsonPart<T>(value: string): T | undefined {
  try {
    return JSON.parse(new TextDecoder().decode(decodeBase64Url(value))) as T;
  } catch {
    return undefined;
  }
}

function encodeBase64Url(value: ArrayBuffer | Uint8Array) {
  const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function passwordDigest(password: string, salt: Uint8Array, env: CmsEnv) {
  const secret = env.CMS_PASSWORD_PEPPER;
  if (!secret || secret.length < 32) {
    throw new Error("CMS_PASSWORD_PEPPER must be at least 32 characters.");
  }
  const key = await sessionKey(secret, ["sign"]);
  const passwordBytes = new TextEncoder().encode(password);
  const input = new Uint8Array(salt.byteLength + passwordBytes.byteLength);
  input.set(salt);
  input.set(passwordBytes, salt.byteLength);
  return crypto.subtle.sign("HMAC", key, input);
}

export async function hashCmsPassword(password: string, env: CmsEnv) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await passwordDigest(password, salt, env);
  return `hmac-sha256$${encodeBase64Url(salt)}$${encodeBase64Url(hash)}`;
}

export async function verifyCmsPassword(password: string, storedHash: string, env: CmsEnv) {
  const [algorithm, saltText, expectedText, extra] = storedHash.split("$");
  if (
    algorithm !== "hmac-sha256" ||
    !saltText ||
    !expectedText ||
    extra
  ) {
    return false;
  }

  try {
    const expected = decodeBase64Url(expectedText);
    const actual = new Uint8Array(
      await passwordDigest(password, decodeBase64Url(saltText), env),
    );
    if (expected.length !== actual.length) return false;
    let difference = 0;
    for (let index = 0; index < expected.length; index += 1) {
      difference |= expected[index] ^ actual[index];
    }
    return difference === 0;
  } catch {
    return false;
  }
}

export function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(request.url).origin;
  } catch {
    return false;
  }
}

function readSessionCookie(request: Request) {
  const prefix = `${sessionCookieName}=`;
  return request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

async function sessionKey(secret: string, usage: KeyUsage[]) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    usage,
  );
}

export async function createCmsSessionCookie(
  request: Request,
  email: string,
  env: CmsEnv,
) {
  const secret = env.CMS_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("CMS_SESSION_SECRET must be at least 32 characters.");
  const payload = encodeBase64Url(
    new TextEncoder().encode(
      JSON.stringify({ email, exp: Math.floor(Date.now() / 1000) + sessionDurationSeconds }),
    ),
  );
  const key = await sessionKey(secret, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  const secure = new URL(request.url).protocol === "https:" ? " Secure;" : "";
  return `${sessionCookieName}=${payload}.${encodeBase64Url(signature)}; Path=/api/admin; HttpOnly; SameSite=Strict;${secure} Max-Age=${sessionDurationSeconds}`;
}

export function clearCmsSessionCookie(request: Request) {
  const secure = new URL(request.url).protocol === "https:" ? " Secure;" : "";
  return `${sessionCookieName}=; Path=/api/admin; HttpOnly; SameSite=Strict;${secure} Max-Age=0`;
}

async function readCmsSession(request: Request, env: CmsEnv) {
  const token = readSessionCookie(request);
  const secret = env.CMS_SESSION_SECRET;
  if (!token || !secret || secret.length < 32) return undefined;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return undefined;
  const claims = decodeJsonPart<{ email?: string; exp?: number }>(payload);
  if (
    !claims ||
    typeof claims.email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(claims.email) ||
    typeof claims.exp !== "number" ||
    claims.exp <= Math.floor(Date.now() / 1000)
  ) {
    return undefined;
  }
  try {
    const key = await sessionKey(secret, ["verify"]);
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64Url(signature),
      new TextEncoder().encode(payload),
    );
    return valid ? claims.email.trim().toLowerCase() : undefined;
  } catch {
    return undefined;
  }
}

async function loadAdmin(email: string, env: CmsEnv) {
  const row = await env.DB.prepare(
    `SELECT admins.email, admins.role_id, admins.is_superadmin, admins.display_name,
            admins.job_title, admins.avatar_url, roles.name AS role_name
     FROM cms_admins AS admins
     JOIN cms_roles AS roles ON roles.id = admins.role_id
     WHERE admins.email = ?`,
  )
    .bind(email)
    .first<{
      email: string;
      role_id: string;
      is_superadmin: number;
      display_name: string;
      job_title: string;
      avatar_url: string;
      role_name: string;
    }>();

  if (!row) return undefined;

  let permissions: CmsPermission[];
  try {
    const role = await env.DB.prepare("SELECT permissions FROM cms_roles WHERE id = ?")
      .bind(row.role_id)
      .first<{ permissions: string }>();
    if (!role) throw new Error(`CMS role ${row.role_id} is missing`);
    const parsed = JSON.parse(role.permissions) as unknown;
    const parsedPermissions = parsePermissionList(parsed);
    if (!parsedPermissions) {
      throw new Error("Role permissions are invalid");
    }
    permissions = parsedPermissions;
  } catch (error) {
    console.error(`Invalid permissions for CMS role ${row.role_id}.`, error);
    throw new Error("CMS role permissions are invalid");
  }

  return {
    email: row.email,
    roleName: row.role_name,
    isSuperAdmin: row.is_superadmin === 1,
    permissions: row.is_superadmin === 1 ? cmsPermissions.map(({ id }) => id) : permissions,
    displayName: row.display_name,
    jobTitle: row.job_title,
    avatarUrl: row.avatar_url,
  } satisfies CmsActor;
}

export async function getCmsActor(email: string, env: CmsEnv) {
  return loadAdmin(email, env);
}

async function loadLocalDevAdmin(email: string, env: CmsEnv) {
  let actor = await loadAdmin(email, env);
  if (actor) return actor;

  const existingOwner = await env.DB.prepare(
    "SELECT COUNT(*) AS count FROM cms_admins WHERE is_superadmin = 1",
  ).first<{ count: number }>();
  if (existingOwner?.count) return undefined;

  await env.DB.prepare(
    `INSERT OR IGNORE INTO cms_admins (email, role_id, is_superadmin, password_hash)
     VALUES (?, 'superadmin', 1, NULL)`,
  )
    .bind(email)
    .run();
  actor = await loadAdmin(email, env);
  return actor;
}

export async function authenticate(request: Request, env: CmsEnv): Promise<AuthResult> {
  const isLocal = env.CMS_LOCAL_DEV === "true" && !!env.CMS_DEV_EMAIL;
  let email = isLocal
    ? env.CMS_DEV_EMAIL!.trim().toLowerCase()
    : await readCmsSession(request, env);

  if (!isLocal && (!env.CMS_SESSION_SECRET || env.CMS_SESSION_SECRET.length < 32)) {
    return { response: jsonResponse({ message: "CMS session authentication is not configured." }, 503) };
  }
  if (!email) return { response: jsonResponse({ message: "Sign in to the CMS to continue." }, 401) };
  try {
    const actor = isLocal
      ? await loadLocalDevAdmin(email, env)
      : await loadAdmin(email, env);
    if (!actor) {
      return {
        response: jsonResponse(
          { message: "This account is not an enabled CMS administrator." },
          403,
        ),
      };
    }
    return { actor };
  } catch (error) {
    console.error("Could not load CMS administrator.", error);
    return { response: jsonResponse({ message: "Could not load CMS permissions." }, 500) };
  }
}

export function hasPermission(actor: CmsActor, permission: CmsPermission) {
  return actor.isSuperAdmin || actor.permissions.includes(permission);
}

export async function requirePermission(
  request: Request,
  env: CmsEnv,
  permission: CmsPermission,
): Promise<AuthResult> {
  if (request.method !== "GET" && !isSameOrigin(request)) {
    return { response: jsonResponse({ message: "Cross-origin CMS requests are not allowed." }, 403) };
  }
  const result = await authenticate(request, env);
  if (result.response || !result.actor) return result;
  if (!hasPermission(result.actor, permission)) {
    return { response: jsonResponse({ message: "You do not have permission to do that." }, 403) };
  }
  return result;
}

export function isValidContentValue(section: CmsSection, value: unknown) {
  const serialized = JSON.stringify(value);
  if (!serialized || serialized.length > 200_000) return false;

  const matches = (template: unknown, candidate: unknown): boolean => {
    if (typeof template === "string") return typeof candidate === "string" && candidate.length <= 10_000;
    if (typeof template === "number") return typeof candidate === "number" && Number.isFinite(candidate);
    if (typeof template === "boolean") return typeof candidate === "boolean";
    if (Array.isArray(template)) {
      return (
        Array.isArray(candidate) &&
        (template.length === 0 || candidate.every((item) => matches(template[0], item)))
      );
    }
    if (template && typeof template === "object") {
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return false;
      const expectedKeys = Object.keys(template);
      const actualKeys = Object.keys(candidate);
      return (
        actualKeys.every((key) => expectedKeys.includes(key)) &&
        expectedKeys.every(
          (key) => {
            if (
              (key === "published" && !Object.hasOwn(candidate, key)) ||
              (section === "pages" && key === "trustItems" && !Object.hasOwn(candidate, key))
            ) return true;
            return Object.hasOwn(candidate, key) &&
              matches(
                (template as Record<string, unknown>)[key],
                (candidate as Record<string, unknown>)[key],
              );
          },
        )
      );
    }
    return template === candidate;
  };

  if (!matches(defaultContent[section], value)) return false;

  if (section === "navigation") {
    const navigation = value as SiteContent["navigation"];
    const paths = navigation.map((item) => item.path);
    const expectedPaths = new Set<string>(sitePageDefaults.map(({ path }) => path));
    return (
      navigation.every(
        (item) =>
          item.path.startsWith("/") &&
          item.path === item.path.trim() &&
          item.label.trim().length > 0 &&
          expectedPaths.has(canonicalSitePath(item.path)),
      ) &&
      new Set(paths).size === paths.length
    );
  }

  if (section === "pageSettings") {
    const pages = value as SitePageSetting[];
    const expectedPaths = new Set<string>(sitePageDefaults.map(({ path }) => path));
    return (
      pages.length === expectedPaths.size &&
      new Set(pages.map(({ path }) => path)).size === pages.length &&
      pages.every(
        (page) =>
          expectedPaths.has(page.path) &&
          page.label.trim().length > 0 &&
          page.label.length <= 80 &&
          typeof page.published === "boolean" &&
          typeof page.showInNavigation === "boolean" &&
          (page.published || !page.showInNavigation) &&
          (page.path !== "/" || page.published),
      )
    );
  }

  const safeImage = (source: unknown) => {
    if (typeof source !== "string") return false;
    if (source.startsWith("/images/") || source.startsWith("/api/media?key=uploads%2F")) return true;
    try {
      return new URL(source).protocol === "https:";
    } catch {
      return false;
    }
  };

  if (section === "site") {
    const site = value as SiteContent["site"];
    return safeImage(site.logo) && safeImage(site.map);
  }
  if (section === "socialLinks") {
    const links = value as SiteContent["socialLinks"];
    return links.every((link) => {
      if (
        !link ||
        typeof link !== "object" ||
        Object.keys(link).length < 3 ||
        Object.keys(link).length > 4 ||
        typeof link.id !== "string" ||
        !link.id.trim() ||
        link.id.length > 100 ||
        typeof link.label !== "string" ||
        !link.label.trim() ||
        link.label.length > 80 ||
        typeof link.url !== "string" ||
        link.url.length > 500 ||
        (link.published !== undefined && typeof link.published !== "boolean")
      ) {
        return false;
      }
      try {
        return ["https:", "mailto:", "tel:"].includes(new URL(link.url).protocol);
      } catch {
        return false;
      }
    });
  }
  if (section === "catalog") {
    const catalog = value as SiteContent["catalog"];
    return catalog.products.every((product) => safeImage(product.img));
  }
  if (section === "gallery") {
    const gallery = value as SiteContent["gallery"];
    return gallery.items.every((item) => safeImage(item.img));
  }
  if (section === "videos") {
    const videos = value as SiteContent["videos"];
    return videos.every((video) => {
      if (
        !video ||
        typeof video !== "object" ||
        Object.keys(video).length < 3 ||
        Object.keys(video).length > 4 ||
        typeof video.id !== "string" ||
        !video.id.trim() ||
        video.id.length > 100 ||
        typeof video.title !== "string" ||
        !video.title.trim() ||
        video.title.length > 120 ||
        typeof video.url !== "string" ||
        video.url.length > 500 ||
        (video.published !== undefined && typeof video.published !== "boolean")
      ) {
        return false;
      }
      try {
        const url = new URL(video.url);
        return (
          url.protocol === "https:" &&
          ["www.youtube.com", "www.youtube-nocookie.com"].includes(url.hostname) &&
          /^\/embed\/[\w-]{11}$/.test(url.pathname)
        );
      } catch {
        return false;
      }
    });
  }
  if (section === "pages") {
    const pages = value as SiteContent["pages"];
    if (!safeImage(pages.about.image)) return false;
    if (!pages.sewing.tutorialUrl.startsWith("https://www.youtube.com/embed/")) return false;
  }
  if (section === "seo") {
    const seo = value as SiteContent["seo"];
    return Object.values(seo).every((entry) => safeImage(entry.image));
  }
  return true;
}

export async function writeAudit(
  env: CmsEnv,
  actor: CmsActor,
  action: string,
  target: string,
  details = "",
) {
  await env.DB.prepare("INSERT INTO cms_audit_log (actor, action, target, details) VALUES (?, ?, ?, ?)")
    .bind(actor.email, action, target, details)
    .run();
}

export async function notifyCmsUsers(
  env: CmsEnv,
  actorEmail: string,
  recipients: string[],
  title: string,
  body: string,
  targetPath = "/cms",
) {
  const emails = [...new Set(recipients.map((email) => email.trim().toLowerCase()))]
    .filter((email) => email && email !== actorEmail.toLowerCase());
  if (!emails.length) return;
  const statements = emails.map((email) =>
    env.DB.prepare(
      `INSERT INTO cms_notifications
       (id, recipient_email, actor_email, title, body, target_path)
       SELECT ?, ?, ?, ?, ?, ?
       WHERE EXISTS (SELECT 1 FROM cms_admins WHERE email = ?)`,
    ).bind(crypto.randomUUID(), email, actorEmail, title, body, targetPath, email),
  );
  await env.DB.batch(statements);
}

export function parsePermissionList(value: unknown): CmsPermission[] | undefined {
  if (
    !Array.isArray(value) ||
    value.some((permission) => typeof permission !== "string" || !permissionIds.has(permission))
  ) {
    return undefined;
  }
  const permissions = [...new Set(value)] as CmsPermission[];
  if (
    (permissions.includes("delete_submissions") && !permissions.includes("submissions")) ||
    (permissions.includes("team_meetings") && !permissions.includes("team_workspace"))
  ) {
    return undefined;
  }
  return permissions;
}

export type { CmsAdmin, CmsRole };
