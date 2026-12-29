import {
  authenticate,
  hasPermission,
  isCmsSection,
  isSameOrigin,
  isValidContentValue,
  jsonResponse,
  notifyCmsUsers,
  requirePermission,
  sectionPermission,
  writeAudit,
  type CmsEnv,
} from "../../lib/cms";
import type { CmsSection } from "../../../src/cms";

type WorkflowRequest = {
  action?: unknown;
  id?: unknown;
  section?: unknown;
  value?: unknown;
  note?: unknown;
  historyId?: unknown;
};

type RevisionRow = {
  id: string;
  section: string;
  data: string;
  status: "draft" | "pending" | "published" | "rejected";
  created_by: string;
  created_at: string;
  submitted_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string;
};

function revisionSummary(row: RevisionRow) {
  return {
    id: row.id,
    section: row.section,
    data: JSON.parse(row.data) as unknown,
    status: row.status,
    createdBy: row.created_by,
    createdAt: row.created_at,
    submittedAt: row.submitted_at,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    reviewNote: row.review_note,
  };
}

async function reviewRecipients(env: CmsEnv) {
  const accounts = await env.DB.prepare(
    `SELECT admins.email, admins.is_superadmin, roles.permissions
     FROM cms_admins AS admins
     JOIN cms_roles AS roles ON roles.id = admins.role_id`,
  ).all<{ email: string; is_superadmin: number; permissions: string }>();
  return accounts.results.flatMap((account) => {
    if (account.is_superadmin === 1) return [account.email];
    let permissions: unknown;
    try {
      permissions = JSON.parse(account.permissions);
    } catch (error) {
      console.error(`Could not read the role permissions for ${account.email}.`, error);
      throw new Error("CMS role permissions could not be read.");
    }
    return Array.isArray(permissions) && permissions.includes("content_approval")
      ? [account.email]
      : [];
  });
}

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await authenticate(request, env);
  if (result.response || !result.actor) return result.response!;
  try {
    const [revisions, history] = await Promise.all([
      env.DB.prepare(
        `SELECT id, section, data, status, created_by, created_at, submitted_at,
                reviewed_by, reviewed_at, review_note
         FROM cms_content_revisions
         WHERE created_by = ? OR status = 'pending'
         ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at DESC
         LIMIT 100`,
      ).bind(result.actor.email).all<RevisionRow>(),
      env.DB.prepare(
        `SELECT id, section, published_by, published_at
         FROM cms_content_history ORDER BY id DESC LIMIT 100`,
      ).all<{ id: number; section: string; published_by: string; published_at: string }>(),
    ]);
    const canReview = hasPermission(result.actor, "content_approval");
    const visibleRevisions = revisions.results.filter((row) =>
      isCmsSection(row.section) &&
      (row.created_by === result.actor!.email
        ? hasPermission(result.actor!, sectionPermission(row.section))
        : canReview && row.status === "pending"),
    );
    const visibleHistory = history.results.filter(
      (row) => isCmsSection(row.section) && hasPermission(result.actor!, sectionPermission(row.section)),
    );
    return jsonResponse({
      revisions: visibleRevisions.map(revisionSummary),
      history: visibleHistory.map((row) => ({
        id: row.id,
        section: row.section,
        publishedBy: row.published_by,
        publishedAt: row.published_at,
      })),
    });
  } catch (error) {
    console.error("Could not load content review history.", error);
    return jsonResponse({ message: "Could not load content workflow." }, 500);
  }
};

export const onRequestPost: PagesFunction<CmsEnv> = async ({ request, env }) => {
  if (!isSameOrigin(request)) {
    return jsonResponse({ message: "Cross-origin content workflow changes are not allowed." }, 403);
  }
  const result = await authenticate(request, env);
  if (result.response || !result.actor) return result.response!;

  let body: WorkflowRequest;
  try {
    body = (await request.json()) as WorkflowRequest;
  } catch {
    return jsonResponse({ message: "Expected a content workflow action." }, 400);
  }

  if (body.action === "save") {
    if (
      typeof body.section !== "string" ||
      !isCmsSection(body.section) ||
      !isValidContentValue(body.section, body.value)
    ) {
      return jsonResponse({ message: "Choose a valid content section and draft." }, 400);
    }
    const permissionResult = await requirePermission(request, env, sectionPermission(body.section));
    if (permissionResult.response || !permissionResult.actor) return permissionResult.response!;
    try {
      let id: string = crypto.randomUUID();
      if (typeof body.id === "string") {
        const existing = await env.DB.prepare(
          "SELECT id, section, status, created_by FROM cms_content_revisions WHERE id = ?",
        ).bind(body.id).first<{ id: string; section: string; status: string; created_by: string }>();
        if (
          !existing ||
          existing.section !== body.section ||
          existing.created_by !== result.actor.email ||
          !["draft", "rejected"].includes(existing.status)
        ) {
          return jsonResponse({ message: "This draft is no longer editable. Reload your drafts." }, 409);
        }
        id = existing.id;
        await env.DB.prepare(
          `UPDATE cms_content_revisions
           SET data = ?, status = 'draft', created_at = CURRENT_TIMESTAMP,
               submitted_at = NULL, reviewed_by = NULL, reviewed_at = NULL, review_note = ''
           WHERE id = ? AND created_by = ?`,
        ).bind(JSON.stringify(body.value), id, result.actor.email).run();
      } else {
        await env.DB.prepare(
          `INSERT INTO cms_content_revisions (id, section, data, created_by)
           VALUES (?, ?, ?, ?)`,
        ).bind(id, body.section, JSON.stringify(body.value), result.actor.email).run();
      }
      await writeAudit(env, result.actor, "content.draft.save", body.section, `Saved draft ${id}.`);
      return jsonResponse({ id, message: "Draft saved." }, 201);
    } catch (error) {
      console.error(`Could not save a draft of ${body.section}.`, error);
      return jsonResponse({ message: "Could not save this content draft." }, 500);
    }
  }

  if (body.action === "submit") {
    if (typeof body.id !== "string") return jsonResponse({ message: "Choose a saved draft." }, 400);
    try {
      const revision = await env.DB.prepare(
        "SELECT id, section, status, created_by FROM cms_content_revisions WHERE id = ?",
      ).bind(body.id).first<{ id: string; section: string; status: string; created_by: string }>();
      if (!revision || !isCmsSection(revision.section)) return jsonResponse({ message: "Draft not found." }, 404);
      const permissionResult = await requirePermission(request, env, sectionPermission(revision.section));
      if (permissionResult.response || !permissionResult.actor) return permissionResult.response!;
      if (revision.created_by !== result.actor.email || !["draft", "rejected"].includes(revision.status)) {
        return jsonResponse({ message: "Only your saved or returned drafts can be submitted." }, 403);
      }
      const updated = await env.DB.prepare(
        `UPDATE cms_content_revisions
         SET status = 'pending', submitted_at = CURRENT_TIMESTAMP, reviewed_by = NULL,
             reviewed_at = NULL, review_note = ''
         WHERE id = ? AND status IN ('draft', 'rejected') AND created_by = ?`,
      ).bind(revision.id, result.actor.email).run();
      if (!updated.meta.changes) return jsonResponse({ message: "Draft changed before submission. Reload and try again." }, 409);
      const recipients = await reviewRecipients(env);
      await notifyCmsUsers(
        env,
        result.actor.email,
        recipients,
        "Content is ready for review",
        `${revision.section} was submitted by ${result.actor.displayName || result.actor.email}.`,
        "/cms",
      );
      await writeAudit(env, result.actor, "content.review.request", revision.section, `Submitted draft ${revision.id}.`);
      return jsonResponse({ message: "Draft submitted for review." });
    } catch (error) {
      console.error(`Could not submit content draft ${body.id}.`, error);
      return jsonResponse({ message: "Could not submit this draft for review." }, 500);
    }
  }

  if (body.action === "review") {
    if (
      typeof body.id !== "string" ||
      (body.value !== "approve" && body.value !== "reject") ||
      (body.note !== undefined && (typeof body.note !== "string" || body.note.length > 500))
    ) {
      return jsonResponse({ message: "Choose approve or reject and an optional note up to 500 characters." }, 400);
    }
    const permissionResult = await requirePermission(request, env, "content_approval");
    if (permissionResult.response || !permissionResult.actor) return permissionResult.response!;
    try {
      const revision = await env.DB.prepare(
        "SELECT id, section, data, status, created_by FROM cms_content_revisions WHERE id = ?",
      ).bind(body.id).first<{
        id: string;
        section: string;
        data: string;
        status: string;
        created_by: string;
      }>();
      if (!revision || !isCmsSection(revision.section)) return jsonResponse({ message: "Review request not found." }, 404);
      if (revision.created_by === result.actor.email) {
        return jsonResponse({ message: "A different authorized team member must review your own change." }, 403);
      }
      if (revision.status !== "pending") return jsonResponse({ message: "This review request is no longer pending." }, 409);
      const data: unknown = JSON.parse(revision.data);
      if (!isValidContentValue(revision.section, data)) {
        return jsonResponse({ message: "The saved content is invalid and cannot be published." }, 422);
      }
      const note = typeof body.note === "string" ? body.note.trim() : "";
      if (body.value === "reject") {
        const updated = await env.DB.prepare(
          `UPDATE cms_content_revisions
           SET status = 'rejected', reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP, review_note = ?
           WHERE id = ? AND status = 'pending' AND created_by <> ?`,
        ).bind(result.actor.email, note, revision.id, result.actor.email).run();
        if (!updated.meta.changes) return jsonResponse({ message: "This review request changed before your decision." }, 409);
      } else {
        const reviewToken = crypto.randomUUID();
        const results = await env.DB.batch([
          env.DB.prepare(
            `UPDATE cms_content_revisions
             SET status = 'published', reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP,
                 review_note = ?, review_token = ?
             WHERE id = ? AND status = 'pending' AND created_by <> ?`,
          ).bind(result.actor.email, note, reviewToken, revision.id, result.actor.email),
          env.DB.prepare(
            `INSERT INTO cms_content_history (revision_id, section, data, published_by)
             SELECT id, section, data, ? FROM cms_content_revisions
             WHERE id = ? AND review_token = ?`,
          ).bind(result.actor.email, revision.id, reviewToken),
          env.DB.prepare(
            `INSERT INTO cms_content (section, data, updated_at, updated_by)
             SELECT section, data, CURRENT_TIMESTAMP, ? FROM cms_content_revisions
             WHERE id = ? AND review_token = ?
             ON CONFLICT(section) DO UPDATE SET
               data = excluded.data, updated_at = CURRENT_TIMESTAMP, updated_by = excluded.updated_by`,
          ).bind(result.actor.email, revision.id, reviewToken),
        ]);
        if (!results[0]?.meta.changes) {
          return jsonResponse({ message: "This review request changed before publication." }, 409);
        }
      }
      await notifyCmsUsers(
        env,
        result.actor.email,
        [revision.created_by],
        body.value === "approve" ? "Content approved and published" : "Content review returned",
        `${revision.section}${note ? `: ${note}` : ""}`,
        "/cms",
      );
      await writeAudit(
        env,
        result.actor,
        body.value === "approve" ? "content.publish" : "content.reject",
        revision.section,
        `${body.value === "approve" ? "Published" : "Returned"} revision ${revision.id}${note ? `: ${note}` : ""}.`,
      );
      return jsonResponse({ message: body.value === "approve" ? "Content approved and published." : "Draft returned to its author." });
    } catch (error) {
      console.error(`Could not review content revision ${body.id}.`, error);
      return jsonResponse({ message: "Could not complete this content review." }, 500);
    }
  }

  if (body.action === "restore") {
    if (typeof body.historyId !== "number" || !Number.isInteger(body.historyId) || body.historyId < 1) {
      return jsonResponse({ message: "Choose a valid published revision." }, 400);
    }
    try {
      const previous = await env.DB.prepare(
        "SELECT id, section, data FROM cms_content_history WHERE id = ?",
      ).bind(body.historyId).first<{ id: number; section: string; data: string }>();
      if (!previous || !isCmsSection(previous.section)) return jsonResponse({ message: "Published revision not found." }, 404);
      const permissionResult = await requirePermission(request, env, sectionPermission(previous.section));
      if (permissionResult.response || !permissionResult.actor) return permissionResult.response!;
      const data: unknown = JSON.parse(previous.data);
      if (!isValidContentValue(previous.section, data)) return jsonResponse({ message: "This revision is no longer valid." }, 422);
      const id = crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO cms_content_revisions (id, section, data, created_by) VALUES (?, ?, ?, ?)",
      ).bind(id, previous.section, JSON.stringify(data), result.actor.email).run();
      await writeAudit(env, result.actor, "content.history.restore", previous.section, `Restored published revision ${previous.id} as draft ${id}.`);
      return jsonResponse({ id, section: previous.section, data, message: "Revision restored as a draft." }, 201);
    } catch (error) {
      console.error(`Could not restore content revision ${body.historyId}.`, error);
      return jsonResponse({ message: "Could not restore this revision." }, 500);
    }
  }

  return jsonResponse({ message: "Choose a valid content workflow action." }, 400);
};
