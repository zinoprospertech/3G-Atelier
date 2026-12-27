import {
  jsonResponse,
  requirePermission,
  writeAudit,
  type CmsEnv,
} from "../../lib/cms";
import type { CmsPermission } from "../../../src/cms";

const uploadPermissions = new Set<CmsPermission>([
  "gallery",
  "catalog",
  "site_info",
  "pages_navigation",
  "seo",
]);
const maxFileSize = 1024 * 1024;
const extensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function mediaUrl(key: string) {
  return `/api/media?key=${encodeURIComponent(key)}`;
}

function isMediaKey(key: string | null): key is string {
  return !!key && /^uploads\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(key);
}

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const permission = new URL(request.url).searchParams.get("permission");
  if (permission !== "gallery" && permission !== "catalog") {
    return jsonResponse({ message: "Choose gallery or catalog media." }, 400);
  }
  const result = await requirePermission(request, env, permission);
  if (result.response || !result.actor) return result.response!;
  try {
    const objects = await env.DB.prepare(
      `SELECT key, length(data) AS size, created_at AS uploaded_at
       FROM cms_media ORDER BY created_at DESC LIMIT 100`,
    ).all<{ key: string; size: number; uploaded_at: string }>();
    return jsonResponse({
      media: objects.results.map((object) => ({
        key: object.key,
        url: mediaUrl(object.key),
        size: object.size,
        uploadedAt: object.uploaded_at,
      })),
    });
  } catch (error) {
    console.error("Could not list CMS media.", error);
    return jsonResponse({ message: "Could not load uploaded media." }, 500);
  }
};

export const onRequestPost: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const permission = new URL(request.url).searchParams.get("permission");
  if (!permission || !uploadPermissions.has(permission as CmsPermission)) {
    return jsonResponse({ message: "Choose an authorized image destination." }, 400);
  }
  const result = await requirePermission(request, env, permission as CmsPermission);
  if (result.response || !result.actor) return result.response!;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonResponse({ message: "Upload a supported image file." }, 400);
  }
  const file = form.get("file");
  if (!(file instanceof File)) return jsonResponse({ message: "Choose an image file." }, 400);
  const extension = extensions[file.type];
  if (!extension) {
    return jsonResponse({ message: "Only JPEG, PNG, and WebP images are supported." }, 415);
  }
  if (file.size < 1 || file.size > maxFileSize) {
    return jsonResponse({ message: "Images must be between 1 byte and 1 MB." }, 413);
  }

  const key = `uploads/${crypto.randomUUID()}.${extension}`;
  try {
    await env.DB.prepare(
      "INSERT INTO cms_media (key, content_type, data, uploaded_by) VALUES (?, ?, ?, ?)",
    )
      .bind(key, file.type, await file.arrayBuffer(), result.actor.email)
      .run();
    await writeAudit(env, result.actor, "media.upload", key);
    return jsonResponse({ key, url: mediaUrl(key) }, 201);
  } catch (error) {
    console.error(`Could not store CMS media ${key}.`, error);
    return jsonResponse({ message: "Could not upload this image." }, 500);
  }
};

export const onRequestDelete: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const url = new URL(request.url);
  const permission = url.searchParams.get("permission");
  const key = url.searchParams.get("key");
  if ((permission !== "gallery" && permission !== "catalog") || !isMediaKey(key)) {
    return jsonResponse({ message: "Choose a valid uploaded image." }, 400);
  }
  const result = await requirePermission(request, env, permission);
  if (result.response || !result.actor) return result.response!;
  try {
    const deleted = await env.DB.prepare("DELETE FROM cms_media WHERE key = ?").bind(key).run();
    if (!deleted.meta.changes) return jsonResponse({ message: "Image not found." }, 404);
    await writeAudit(env, result.actor, "media.delete", key);
    return jsonResponse({ message: "Image deleted." });
  } catch (error) {
    console.error(`Could not delete CMS media ${key}.`, error);
    return jsonResponse({ message: "Could not delete this image." }, 500);
  }
};
