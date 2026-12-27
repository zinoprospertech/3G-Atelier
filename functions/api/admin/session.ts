import { authenticate, jsonResponse, type CmsEnv } from "../../lib/cms";

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await authenticate(request, env);
  if (result.response || !result.actor) return result.response!;
  return jsonResponse({ user: result.actor });
};
