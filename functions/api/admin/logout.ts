import { clearCmsSessionCookie, isSameOrigin, jsonResponse, type CmsEnv } from "../../lib/cms";

export const onRequestPost: PagesFunction<CmsEnv> = async ({ request }) => {
  if (!isSameOrigin(request)) {
    return jsonResponse({ message: "Cross-origin CMS sign-out is not allowed." }, 403);
  }
  return jsonResponse(
    { message: "Signed out." },
    200,
    { "set-cookie": clearCmsSessionCookie(request) },
  );
};
