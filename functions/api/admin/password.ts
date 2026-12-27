import {
  authenticate,
  hashCmsPassword,
  isSameOrigin,
  jsonResponse,
  verifyCmsPassword,
  writeAudit,
  type CmsEnv,
} from "../../lib/cms";

export const onRequestPut: PagesFunction<CmsEnv> = async ({ request, env }) => {
  if (!isSameOrigin(request)) {
    return jsonResponse({ message: "Cross-origin CMS password changes are not allowed." }, 403);
  }
  const result = await authenticate(request, env);
  if (result.response || !result.actor) return result.response!;

  let body: { currentPassword?: unknown; newPassword?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ message: "Enter your current and new passwords." }, 400);
  }
  if (
    typeof body.currentPassword !== "string" ||
    typeof body.newPassword !== "string" ||
    body.newPassword.length < 32 ||
    body.newPassword.length > 256
  ) {
    return jsonResponse({ message: "New passwords must be between 32 and 256 characters." }, 400);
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
    const passwordHash = await hashCmsPassword(body.newPassword, env);
    await env.DB.prepare("UPDATE cms_admins SET password_hash = ? WHERE email = ?")
      .bind(passwordHash, result.actor.email)
      .run();
    await writeAudit(env, result.actor, "admin.password.change", result.actor.email);
    return jsonResponse({ message: "Password changed." });
  } catch (error) {
    console.error(`Could not change the CMS password for ${result.actor.email}.`, error);
    return jsonResponse({ message: "Could not change your password." }, 500);
  }
};
