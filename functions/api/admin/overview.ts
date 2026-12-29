import { authenticate, hasPermission, jsonResponse, type CmsEnv } from "../../lib/cms";
import type { FormKey } from "../../../src/cms";

const submissionTypes: FormKey[] = ["orders", "feedback", "registrations", "newsletter"];

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await authenticate(request, env);
  if (result.response || !result.actor) return result.response!;

  const canViewSubmissions = hasPermission(result.actor, "submissions");
  const canViewAnalytics = hasPermission(result.actor, "site_analytics");
  const canModerateReviews = hasPermission(result.actor, "review_moderation");
  let submissionCounts: Record<FormKey, number> | null = null;
  let recentSubmissions: Array<{
    type: FormKey;
    id: number;
    data: Record<string, string>;
    createdAt: string;
  }> = [];
  let siteAnalytics: {
    viewsLast7Days: number;
    viewsPrevious7Days: number;
    daily: Array<{ date: string; views: number }>;
    topPages: Array<{ path: string; views: number }>;
  } | null = null;
  let reviewCounts: { pending: number; approved: number; rejected: number } | null = null;

  try {
    if (canViewSubmissions) {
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

      submissionCounts = Object.fromEntries(
        submissionTypes.map((type) => [
          type,
          counts.results.find((row) => row.type === type)?.count ?? 0,
        ]),
      ) as Record<FormKey, number>;

      recentSubmissions = recent.results.map((row) => {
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
    }

    if (canViewAnalytics) {
      const [dailyResult, pageResult] = await Promise.all([
        env.DB.prepare(
          `SELECT view_date, SUM(view_count) AS views
           FROM cms_page_view_daily
           WHERE view_date >= date('now', '-13 days')
           GROUP BY view_date`,
        ).all<{ view_date: string; views: number }>(),
        env.DB.prepare(
          `SELECT path, SUM(view_count) AS views
           FROM cms_page_view_daily
           WHERE view_date >= date('now', '-6 days')
           GROUP BY path
           ORDER BY views DESC, path
           LIMIT 8`,
        ).all<{ path: string; views: number }>(),
      ]);
      const countsByDate = new Map(
        dailyResult.results.map((row) => [row.view_date, row.views]),
      );
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      const dates = Array.from({ length: 14 }, (_, index) => {
        const date = new Date(today.getTime() - (13 - index) * 24 * 60 * 60 * 1000);
        return date.toISOString().slice(0, 10);
      });
      const allDays = dates.map((date) => ({ date, views: countsByDate.get(date) ?? 0 }));
      const previousWeek = allDays.slice(0, 7);
      const daily = allDays.slice(7);

      siteAnalytics = {
        viewsLast7Days: daily.reduce((total, item) => total + item.views, 0),
        viewsPrevious7Days: previousWeek.reduce((total, item) => total + item.views, 0),
        daily,
        topPages: pageResult.results,
      };
    }

    if (canModerateReviews) {
      const counts = await env.DB.prepare(
        `SELECT review_status AS status, COUNT(*) AS count
         FROM feedback
         GROUP BY review_status`,
      ).all<{ status: string; count: number }>();
      reviewCounts = {
        pending: counts.results.find((row) => row.status === "pending")?.count ?? 0,
        approved: counts.results.find((row) => row.status === "approved")?.count ?? 0,
        rejected: counts.results.find((row) => row.status === "rejected")?.count ?? 0,
      };
    }

    return jsonResponse({ submissionCounts, recentSubmissions, siteAnalytics, reviewCounts });
  } catch (error) {
    console.error("Could not load CMS dashboard overview.", error);
    return jsonResponse({ message: "Could not load dashboard information." }, 500);
  }
};
