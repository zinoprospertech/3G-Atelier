import { jsonResponse, requirePermission, writeAudit, type CmsEnv } from "../../lib/cms";

const tables = new Set(["orders", "feedback", "registrations", "newsletter"]);

function getTable(request: Request) {
  const type = new URL(request.url).searchParams.get("type") ?? "";
  return tables.has(type) ? type : undefined;
}

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await requirePermission(request, env, "submissions");
  if (result.response || !result.actor) return result.response!;
  const table = getTable(request);
  if (!table) return jsonResponse({ message: "Choose a valid submission type." }, 400);
  const url = new URL(request.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 50, 1), 200);
  const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0);

  try {
    const entries = await env.DB.prepare(
      `SELECT id, data, created_at FROM ${table} ORDER BY id DESC LIMIT ? OFFSET ?`,
    )
      .bind(limit, offset)
      .all<{ id: number; data: string; created_at: string }>();
    const submissions = entries.results.map((row) => ({
      id: row.id,
      data: JSON.parse(row.data) as Record<string, string>,
      createdAt: row.created_at,
    }));
    return jsonResponse({ submissions });
  } catch (error) {
    console.error(`Could not read ${table} submissions.`, error);
    return jsonResponse({ message: "Could not load submissions." }, 500);
  }
};

export const onRequestDelete: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await requirePermission(request, env, "delete_submissions");
  if (result.response || !result.actor) return result.response!;
  const table = getTable(request);
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!table || !Number.isSafeInteger(id) || id < 1) {
    return jsonResponse({ message: "Choose a valid submission." }, 400);
  }
  try {
    const deleted = await env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id).run();
    if (!deleted.meta.changes) return jsonResponse({ message: "Submission not found." }, 404);
    await writeAudit(env, result.actor, "submission.delete", `${table}:${id}`);
    return jsonResponse({ message: "Submission deleted." });
  } catch (error) {
    console.error(`Could not delete ${table} submission ${id}.`, error);
    return jsonResponse({ message: "Could not delete this submission." }, 500);
  }
};
