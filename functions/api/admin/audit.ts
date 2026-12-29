import { jsonResponse, requirePermission, type CmsEnv } from "../../lib/cms";

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await requirePermission(request, env, "admins");
  if (result.response || !result.actor) return result.response!;

  try {
    const entries = await env.DB.prepare(
      "SELECT actor, action, target, details, created_at FROM cms_audit_log ORDER BY id DESC LIMIT 100",
    ).all<{ actor: string; action: string; target: string; details: string; created_at: string }>();
    return jsonResponse({
      activity: entries.results.map(({ actor, action, target, details, created_at }) => ({
        actor,
        action,
        target,
        details,
        createdAt: created_at,
      })),
    });
  } catch (error) {
    console.error("Could not load CMS activity log.", error);
    return jsonResponse({ message: "Could not load recent activity." }, 500);
  }
};
