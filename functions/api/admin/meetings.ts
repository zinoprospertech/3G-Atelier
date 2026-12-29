import {
  isSameOrigin,
  jsonResponse,
  notifyCmsUsers,
  requirePermission,
  writeAudit,
  type CmsEnv,
} from "../../lib/cms";

type MeetingInput = {
  title?: unknown;
  meetingDate?: unknown;
  attendees?: unknown;
  agenda?: unknown;
  notes?: unknown;
};

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 10) return false;
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

async function validateMeeting(env: CmsEnv, body: MeetingInput) {
  if (
    typeof body.title !== "string" ||
    !body.title.trim() ||
    body.title.trim().length > 120 ||
    !validDate(body.meetingDate) ||
    !Array.isArray(body.attendees) ||
    body.attendees.length > 50 ||
    body.attendees.some((attendee) => typeof attendee !== "string") ||
    typeof body.agenda !== "string" ||
    body.agenda.length > 3000 ||
    typeof body.notes !== "string" ||
    body.notes.length > 8000
  ) return undefined;

  const attendees = [...new Set((body.attendees as string[]).map((email) => email.trim().toLowerCase()))];
  if (attendees.some((email) => email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return undefined;
  }
  if (attendees.length) {
    const accounts = await env.DB.prepare(
      `SELECT admins.email, admins.is_superadmin, roles.permissions
       FROM cms_admins AS admins JOIN cms_roles AS roles ON roles.id = admins.role_id`,
    ).all<{ email: string; is_superadmin: number; permissions: string }>();
    const eligible = new Set(accounts.results.flatMap((account) => {
      if (account.is_superadmin === 1) return [account.email.toLowerCase()];
      try {
        const permissions: unknown = JSON.parse(account.permissions);
        return Array.isArray(permissions) && permissions.includes("team_meetings")
          ? [account.email.toLowerCase()]
          : [];
      } catch (error) {
        console.error(`Could not read meeting permissions for ${account.email}.`, error);
        throw new Error("Meeting permissions could not be read.");
      }
    }));
    if (attendees.some((email) => !eligible.has(email))) return undefined;
  }
  return {
    title: body.title.trim(),
    meetingDate: body.meetingDate,
    attendees,
    agenda: body.agenda.trim(),
    notes: body.notes.trim(),
  };
}

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await requirePermission(request, env, "team_meetings");
  if (result.response || !result.actor) return result.response!;
  try {
    const [meetings, tasks, accounts] = await Promise.all([
      env.DB.prepare(
        `SELECT id, title, meeting_date, attendees, agenda, notes, created_by, created_at, updated_at
         FROM cms_meetings ORDER BY meeting_date DESC, updated_at DESC LIMIT 50`,
      ).all<{
        id: string;
        title: string;
        meeting_date: string;
        attendees: string;
        agenda: string;
        notes: string;
        created_by: string;
        created_at: string;
        updated_at: string;
      }>(),
      env.DB.prepare(
        `SELECT id, meeting_id, title, status, assignee_email, due_date
         FROM cms_tasks WHERE meeting_id IS NOT NULL
         ORDER BY created_at DESC LIMIT 200`,
      ).all<{
        id: string;
        meeting_id: string;
        title: string;
        status: string;
        assignee_email: string | null;
        due_date: string;
      }>(),
      env.DB.prepare(
        `SELECT admins.email, admins.display_name, admins.job_title,
                admins.is_superadmin, roles.permissions
         FROM cms_admins AS admins JOIN cms_roles AS roles ON roles.id = admins.role_id
         ORDER BY CASE WHEN admins.display_name = '' THEN admins.email ELSE admins.display_name END`,
      ).all<{
        email: string;
        display_name: string;
        job_title: string;
        is_superadmin: number;
        permissions: string;
      }>(),
    ]);
    const tasksByMeeting = new Map<string, typeof tasks.results>();
    for (const task of tasks.results) {
      const current = tasksByMeeting.get(task.meeting_id) ?? [];
      current.push(task);
      tasksByMeeting.set(task.meeting_id, current);
    }
    return jsonResponse({
      members: accounts.results.flatMap((account) => {
        if (account.is_superadmin === 1) {
          return [{ email: account.email, displayName: account.display_name, jobTitle: account.job_title }];
        }
        try {
          const permissions: unknown = JSON.parse(account.permissions);
          return Array.isArray(permissions) && permissions.includes("team_meetings")
            ? [{ email: account.email, displayName: account.display_name, jobTitle: account.job_title }]
            : [];
        } catch (error) {
          console.error(`Could not read meeting permissions for ${account.email}.`, error);
          throw new Error("Meeting permissions could not be read.");
        }
      }),
      meetings: meetings.results.map((meeting) => {
        let attendees: unknown;
        try {
          attendees = JSON.parse(meeting.attendees);
        } catch (error) {
          console.error(`Meeting ${meeting.id} has invalid attendee data.`, error);
          throw new Error("Meeting attendee data is invalid.");
        }
        if (!Array.isArray(attendees) || !attendees.every((email) => typeof email === "string")) {
          throw new Error(`Meeting ${meeting.id} has invalid attendee data.`);
        }
        return {
          id: meeting.id,
          title: meeting.title,
          meetingDate: meeting.meeting_date,
          attendees,
          agenda: meeting.agenda,
          notes: meeting.notes,
          createdBy: meeting.created_by,
          createdAt: meeting.created_at,
          updatedAt: meeting.updated_at,
          tasks: tasksByMeeting.get(meeting.id) ?? [],
        };
      }),
    });
  } catch (error) {
    console.error("Could not load team meeting notes.", error);
    return jsonResponse({ message: "Could not load meeting notes." }, 500);
  }
};

async function readBody(request: Request): Promise<MeetingInput | Response> {
  try {
    return await request.json() as MeetingInput;
  } catch {
    return jsonResponse({ message: "Expected meeting details as JSON." }, 400);
  }
}

export const onRequestPost: PagesFunction<CmsEnv> = async ({ request, env }) => {
  if (!isSameOrigin(request)) return jsonResponse({ message: "Cross-origin meeting changes are not allowed." }, 403);
  const result = await requirePermission(request, env, "team_meetings");
  if (result.response || !result.actor) return result.response!;
  const body = await readBody(request);
  if (body instanceof Response) return body;
  try {
    const meeting = await validateMeeting(env, body);
    if (!meeting) return jsonResponse({ message: "Enter a title, valid date, meeting members, agenda, and notes." }, 400);
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO cms_meetings (id, title, meeting_date, attendees, agenda, notes, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      id,
      meeting.title,
      meeting.meetingDate,
      JSON.stringify(meeting.attendees),
      meeting.agenda,
      meeting.notes,
      result.actor.email,
    ).run();
    await notifyCmsUsers(
      env,
      result.actor.email,
      meeting.attendees,
      "Meeting notes shared",
      `${result.actor.displayName || result.actor.email} shared “${meeting.title}”.`,
      "/cms",
    );
    await writeAudit(env, result.actor, "meeting.create", id, meeting.title);
    return jsonResponse({ id, message: "Meeting notes saved." }, 201);
  } catch (error) {
    console.error("Could not save team meeting notes.", error);
    return jsonResponse({ message: "Could not save these meeting notes." }, 500);
  }
};

export const onRequestPut: PagesFunction<CmsEnv> = async ({ request, env }) => {
  if (!isSameOrigin(request)) return jsonResponse({ message: "Cross-origin meeting changes are not allowed." }, 403);
  const result = await requirePermission(request, env, "team_meetings");
  if (result.response || !result.actor) return result.response!;
  let body: MeetingInput & { id?: unknown };
  try {
    body = await request.json() as typeof body;
  } catch {
    return jsonResponse({ message: "Expected meeting details as JSON." }, 400);
  }
  if (typeof body.id !== "string") return jsonResponse({ message: "Choose a meeting to update." }, 400);
  try {
    const meeting = await validateMeeting(env, body);
    if (!meeting) return jsonResponse({ message: "Enter a title, valid date, meeting members, agenda, and notes." }, 400);
    const updated = await env.DB.prepare(
      `UPDATE cms_meetings SET title = ?, meeting_date = ?, attendees = ?, agenda = ?, notes = ?,
          updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
    ).bind(
      meeting.title,
      meeting.meetingDate,
      JSON.stringify(meeting.attendees),
      meeting.agenda,
      meeting.notes,
      body.id,
    ).run();
    if (!updated.meta.changes) return jsonResponse({ message: "Meeting not found." }, 404);
    await notifyCmsUsers(
      env,
      result.actor.email,
      meeting.attendees,
      "Meeting notes updated",
      `${result.actor.displayName || result.actor.email} updated “${meeting.title}”.`,
      "/cms",
    );
    await writeAudit(env, result.actor, "meeting.update", body.id, meeting.title);
    return jsonResponse({ message: "Meeting notes updated." });
  } catch (error) {
    console.error(`Could not update team meeting ${body.id}.`, error);
    return jsonResponse({ message: "Could not update these meeting notes." }, 500);
  }
};
