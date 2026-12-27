import {
  createCmsSessionCookie,
  getCmsActor,
  hashCmsPassword,
  isSameOrigin,
  jsonResponse,
  verifyCmsPassword,
  type CmsEnv,
} from "../../lib/cms";

const attemptWindowSeconds = 15 * 60;
const maxAttempts = 8;
const dummyHash = "hmac-sha256$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

async function recordAttempt(request: Request, env: CmsEnv) {
  const now = Math.floor(Date.now() / 1000);
  const windowStart = Math.floor(now / attemptWindowSeconds) * attemptWindowSeconds;
  const address = request.headers.get("cf-connecting-ip") ?? "unknown";
  const digest = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(address)),
  );
  const ipHash = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");

  await env.DB.prepare(
    `INSERT INTO cms_login_attempts (ip_hash, attempts, window_started_at)
     VALUES (?, 1, ?)
     ON CONFLICT(ip_hash) DO UPDATE SET
       attempts = CASE WHEN window_started_at < ? THEN 1 ELSE attempts + 1 END,
       window_started_at = CASE
         WHEN window_started_at < ? THEN excluded.window_started_at
         ELSE window_started_at
       END`,
  )
    .bind(ipHash, windowStart, windowStart, windowStart)
    .run();
  const row = await env.DB.prepare(
    "SELECT attempts FROM cms_login_attempts WHERE ip_hash = ?",
  )
    .bind(ipHash)
    .first<{ attempts: number }>();
  return { ipHash, attempts: row?.attempts ?? maxAttempts + 1 };
}

export const onRequestPost: PagesFunction<CmsEnv> = async ({ request, env }) => {
  if (!isSameOrigin(request)) {
    return jsonResponse({ message: "Cross-origin CMS sign-in is not allowed." }, 403);
  }
  if (
    !env.CMS_SESSION_SECRET ||
    env.CMS_SESSION_SECRET.length < 32 ||
    !env.CMS_PASSWORD_PEPPER ||
    env.CMS_PASSWORD_PEPPER.length < 32
  ) {
    return jsonResponse({ message: "CMS authentication secrets are not configured." }, 503);
  }

  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ message: "Expected an email and password." }, 400);
  }
  if (
    typeof body.email !== "string" ||
    typeof body.password !== "string" ||
    body.password.length > 256
  ) {
    return jsonResponse({ message: "Enter a valid email and password." }, 400);
  }
  const email = body.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({ message: "Enter a valid email and password." }, 400);
  }

  try {
    const { ipHash, attempts } = await recordAttempt(request, env);
    if (attempts > maxAttempts) {
      return jsonResponse({ message: "Too many sign-in attempts. Try again in 15 minutes." }, 429);
    }
    const row = await env.DB.prepare(
      "SELECT password_hash FROM cms_admins WHERE email = ?",
    )
      .bind(email)
      .first<{ password_hash: string | null }>();
    const validPassword = await verifyCmsPassword(
      body.password,
      row?.password_hash ?? dummyHash,
      env,
    );
    if (!row || !row.password_hash || !validPassword) {
      return jsonResponse({ message: "Invalid email or password." }, 401);
    }

    const user = await getCmsActor(email, env);
    if (!user) return jsonResponse({ message: "This account is not an enabled CMS administrator." }, 403);
    await env.DB.prepare("UPDATE cms_login_attempts SET attempts = 0 WHERE ip_hash = ?")
      .bind(ipHash)
      .run();
    const cookie = await createCmsSessionCookie(request, email, env);
    return jsonResponse({ user }, 200, { "set-cookie": cookie });
  } catch (error) {
    console.error("Could not sign in to the CMS.", error);
    return jsonResponse({ message: "Could not sign in right now." }, 500);
  }
};
