import { jsonResponse, type CmsEnv } from "../lib/cms";

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const key = new URL(request.url).searchParams.get("key");
  if (!key || !/^uploads\/[0-9a-f-]{36}\.(jpg|png|webp)$/i.test(key)) {
    return jsonResponse({ message: "Image not found." }, 404);
  }

  try {
    const media = await env.DB.prepare(
      "SELECT content_type, data FROM cms_media WHERE key = ?",
    )
      .bind(key)
      .first<{ content_type: string; data: ArrayBuffer }>();
    if (!media) return jsonResponse({ message: "Image not found." }, 404);
    const headers = new Headers({
      "cache-control": "public, max-age=86400, immutable",
      "x-content-type-options": "nosniff",
      "content-type": media.content_type,
    });
    return new Response(new Uint8Array(media.data), { headers });
  } catch (error) {
    console.error(`Could not read CMS media ${key}.`, error);
    return jsonResponse({ message: "Image is temporarily unavailable." }, 503);
  }
};
