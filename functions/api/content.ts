import { defaultContent } from "../../src/data/default-content";
import {
  isCmsSection,
  isValidContentValue,
  jsonResponse,
  normalizeSiteContent,
  type CmsEnv,
} from "../lib/cms";
import type { SiteContent } from "../../src/cms";

export const onRequestGet: PagesFunction<CmsEnv> = async ({ env }) => {
  let result: D1Result<{ section: string; data: string }>;
  try {
    result = await env.DB.prepare("SELECT section, data FROM cms_content").all<{
      section: string;
      data: string;
    }>();
  } catch (error) {
    console.error("Could not read public CMS content.", error);
    return jsonResponse({ message: "Site content is temporarily unavailable." }, 503);
  }

  const content = structuredClone(defaultContent) as SiteContent;
  let hasSavedPageSettings = false;
  for (const row of result.results) {
    if (!isCmsSection(row.section)) {
      console.error(`Ignoring unknown CMS section ${row.section}.`);
      continue;
    }
    try {
      const value: unknown = JSON.parse(row.data);
      if (!isValidContentValue(row.section, value)) {
        console.error(`Stored CMS section ${row.section} has an invalid shape.`);
        return jsonResponse({ message: "Stored site content is invalid." }, 500);
      }
      if (row.section === "pageSettings") hasSavedPageSettings = true;
      (content as unknown as Record<string, unknown>)[row.section] = value;
    } catch (error) {
      console.error(`Stored CMS section ${row.section} is invalid.`, error);
      return jsonResponse({ message: "Stored site content is invalid." }, 500);
    }
  }
  return jsonResponse({ content: normalizeSiteContent(content, hasSavedPageSettings) });
};
