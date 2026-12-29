import {
  hashCmsPassword,
  jsonResponse,
  parsePermissionList,
  requirePermission,
  writeAudit,
  type CmsActor,
  type CmsEnv,
  type CmsRole,
} from "../../lib/cms";
import type { CmsPermission } from "../../../src/cms";

type RoleRequest =
  | {
      kind: "role";
      name?: unknown;
      description?: unknown;
      color?: unknown;
      permissions?: unknown;
      id?: unknown;
    }
  | { kind: "admin"; email?: unknown; roleId?: unknown; password?: unknown }
  | { kind: "admin-role"; email?: unknown; roleId?: unknown };
type RoleDetailsRequest = Extract<RoleRequest, { kind: "role" }>;

async function readRole(env: CmsEnv, id: string) {
  return env.DB.prepare(
    "SELECT id, name, description, color, permissions, created_at, updated_at FROM cms_roles WHERE id = ?",
  )
    .bind(id)
    .first<{
      id: string;
      name: string;
      description: string;
      color: string;
      permissions: string;
      created_at: string;
      updated_at: string;
    }>();
}

function parseRole(row: {
  id: string;
  name: string;
  description: string;
  color: string;
  permissions: string;
  created_at: string;
  updated_at: string;
}): CmsRole {
  const permissions = parsePermissionList(JSON.parse(row.permissions));
  if (!permissions) throw new Error(`CMS role ${row.id} has invalid permissions`);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    color: row.color,
    permissions,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function canGrant(actor: CmsActor, permissions: CmsPermission[]) {
  return actor.isSuperAdmin || permissions.every((permission) => actor.permissions.includes(permission));
}

type RoleSnapshot = Pick<CmsRole, "id" | "name" | "description" | "color" | "permissions">;

async function writeRoleHistory(
  env: CmsEnv,
  actor: CmsActor,
  roleId: string,
  action: string,
  before: unknown,
  after: unknown,
  targetAdmin = "",
) {
  await env.DB.prepare(
    `INSERT INTO cms_role_history
     (role_id, actor_email, target_admin, action, before_data, after_data)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      roleId,
      actor.email,
      targetAdmin,
      action,
      before === null ? null : JSON.stringify(before),
      after === null ? null : JSON.stringify(after),
    )
    .run();
}

const roleColors = new Set(["plum", "terracotta", "sage", "sand", "slate", "blue"]);

function readRoleDetails(body: RoleDetailsRequest) {
  if (typeof body.name !== "string") return undefined;
  const name = body.name.trim();
  const description = typeof body.description === "string" ? body.description.trim() : "";
  const color = typeof body.color === "string" ? body.color : "plum";
  const permissions = parsePermissionList(body.permissions);
  if (
    !name ||
    name.length > 60 ||
    description.length > 280 ||
    !roleColors.has(color) ||
    !permissions
  ) {
    return undefined;
  }
  return { name, description, color, permissions };
}

async function saveAdmin(
  env: CmsEnv,
  actor: CmsActor,
  emailValue: unknown,
  roleIdValue: unknown,
  passwordValue: unknown,
) {
  if (
    typeof emailValue !== "string" ||
    typeof roleIdValue !== "string" ||
    typeof passwordValue !== "string" ||
    passwordValue.length < 8 ||
    passwordValue.length > 256
  ) {
    return jsonResponse({ message: "Enter an email, role, and a password of at least 8 characters." }, 400);
  }
  const email = emailValue.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse({ message: "Enter a valid email address." }, 400);
  }
  if (email === actor.email) {
    return jsonResponse({ message: "You cannot change your own role." }, 403);
  }

  try {
    const currentAdmin = await env.DB.prepare(
      "SELECT role_id, is_superadmin FROM cms_admins WHERE email = ?",
    )
      .bind(email)
      .first<{ role_id: string; is_superadmin: number }>();
    if (currentAdmin?.is_superadmin === 1) {
      return jsonResponse({ message: "Super admin assignments cannot be changed here." }, 403);
    }
    if (currentAdmin) {
      const currentRole = await readRole(env, currentAdmin.role_id);
      if (!currentRole || !canGrant(actor, parseRole(currentRole).permissions)) {
        return jsonResponse({ message: "You cannot manage an administrator with permissions you do not have." }, 403);
      }
    }

    const roleRow = await readRole(env, roleIdValue);
    if (!roleRow || roleRow.id === "superadmin") {
      return jsonResponse({ message: "Choose an assignable role." }, 400);
    }
    const role = parseRole(roleRow);
    if (!canGrant(actor, role.permissions)) {
      return jsonResponse({ message: "You cannot grant permissions you do not have." }, 403);
    }

    const passwordHash = await hashCmsPassword(passwordValue, env);
    const result = await env.DB.prepare(
      `INSERT INTO cms_admins (email, role_id, is_superadmin, password_hash)
       VALUES (?, ?, 0, ?)
       ON CONFLICT(email) DO UPDATE SET
         role_id = excluded.role_id,
         password_hash = excluded.password_hash
       WHERE cms_admins.is_superadmin = 0`,
    )
      .bind(email, role.id, passwordHash)
      .run();
    if (result.meta.changes === 0) {
      return jsonResponse({ message: "Super admin assignments cannot be changed here." }, 403);
    }
    const before = currentAdmin ? { roleId: currentAdmin.role_id } : null;
    const after = { roleId: role.id };
    await writeRoleHistory(env, actor, role.id, currentAdmin ? "admin.reset" : "admin.assign", before, after, email);
    await writeAudit(env, actor, "admin.assign", email, `Role: ${role.name}${currentAdmin ? "; password reset" : ""}`);
    return jsonResponse({
      message: "Administrator saved. Share their initial password with them privately.",
    });
  } catch (error) {
    console.error("Could not save CMS administrator.", error);
    return jsonResponse({ message: "Could not save this administrator." }, 500);
  }
}

async function saveAdminRole(
  env: CmsEnv,
  actor: CmsActor,
  emailValue: unknown,
  roleIdValue: unknown,
) {
  if (typeof emailValue !== "string" || typeof roleIdValue !== "string") {
    return jsonResponse({ message: "Choose an administrator and role." }, 400);
  }
  const email = emailValue.trim().toLowerCase();
  if (email === actor.email) {
    return jsonResponse({ message: "You cannot change your own role." }, 403);
  }

  try {
    const target = await env.DB.prepare(
      "SELECT role_id, is_superadmin FROM cms_admins WHERE email = ?",
    )
      .bind(email)
      .first<{ role_id: string; is_superadmin: number }>();
    if (!target) return jsonResponse({ message: "Administrator not found." }, 404);
    if (target.is_superadmin === 1) {
      return jsonResponse({ message: "Super admin assignments cannot be changed here." }, 403);
    }
    const currentRole = await readRole(env, target.role_id);
    if (!currentRole || !canGrant(actor, parseRole(currentRole).permissions)) {
      return jsonResponse({ message: "You cannot manage an administrator with permissions you do not have." }, 403);
    }

    const nextRole = await readRole(env, roleIdValue);
    if (!nextRole || nextRole.id === "superadmin") {
      return jsonResponse({ message: "Choose an assignable role." }, 400);
    }
    const parsedNextRole = parseRole(nextRole);
    if (!canGrant(actor, parsedNextRole.permissions)) {
      return jsonResponse({ message: "You cannot grant permissions you do not have." }, 403);
    }

    const updated = await env.DB.prepare(
      "UPDATE cms_admins SET role_id = ? WHERE email = ? AND role_id = ? AND is_superadmin = 0",
    )
      .bind(nextRole.id, email, target.role_id)
      .run();
    if (!updated.meta.changes) {
      return jsonResponse({ message: "Administrator changed before the role update. Reload and try again." }, 409);
    }
    await writeRoleHistory(
      env,
      actor,
      parsedNextRole.id,
      "admin.role.update",
      { roleId: target.role_id },
      { roleId: parsedNextRole.id },
      email,
    );
    await writeAudit(env, actor, "admin.role.update", email, `${currentRole.name} → ${parsedNextRole.name}`);
    return jsonResponse({ message: "Administrator role updated." });
  } catch (error) {
    console.error(`Could not update the role for CMS administrator ${email}.`, error);
    return jsonResponse({ message: "Could not update this administrator's role." }, 500);
  }
}

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await requirePermission(request, env, "admins");
  if (result.response || !result.actor) return result.response!;
  try {
    const [roleResult, adminResult, historyResult] = await Promise.all([
      env.DB.prepare(
        "SELECT id, name, description, color, permissions, created_at, updated_at FROM cms_roles ORDER BY name",
      ).all<{
        id: string;
        name: string;
        description: string;
        color: string;
        permissions: string;
        created_at: string;
        updated_at: string;
      }>(),
      env.DB.prepare(
        `SELECT admins.email, admins.role_id, admins.is_superadmin, admins.display_name,
                admins.job_title, admins.bio, admins.avatar_url, roles.name AS role_name
         FROM cms_admins AS admins JOIN cms_roles AS roles ON roles.id = admins.role_id
         ORDER BY admins.email`,
      ).all<{
        email: string;
        role_id: string;
        is_superadmin: number;
        display_name: string;
        job_title: string;
        bio: string;
        avatar_url: string;
        role_name: string;
      }>(),
      env.DB.prepare(
        `SELECT id, role_id, actor_email, target_admin, action, before_data, after_data, created_at
         FROM cms_role_history ORDER BY id DESC LIMIT 100`,
      ).all<{
        id: number;
        role_id: string;
        actor_email: string;
        target_admin: string;
        action: string;
        before_data: string | null;
        after_data: string | null;
        created_at: string;
      }>(),
    ]);
    const roles = roleResult.results.map(parseRole);
    const admins = adminResult.results.map((row) => ({
      email: row.email,
      roleId: row.role_id,
      roleName: row.role_name,
      isSuperAdmin: row.is_superadmin === 1,
      displayName: row.display_name,
      jobTitle: row.job_title,
      bio: row.bio,
      avatarUrl: row.avatar_url,
    }));
    const history = historyResult.results.map((entry) => ({
      id: entry.id,
      roleId: entry.role_id,
      actor: entry.actor_email,
      targetAdmin: entry.target_admin,
      action: entry.action,
      before: entry.before_data ? JSON.parse(entry.before_data) : null,
      after: entry.after_data ? JSON.parse(entry.after_data) : null,
      createdAt: entry.created_at,
    }));
    return jsonResponse({ roles, admins, history });
  } catch (error) {
    console.error("Could not load CMS roles and admins.", error);
    return jsonResponse({ message: "Could not load roles and administrators." }, 500);
  }
};

export const onRequestPost: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await requirePermission(request, env, "admins");
  if (result.response || !result.actor) return result.response!;
  let body: RoleRequest;
  try {
    body = (await request.json()) as RoleRequest;
  } catch {
    return jsonResponse({ message: "Expected a JSON role or administrator." }, 400);
  }

  if (body.kind === "admin") {
    return saveAdmin(env, result.actor, body.email, body.roleId, body.password);
  }
  if (body.kind === "admin-role") {
    return jsonResponse({ message: "Use PUT to change an administrator's role." }, 405);
  }
  if (body.kind !== "role") {
    return jsonResponse({ message: "Choose a role or administrator action." }, 400);
  }
  const details = readRoleDetails(body);
  if (!details) {
    return jsonResponse({ message: "Enter a role name, description, color, and valid capabilities." }, 400);
  }
  if (!canGrant(result.actor, details.permissions)) {
    return jsonResponse({ message: "You cannot grant permissions you do not have." }, 403);
  }

  const id = `role-${crypto.randomUUID()}`;
  try {
    await env.DB.prepare(
      "INSERT INTO cms_roles (id, name, description, color, permissions, updated_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)",
    )
      .bind(id, details.name, details.description, details.color, JSON.stringify(details.permissions))
      .run();
    const snapshot: RoleSnapshot = { id, ...details };
    await writeRoleHistory(env, result.actor, id, "role.create", null, snapshot);
    await writeAudit(env, result.actor, "role.create", id, `Created ${details.name} with ${details.permissions.length} capability(ies).`);
    return jsonResponse({ role: { id, ...details } }, 201);
  } catch (error) {
    console.error("Could not create CMS role.", error);
    return jsonResponse({ message: "Could not create this role. Role names must be unique." }, 500);
  }
};

export const onRequestPut: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await requirePermission(request, env, "admins");
  if (result.response || !result.actor) return result.response!;
  let body: RoleRequest;
  try {
    body = (await request.json()) as RoleRequest;
  } catch {
    return jsonResponse({ message: "Expected a JSON role or administrator." }, 400);
  }
  if (body.kind === "admin") {
    return saveAdmin(env, result.actor, body.email, body.roleId, body.password);
  }
  if (body.kind === "admin-role") {
    return saveAdminRole(env, result.actor, body.email, body.roleId);
  }
  if (
    body.kind !== "role" ||
    typeof body.id !== "string"
  ) {
    return jsonResponse({ message: "Choose an editable role." }, 400);
  }
  const details = readRoleDetails(body);
  if (!details) {
    return jsonResponse({ message: "Enter a role name, description, color, and valid capabilities." }, 400);
  }
  if (!canGrant(result.actor, details.permissions)) {
    return jsonResponse({ message: "You cannot grant permissions you do not have." }, 403);
  }

  try {
    const currentRole = await readRole(env, body.id);
    if (!currentRole) return jsonResponse({ message: "Role not found." }, 404);
    const currentSnapshot = parseRole(currentRole);
    if (!canGrant(result.actor, currentSnapshot.permissions)) {
      return jsonResponse({ message: "You cannot manage a role with permissions you do not have." }, 403);
    }
    if (
      currentRole.id === "superadmin" &&
      (details.name !== currentRole.name ||
        JSON.stringify([...details.permissions].sort()) !==
          JSON.stringify([...parseRole(currentRole).permissions].sort()))
    ) {
      return jsonResponse({ message: "The system role name and capabilities are protected." }, 403);
    }
    const update = await env.DB.prepare(
      "UPDATE cms_roles SET name = ?, description = ?, color = ?, permissions = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
    )
      .bind(
        details.name,
        details.description,
        details.color,
        JSON.stringify(details.permissions),
        body.id,
      )
      .run();
    if (update.meta.changes === 0) return jsonResponse({ message: "Role not found." }, 404);
    const nextSnapshot: RoleSnapshot = { id: body.id, ...details };
    const removed = currentSnapshot.permissions.filter((permission) => !details.permissions.includes(permission));
    const added = details.permissions.filter((permission) => !currentSnapshot.permissions.includes(permission));
    await writeRoleHistory(env, result.actor, body.id, "role.update", currentSnapshot, nextSnapshot);
    await writeAudit(
      env,
      result.actor,
      "role.update",
      body.id,
      [
        currentSnapshot.name !== details.name ? `Name: ${currentSnapshot.name} → ${details.name}` : "",
        added.length ? `Granted: ${added.join(", ")}` : "",
        removed.length ? `Removed: ${removed.join(", ")}` : "",
      ].filter(Boolean).join("; ") || "Updated role profile.",
    );
    return jsonResponse({ role: { id: body.id, ...details }, message: "Role updated." });
  } catch (error) {
    console.error(`Could not update CMS role ${body.id}.`, error);
    return jsonResponse({ message: "Could not update this role. Role names must be unique." }, 500);
  }
};

export const onRequestDelete: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await requirePermission(request, env, "admins");
  if (result.response || !result.actor) return result.response!;
  let body: { kind?: unknown; id?: unknown; email?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ message: "Expected a JSON delete request." }, 400);
  }

  if (body.kind === "admin" && typeof body.email === "string") {
    const email = body.email.trim().toLowerCase();
    if (email === result.actor.email) {
      return jsonResponse({ message: "You cannot remove your own administrator access." }, 403);
    }
    try {
      const target = await env.DB.prepare(
        "SELECT role_id, is_superadmin FROM cms_admins WHERE email = ?",
      )
        .bind(email)
        .first<{ role_id: string; is_superadmin: number }>();
      if (!target) return jsonResponse({ message: "Administrator not found." }, 404);
      if (target.is_superadmin === 1) {
        return jsonResponse({ message: "Super admins cannot be removed here." }, 403);
      }
      const role = await readRole(env, target.role_id);
      if (!role || !canGrant(result.actor, parseRole(role).permissions)) {
        return jsonResponse({ message: "You cannot remove an administrator with permissions you do not have." }, 403);
      }
      const removed = await env.DB.prepare(
        "DELETE FROM cms_admins WHERE email = ? AND role_id = ? AND is_superadmin = 0",
      )
        .bind(email, target.role_id)
        .run();
      if (!removed.meta.changes) {
        return jsonResponse({ message: "Administrator changed before removal. Reload and try again." }, 409);
      }
      await writeRoleHistory(env, result.actor, target.role_id, "admin.remove", { roleId: target.role_id }, null, email);
      await writeAudit(env, result.actor, "admin.remove", email);
      return jsonResponse({ message: "Administrator removed." });
    } catch (error) {
      console.error(`Could not remove CMS administrator ${email}.`, error);
      return jsonResponse({ message: "Could not remove this administrator." }, 500);
    }
  }

  if (body.kind !== "role" || typeof body.id !== "string" || body.id === "superadmin") {
    return jsonResponse({ message: "Choose a deletable role." }, 400);
  }
  try {
    const role = await readRole(env, body.id);
    if (!role) return jsonResponse({ message: "Role not found." }, 404);
    if (!canGrant(result.actor, parseRole(role).permissions)) {
      return jsonResponse({ message: "You cannot delete a role with permissions you do not have." }, 403);
    }
    const assigned = await env.DB.prepare(
      "SELECT COUNT(*) AS count FROM cms_admins WHERE role_id = ?",
    )
      .bind(body.id)
      .first<{ count: number }>();
    if (assigned?.count) {
      return jsonResponse({ message: "Reassign administrators before deleting this role." }, 409);
    }
    const deleted = await env.DB.prepare("DELETE FROM cms_roles WHERE id = ?")
      .bind(body.id)
      .run();
    if (!deleted.meta.changes) return jsonResponse({ message: "Role not found." }, 404);
    await writeRoleHistory(env, result.actor, body.id, "role.remove", parseRole(role), null);
    await writeAudit(env, result.actor, "role.remove", body.id, `Removed role ${role.name}.`);
    return jsonResponse({ message: "Role deleted." });
  } catch (error) {
    console.error(`Could not remove CMS role ${body.id}.`, error);
    return jsonResponse({ message: "Could not delete this role." }, 500);
  }
};
