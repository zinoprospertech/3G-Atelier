import {
  authenticate,
  createCmsSessionCookie,
  isSameOrigin,
  jsonResponse,
  verifyCmsPassword,
  writeAudit,
  type CmsEnv,
} from "../../lib/cms";

export const onRequestPut: PagesFunction<CmsEnv> = async ({ request, env }) => {
  if (!isSameOrigin(request)) {
    return jsonResponse({ message: "Cross-origin CMS account changes are not allowed." }, 403);
  }
  const result = await authenticate(request, env);
  if (result.response || !result.actor) return result.response!;

  let body: { currentPassword?: unknown; email?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ message: "Enter your current password and new email." }, 400);
  }
  if (typeof body.currentPassword !== "string" || typeof body.email !== "string") {
    return jsonResponse({ message: "Enter your current password and new email." }, 400);
  }
  const email = body.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return jsonResponse({ message: "Enter a valid email address." }, 400);
  }
  if (email === result.actor.email) {
    return jsonResponse({ message: "That is already your CMS email." }, 400);
  }

  try {
    const row = await env.DB.prepare(
      "SELECT password_hash FROM cms_admins WHERE email = ?",
    )
      .bind(result.actor.email)
      .first<{ password_hash: string | null }>();
    if (
      !row?.password_hash ||
      !(await verifyCmsPassword(body.currentPassword, row.password_hash, env))
    ) {
      return jsonResponse({ message: "Your current password is incorrect." }, 403);
    }
    const existing = await env.DB.prepare("SELECT email FROM cms_admins WHERE email = ?")
      .bind(email)
      .first<{ email: string }>();
    if (existing) return jsonResponse({ message: "That email already has a CMS account." }, 409);

    const updated = await env.DB.prepare("UPDATE cms_admins SET email = ? WHERE email = ?")
      .bind(email, result.actor.email)
      .run();
    if (!updated.meta.changes) return jsonResponse({ message: "CMS account not found." }, 404);
    await writeAudit(env, result.actor, "admin.email.change", email);
    const user = { ...result.actor, email };
    const cookie = await createCmsSessionCookie(request, email, env);
    return jsonResponse({ user, message: "CMS email updated." }, 200, { "set-cookie": cookie });
  } catch (error) {
    console.error(`Could not change the CMS email for ${result.actor.email}.`, error);
    return jsonResponse({ message: "Could not change your CMS email." }, 500);
  }
};
