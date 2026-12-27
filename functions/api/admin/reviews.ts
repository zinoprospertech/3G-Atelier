import { jsonResponse, requirePermission, writeAudit, type CmsEnv } from "../../lib/cms";

const statuses = new Set(["pending", "approved", "rejected"]);

function readReviewData(value: string) {
  const data: unknown = JSON.parse(value);
  if (!data || typeof data !== "object" || Array.isArray(data)) return undefined;
  const record = data as Record<string, unknown>;
  if (
    typeof record.name !== "string" ||
    typeof record.review !== "string" ||
    typeof record.rating !== "string" ||
    typeof record.publicConsent !== "string"
  ) {
    return undefined;
  }
  return record;
}

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await requirePermission(request, env, "review_moderation");
  if (result.response || !result.actor) return result.response!;

  const status = new URL(request.url).searchParams.get("status") ?? "pending";
  if (status !== "all" && !statuses.has(status)) {
    return jsonResponse({ message: "Choose a valid review status." }, 400);
  }
  const limit = Math.min(Math.max(Number(new URL(request.url).searchParams.get("limit")) || 50, 1), 100);

  try {
    const rows = status === "all"
      ? await env.DB.prepare(
          "SELECT id, data, created_at, review_status FROM feedback ORDER BY id DESC LIMIT ?",
        )
          .bind(limit)
          .all<{ id: number; data: string; created_at: string; review_status: string }>()
      : await env.DB.prepare(
          "SELECT id, data, created_at, review_status FROM feedback WHERE review_status = ? ORDER BY id DESC LIMIT ?",
        )
          .bind(status, limit)
          .all<{ id: number; data: string; created_at: string; review_status: string }>();

    const reviews = rows.results.map((row) => {
      const data = readReviewData(row.data);
      if (!data) throw new Error(`Feedback ${row.id} has an invalid review payload.`);
      return {
        id: row.id,
        name: data.name as string,
        review: data.review as string,
        rating: data.rating as string,
        publicConsent: data.publicConsent === "true",
        status: row.review_status,
        createdAt: row.created_at,
      };
    });
    return jsonResponse({ reviews });
  } catch (error) {
    console.error("Could not load review moderation queue.", error);
    return jsonResponse({ message: "Could not load customer reviews." }, 500);
  }
};

export const onRequestPut: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await requirePermission(request, env, "review_moderation");
  if (result.response || !result.actor) return result.response!;

  let body: { id?: unknown; status?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ message: "Expected a review status update." }, 400);
  }
  if (
    !Number.isSafeInteger(body.id) ||
    typeof body.id !== "number" ||
    typeof body.status !== "string" ||
    !statuses.has(body.status)
  ) {
    return jsonResponse({ message: "Choose a valid review and status." }, 400);
  }

  try {
    const row = await env.DB.prepare("SELECT data FROM feedback WHERE id = ?")
      .bind(body.id)
      .first<{ data: string }>();
    if (!row) return jsonResponse({ message: "Review not found." }, 404);
    const data = readReviewData(row.data);
    if (!data) throw new Error(`Feedback ${body.id} has an invalid review payload.`);
    if (body.status === "approved") {
      const rating = Number(data.rating);
      if (
        data.publicConsent !== "true" ||
        !String(data.name).trim() ||
        !String(data.review).trim() ||
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5
      ) {
        return jsonResponse(
          { message: "Only complete reviews with explicit public consent can be approved." },
          400,
        );
      }
    }

    const updated = await env.DB.prepare("UPDATE feedback SET review_status = ? WHERE id = ?")
      .bind(body.status, body.id)
      .run();
    if (!updated.meta.changes) return jsonResponse({ message: "Review not found." }, 404);
    const action = body.status === "approved"
      ? "review.approve"
      : body.status === "rejected"
        ? "review.reject"
        : "review.unpublish";
    await writeAudit(env, result.actor, action, String(body.id));
    return jsonResponse({ message: "Review status updated." });
  } catch (error) {
    console.error(`Could not update review ${body.id}.`, error);
    return jsonResponse({ message: "Could not update this review." }, 500);
  }
};
