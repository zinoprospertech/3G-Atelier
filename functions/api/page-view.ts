import { canonicalSitePath, sitePageDefaults } from "../../src/cms";
import { jsonResponse, type CmsEnv } from "../lib/cms";

const publicPaths = new Set<string>(sitePageDefaults.map(({ path }) => path));

export const onRequestPost: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return jsonResponse({ message: "Cross-origin analytics requests are not allowed." }, 403);
  }
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return jsonResponse({ message: "Expected a JSON page-view request." }, 415);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ message: "Expected a JSON page-view request." }, 400);
  }

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    !("path" in body) ||
    typeof body.path !== "string" ||
    body.path.length > 100
  ) {
    return jsonResponse({ message: "Choose a valid site page." }, 400);
  }
  const path = canonicalSitePath(body.path.replace(/\/+$/, "") || "/");
  if (!publicPaths.has(path)) {
    return jsonResponse({ message: "Choose a valid site page." }, 400);
  }

  try {
    await env.DB.prepare(
      `INSERT INTO cms_page_view_daily (view_date, path, view_count)
       VALUES (date('now'), ?, 1)
       ON CONFLICT(view_date, path)
       DO UPDATE SET view_count = cms_page_view_daily.view_count + 1`,
    )
      .bind(path)
      .run();
    return jsonResponse({ recorded: true }, 202);
  } catch (error) {
    console.error("Could not record anonymous page-view totals.", error);
    return jsonResponse({ message: "Could not record this page view." }, 500);
  }
};
