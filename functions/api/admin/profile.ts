import {
  authenticate,
  isSameOrigin,
  jsonResponse,
  writeAudit,
  type CmsEnv,
} from "../../lib/cms";

type Profile = {
  displayName: string;
  jobTitle: string;
  bio: string;
  avatarUrl: string;
};

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await authenticate(request, env);
  if (result.response || !result.actor) return result.response!;
  const profile: Profile = {
    displayName: result.actor.displayName ?? "",
    jobTitle: result.actor.jobTitle ?? "",
    bio: "",
    avatarUrl: result.actor.avatarUrl ?? "",
  };
  try {
    const row = await env.DB.prepare("SELECT bio FROM cms_admins WHERE email = ?")
      .bind(result.actor.email)
      .first<{ bio: string }>();
    profile.bio = row?.bio ?? "";
    return jsonResponse({ profile });
  } catch (error) {
    console.error(`Could not load the CMS profile for ${result.actor.email}.`, error);
    return jsonResponse({ message: "Could not load your profile." }, 500);
  }
};

export const onRequestPut: PagesFunction<CmsEnv> = async ({ request, env }) => {
  if (!isSameOrigin(request)) {
    return jsonResponse({ message: "Cross-origin profile changes are not allowed." }, 403);
  }
  const result = await authenticate(request, env);
  if (result.response || !result.actor) return result.response!;

  let body: Partial<Profile>;
  try {
    body = (await request.json()) as Partial<Profile>;
  } catch {
    return jsonResponse({ message: "Enter valid profile details." }, 400);
  }
  if (
    typeof body.displayName !== "string" ||
    typeof body.jobTitle !== "string" ||
    typeof body.bio !== "string" ||
    typeof body.avatarUrl !== "string"
  ) {
    return jsonResponse({ message: "Complete all profile fields." }, 400);
  }
  const profile: Profile = {
    displayName: body.displayName.trim(),
    jobTitle: body.jobTitle.trim(),
    bio: body.bio.trim(),
    avatarUrl: body.avatarUrl.trim(),
  };
  if (
    profile.displayName.length > 80 ||
    profile.jobTitle.length > 80 ||
    profile.bio.length > 500 ||
    profile.avatarUrl.length > 2000
  ) {
    return jsonResponse({ message: "Profile fields exceed their length limits." }, 400);
  }
  if (profile.avatarUrl) {
    if (
      !profile.avatarUrl.startsWith("/images/") &&
      !profile.avatarUrl.startsWith("/api/media?key=uploads%2F")
    ) {
      try {
        if (new URL(profile.avatarUrl).protocol !== "https:") {
          return jsonResponse({ message: "Profile images must use HTTPS or a workspace image path." }, 400);
        }
      } catch {
        return jsonResponse({ message: "Enter a valid profile image URL." }, 400);
      }
    }
  }

  try {
    const updated = await env.DB.prepare(
      `UPDATE cms_admins
       SET display_name = ?, job_title = ?, bio = ?, avatar_url = ?, profile_updated_at = CURRENT_TIMESTAMP
       WHERE email = ?`,
    )
      .bind(
        profile.displayName,
        profile.jobTitle,
        profile.bio,
        profile.avatarUrl,
        result.actor.email,
      )
      .run();
    if (!updated.meta.changes) return jsonResponse({ message: "CMS account not found." }, 404);
    await writeAudit(env, result.actor, "admin.profile.update", result.actor.email);
    return jsonResponse({ profile });
  } catch (error) {
    console.error(`Could not update the CMS profile for ${result.actor.email}.`, error);
    return jsonResponse({ message: "Could not save your profile." }, 500);
  }
};
