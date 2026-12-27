import {
  authenticate,
  isCmsSection,
  isValidContentValue,
  jsonResponse,
  normalizeSiteContent,
  requirePermission,
  sectionPermission,
  writeAudit,
  type CmsEnv,
} from "../../lib/cms";
import { defaultContent } from "../../../src/data/default-content";
import type { SiteContent } from "../../../src/cms";

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await authenticate(request, env);
  if (result.response || !result.actor) return result.response!;
  try {
    const stored = await env.DB.prepare("SELECT section, data FROM cms_content").all<{
      section: string;
      data: string;
    }>();
    const content: Record<string, unknown> = structuredClone(defaultContent);
    let hasSavedPageSettings = false;
    for (const row of stored.results) {
      if (!isCmsSection(row.section)) continue;
      const value: unknown = JSON.parse(row.data);
      if (!isValidContentValue(row.section, value)) {
        console.error(`Stored CMS section ${row.section} has an invalid shape.`);
        return jsonResponse({ message: "Stored CMS content is invalid." }, 500);
      }
      if (row.section === "pageSettings") hasSavedPageSettings = true;
      content[row.section] = value;
    }
    return jsonResponse({
      content: normalizeSiteContent(content as SiteContent, hasSavedPageSettings),
    });
  } catch (error) {
    console.error("Could not read CMS content.", error);
    return jsonResponse({ message: "Could not load CMS content." }, 500);
  }
};

export const onRequestPut: PagesFunction<CmsEnv> = async ({ request, env }) => {
  let body: { section?: unknown; value?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ message: "Expected a JSON content update." }, 400);
  }
  if (typeof body.section !== "string" || !isCmsSection(body.section)) {
    return jsonResponse({ message: "Unknown content section." }, 400);
  }
  const result = await requirePermission(request, env, sectionPermission(body.section));
  if (result.response || !result.actor) return result.response!;
  if (!isValidContentValue(body.section, body.value)) {
    return jsonResponse({ message: "Content has invalid fields or unsafe image URLs." }, 400);
  }

  try {
    await env.DB.prepare(
      `INSERT INTO cms_content (section, data, updated_at, updated_by)
       VALUES (?, ?, CURRENT_TIMESTAMP, ?)
       ON CONFLICT(section) DO UPDATE SET
         data = excluded.data,
         updated_at = CURRENT_TIMESTAMP,
         updated_by = excluded.updated_by`,
    )
      .bind(body.section, JSON.stringify(body.value), result.actor.email)
      .run();
    await writeAudit(env, result.actor, "content.update", body.section);
    return jsonResponse({ message: "Changes saved." });
  } catch (error) {
    console.error(`Could not save CMS section ${body.section}.`, error);
    return jsonResponse({ message: "Could not save these changes." }, 500);
  }
};
