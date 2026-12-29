import { authenticate, isSameOrigin, jsonResponse, type CmsEnv } from "../../lib/cms";

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await authenticate(request, env);
  if (result.response || !result.actor) return result.response!;
  try {
    const entries = await env.DB.prepare(
      `SELECT id, actor_email, title, body, target_path, created_at, read_at
       FROM cms_notifications WHERE recipient_email = ?
       ORDER BY created_at DESC LIMIT 50`,
    ).bind(result.actor.email).all<{
      id: string;
      actor_email: string;
      title: string;
      body: string;
      target_path: string;
      created_at: string;
      read_at: string | null;
    }>();
    return jsonResponse({
      notifications: entries.results.map((entry) => ({
        id: entry.id,
        actor: entry.actor_email,
        title: entry.title,
        body: entry.body,
        targetPath: entry.target_path,
        createdAt: entry.created_at,
        readAt: entry.read_at,
      })),
    });
  } catch (error) {
    console.error(`Could not load notifications for ${result.actor.email}.`, error);
    return jsonResponse({ message: "Could not load your notifications." }, 500);
  }
};

export const onRequestPut: PagesFunction<CmsEnv> = async ({ request, env }) => {
  if (!isSameOrigin(request)) return jsonResponse({ message: "Cross-origin notification updates are not allowed." }, 403);
  const result = await authenticate(request, env);
  if (result.response || !result.actor) return result.response!;
  let body: { id?: unknown; all?: unknown };
  try {
    body = await request.json() as typeof body;
  } catch {
    return jsonResponse({ message: "Expected a notification update." }, 400);
  }
  if (body.all === true) {
    try {
      await env.DB.prepare(
        "UPDATE cms_notifications SET read_at = CURRENT_TIMESTAMP WHERE recipient_email = ? AND read_at IS NULL",
      ).bind(result.actor.email).run();
      return jsonResponse({ message: "Notifications marked as read." });
    } catch (error) {
      console.error(`Could not mark notifications as read for ${result.actor.email}.`, error);
      return jsonResponse({ message: "Could not update your notifications." }, 500);
    }
  }
  if (typeof body.id !== "string" || body.id.length > 64) {
    return jsonResponse({ message: "Choose a valid notification." }, 400);
  }
  try {
    const updated = await env.DB.prepare(
      `UPDATE cms_notifications SET read_at = CURRENT_TIMESTAMP
       WHERE id = ? AND recipient_email = ? AND read_at IS NULL`,
    ).bind(body.id, result.actor.email).run();
    if (!updated.meta.changes) return jsonResponse({ message: "Notification not found or already read." }, 404);
    return jsonResponse({ message: "Notification marked as read." });
  } catch (error) {
    console.error(`Could not mark a notification as read for ${result.actor.email}.`, error);
    return jsonResponse({ message: "Could not update this notification." }, 500);
  }
};
