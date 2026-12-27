import { authenticate, hasPermission, jsonResponse, type CmsEnv } from "../../lib/cms";
import type { FormKey } from "../../../src/cms";

const submissionTypes: FormKey[] = ["orders", "feedback", "registrations", "newsletter"];

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await authenticate(request, env);
  if (result.response || !result.actor) return result.response!;

  if (!hasPermission(result.actor, "submissions")) {
    return jsonResponse({ submissionCounts: null, recentSubmissions: [] });
  }

  try {
    const counts = await env.DB.prepare(
      `SELECT 'orders' AS type, COUNT(*) AS count FROM orders
       UNION ALL SELECT 'feedback', COUNT(*) FROM feedback
       UNION ALL SELECT 'registrations', COUNT(*) FROM registrations
       UNION ALL SELECT 'newsletter', COUNT(*) FROM newsletter`,
    ).all<{ type: FormKey; count: number }>();
    const recent = await env.DB.prepare(
      `SELECT * FROM (
         SELECT 'orders' AS type, id, data, created_at FROM orders
         UNION ALL SELECT 'feedback', id, data, created_at FROM feedback
         UNION ALL SELECT 'registrations', id, data, created_at FROM registrations
         UNION ALL SELECT 'newsletter', id, data, created_at FROM newsletter
       ) AS submissions
       ORDER BY created_at DESC, id DESC
       LIMIT 6`,
    ).all<{ type: FormKey; id: number; data: string; created_at: string }>();

    const submissionCounts = Object.fromEntries(
      submissionTypes.map((type) => [
        type,
        counts.results.find((row) => row.type === type)?.count ?? 0,
      ]),
    ) as Record<FormKey, number>;

    const recentSubmissions = recent.results.map((row) => {
      const data: unknown = JSON.parse(row.data);
      if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data) ||
        !Object.values(data).every((value) => typeof value === "string")
      ) {
        throw new Error(`Submission ${row.type}:${row.id} has invalid data.`);
      }
      return {
        type: row.type,
        id: row.id,
        data: data as Record<string, string>,
        createdAt: row.created_at,
      };
    });

    return jsonResponse({ submissionCounts, recentSubmissions });
  } catch (error) {
    console.error("Could not load CMS dashboard overview.", error);
    return jsonResponse({ message: "Could not load dashboard information." }, 500);
  }
};
