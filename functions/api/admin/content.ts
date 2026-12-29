import {
  authenticate,
  isCmsSection,
  isValidContentValue,
  jsonResponse,
  normalizeSiteContent,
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

export const onRequestPut: PagesFunction<CmsEnv> = async () =>
  jsonResponse(
    { message: "Direct publishing is disabled. Save a draft and submit it for review." },
    410,
  );
