import { jsonResponse, type CmsEnv } from "../lib/cms";

export const onRequestGet: PagesFunction<CmsEnv> = async ({ env }) => {
  try {
    const rows = await env.DB.prepare(
      "SELECT id, data, created_at FROM feedback WHERE review_status = 'approved' ORDER BY id DESC LIMIT 30",
    ).all<{ id: number; data: string; created_at: string }>();
    const reviews = rows.results.flatMap((row) => {
      const data: unknown = JSON.parse(row.data);
      if (!data || typeof data !== "object" || Array.isArray(data)) return [];
      const record = data as Record<string, unknown>;
      const rating = Number(record.rating);
      if (
        record.publicConsent !== "true" ||
        typeof record.name !== "string" ||
        !record.name.trim() ||
        typeof record.review !== "string" ||
        !record.review.trim() ||
        !Number.isInteger(rating) ||
        rating < 1 ||
        rating > 5
      ) {
        return [];
      }
      return [{
        id: row.id,
        name: record.name,
        review: record.review,
        rating,
        createdAt: row.created_at,
      }];
    });
    return jsonResponse({ reviews });
  } catch (error) {
    console.error("Could not load published reviews.", error);
    return jsonResponse({ message: "Customer reviews are temporarily unavailable." }, 503);
  }
};
