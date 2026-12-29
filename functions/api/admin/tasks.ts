import {
  jsonResponse,
  hasPermission,
  isSameOrigin,
  notifyCmsUsers,
  requirePermission,
  writeAudit,
  type CmsEnv,
} from "../../lib/cms";

type TaskStatus = "open" | "in_progress" | "done";
type TaskPriority = "low" | "normal" | "urgent";

type TaskRequest = {
  kind?: unknown;
  id?: unknown;
  taskId?: unknown;
  title?: unknown;
  description?: unknown;
  status?: unknown;
  priority?: unknown;
  assigneeEmail?: unknown;
  dueDate?: unknown;
  body?: unknown;
  meetingId?: unknown;
};

const statuses = new Set<TaskStatus>(["open", "in_progress", "done"]);
const priorities = new Set<TaskPriority>(["low", "normal", "urgent"]);

function validDueDate(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 10) return false;
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function validAssignee(env: CmsEnv, value: unknown) {
  if (value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const member = await env.DB.prepare("SELECT email FROM cms_admins WHERE email = ?")
    .bind(value.trim().toLowerCase())
    .first<{ email: string }>();
  return member?.email ?? undefined;
}

async function taskRecipients(env: CmsEnv, taskId: string, extra: string[] = []) {
  const [task, watchers] = await Promise.all([
    env.DB.prepare("SELECT assignee_email, created_by FROM cms_tasks WHERE id = ?")
      .bind(taskId).first<{ assignee_email: string | null; created_by: string }>(),
    env.DB.prepare("SELECT email FROM cms_task_watchers WHERE task_id = ?")
      .bind(taskId).all<{ email: string }>(),
  ]);
  return [
    ...(task ? [task.assignee_email, task.created_by].filter((email): email is string => !!email) : []),
    ...watchers.results.map(({ email }) => email),
    ...extra,
  ];
}

export const onRequestGet: PagesFunction<CmsEnv> = async ({ request, env }) => {
  const result = await requirePermission(request, env, "team_workspace");
  if (result.response || !result.actor) return result.response!;
  try {
    const [tasks, members] = await Promise.all([
      env.DB.prepare(
        `SELECT tasks.id, tasks.title, tasks.description, tasks.status, tasks.priority,
                tasks.assignee_email, COALESCE(assignee.display_name, '') AS assignee_name,
                tasks.created_by, tasks.due_date, tasks.created_at, tasks.updated_at,
                tasks.meeting_id, COALESCE(meetings.title, '') AS meeting_title
         FROM cms_tasks AS tasks
         LEFT JOIN cms_admins AS assignee ON assignee.email = tasks.assignee_email
         LEFT JOIN cms_meetings AS meetings ON meetings.id = tasks.meeting_id
         ORDER BY CASE tasks.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END,
                  tasks.updated_at DESC
         LIMIT 100`,
      ).all<{
        id: string;
        title: string;
        description: string;
        status: TaskStatus;
        priority: TaskPriority;
        assignee_email: string | null;
        assignee_name: string;
        created_by: string;
        due_date: string;
        created_at: string;
        updated_at: string;
        meeting_id: string | null;
        meeting_title: string;
      }>(),
      env.DB.prepare(
        `SELECT email, display_name, job_title, bio, avatar_url
         FROM cms_admins
         ORDER BY CASE WHEN display_name = '' THEN email ELSE display_name END`,
      ).all<{
        email: string;
        display_name: string;
        job_title: string;
        bio: string;
        avatar_url: string;
      }>(),
    ]);
    const taskIds = tasks.results.map(({ id }) => id);
    const [comments, watchers] = taskIds.length
      ? await Promise.all([
          env.DB.prepare(
          `SELECT id, task_id, author_email, body, created_at
           FROM cms_task_comments
           WHERE task_id IN (${taskIds.map(() => "?").join(",")})
             ORDER BY created_at DESC
             LIMIT 500`,
        )
          .bind(...taskIds)
          .all<{
            id: string;
            task_id: string;
            author_email: string;
            body: string;
            created_at: string;
          }>(),
          env.DB.prepare(
            `SELECT task_id, email FROM cms_task_watchers
             WHERE task_id IN (${taskIds.map(() => "?").join(",")})`,
          ).bind(...taskIds).all<{ task_id: string; email: string }>(),
        ])
      : [{ results: [] }, { results: [] }];
    const watcherMap = new Map<string, string[]>();
    for (const watcher of watchers.results) {
      const current = watcherMap.get(watcher.task_id) ?? [];
      current.push(watcher.email);
      watcherMap.set(watcher.task_id, current);
    }
    const commentsByTask = new Map<string, Array<{
      id: string;
      authorEmail: string;
      body: string;
      createdAt: string;
    }>>();
    for (const comment of comments.results) {
      const current = commentsByTask.get(comment.task_id) ?? [];
      current.push({
        id: comment.id,
        authorEmail: comment.author_email,
        body: comment.body,
        createdAt: comment.created_at,
      });
      commentsByTask.set(comment.task_id, current);
    }
    for (const current of commentsByTask.values()) current.reverse();
    return jsonResponse({
      tasks: tasks.results.map((task) => ({
        id: task.id,
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        assigneeEmail: task.assignee_email,
        assigneeName: task.assignee_name,
        createdBy: task.created_by,
        dueDate: task.due_date,
        createdAt: task.created_at,
        updatedAt: task.updated_at,
        meetingId: task.meeting_id,
        meetingTitle: task.meeting_title,
        watchers: watcherMap.get(task.id) ?? [],
        isWatching: (watcherMap.get(task.id) ?? []).includes(result.actor!.email),
        comments: commentsByTask.get(task.id) ?? [],
      })),
      members: members.results.map((member) => ({
        email: member.email,
        displayName: member.display_name,
        jobTitle: member.job_title,
        bio: member.bio,
        avatarUrl: member.avatar_url,
      })),
    });
  } catch (error) {
    console.error("Could not load the team workspace.", error);
    return jsonResponse({ message: "Could not load team tasks." }, 500);
  }
};

async function readRequest(request: Request): Promise<TaskRequest | Response> {
  try {
    return (await request.json()) as TaskRequest;
  } catch {
    return jsonResponse({ message: "Expected a JSON task update." }, 400);
  }
}

export const onRequestPost: PagesFunction<CmsEnv> = async ({ request, env }) => {
  if (!isSameOrigin(request)) return jsonResponse({ message: "Cross-origin team updates are not allowed." }, 403);
  const result = await requirePermission(request, env, "team_workspace");
  if (result.response || !result.actor) return result.response!;
  const body = await readRequest(request);
  if (body instanceof Response) return body;

  if (body.kind === "comment") {
    if (
      typeof body.taskId !== "string" ||
      typeof body.body !== "string" ||
      !body.body.trim() ||
      body.body.trim().length > 1000
    ) {
      return jsonResponse({ message: "Enter a comment of up to 1,000 characters." }, 400);
    }
    try {
      const task = await env.DB.prepare("SELECT id, title FROM cms_tasks WHERE id = ?")
        .bind(body.taskId)
        .first<{ id: string; title: string }>();
      if (!task) return jsonResponse({ message: "Task not found." }, 404);
      const id = crypto.randomUUID();
      await env.DB.prepare(
        "INSERT INTO cms_task_comments (id, task_id, author_email, body) VALUES (?, ?, ?, ?)",
      )
        .bind(id, task.id, result.actor.email, body.body.trim())
        .run();
      await env.DB.prepare(
        "UPDATE cms_tasks SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      )
        .bind(task.id)
        .run();
      await writeAudit(env, result.actor, "task.comment", task.id);
      const mentions = body.body.match(/(?:^|\s)@([^\s,;]+)/g)?.map((value) => value.trim().slice(1)) ?? [];
      await notifyCmsUsers(
        env,
        result.actor.email,
        await taskRecipients(env, task.id, mentions),
        "New task discussion",
        `${result.actor.displayName || result.actor.email} commented on “${task.title}”: ${body.body.trim().slice(0, 180)}`,
        "/cms",
      );
      return jsonResponse({ id, message: "Comment added." }, 201);
    } catch (error) {
      console.error(`Could not add a comment to task ${body.taskId}.`, error);
      return jsonResponse({ message: "Could not add this comment." }, 500);
    }
  }

  if (body.kind === "watch" || body.kind === "unwatch") {
    if (typeof body.taskId !== "string") return jsonResponse({ message: "Choose a task to follow." }, 400);
    try {
      const exists = await env.DB.prepare("SELECT id FROM cms_tasks WHERE id = ?")
        .bind(body.taskId).first<{ id: string }>();
      if (!exists) return jsonResponse({ message: "Task not found." }, 404);
      if (body.kind === "watch") {
        await env.DB.prepare(
          "INSERT OR IGNORE INTO cms_task_watchers (task_id, email) VALUES (?, ?)",
        ).bind(body.taskId, result.actor.email).run();
      } else {
        await env.DB.prepare(
          "DELETE FROM cms_task_watchers WHERE task_id = ? AND email = ?",
        ).bind(body.taskId, result.actor.email).run();
      }
      await writeAudit(env, result.actor, body.kind === "watch" ? "task.follow" : "task.unfollow", body.taskId);
      return jsonResponse({ message: body.kind === "watch" ? "You are following this task." : "You stopped following this task." });
    } catch (error) {
      console.error(`Could not update task following for ${body.taskId}.`, error);
      return jsonResponse({ message: "Could not update task following." }, 500);
    }
  }

  if (
    body.kind !== "task" ||
    typeof body.title !== "string" ||
    !body.title.trim() ||
    body.title.trim().length > 120 ||
    typeof body.description !== "string" ||
    body.description.length > 1200 ||
    !priorities.has(body.priority as TaskPriority) ||
    !validDueDate(body.dueDate)
  ) {
    return jsonResponse({ message: "Enter a task title, description, priority, and valid due date." }, 400);
  }
  try {
    const assigneeEmail = await validAssignee(env, body.assigneeEmail);
    if (assigneeEmail === undefined) return jsonResponse({ message: "Choose an active team member." }, 400);
    let meetingId: string | null = null;
    if (body.meetingId !== undefined && body.meetingId !== null && body.meetingId !== "") {
      if (typeof body.meetingId !== "string" || !hasPermission(result.actor, "team_meetings")) {
        return jsonResponse({ message: "You cannot attach tasks to a team meeting." }, 403);
      }
      const meeting = await env.DB.prepare("SELECT id FROM cms_meetings WHERE id = ?")
        .bind(body.meetingId).first<{ id: string }>();
      if (!meeting) return jsonResponse({ message: "Choose an existing team meeting." }, 400);
      meetingId = meeting.id;
    }
    const id = crypto.randomUUID();
    await env.DB.prepare(
      `INSERT INTO cms_tasks
       (id, title, description, status, priority, assignee_email, created_by, due_date, meeting_id)
       VALUES (?, ?, ?, 'open', ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        body.title.trim(),
        body.description.trim(),
        body.priority,
        assigneeEmail,
        result.actor.email,
        body.dueDate,
        meetingId,
      )
      .run();
    await writeAudit(env, result.actor, "task.create", id);
    if (assigneeEmail) {
      await notifyCmsUsers(
        env,
        result.actor.email,
        [assigneeEmail],
        "Task assigned to you",
        `${result.actor.displayName || result.actor.email} assigned you “${body.title.trim()}”.`,
        "/cms",
      );
    }
    return jsonResponse({ id, message: "Task created." }, 201);
  } catch (error) {
    console.error("Could not create a team task.", error);
    return jsonResponse({ message: "Could not create this task." }, 500);
  }
};

export const onRequestPut: PagesFunction<CmsEnv> = async ({ request, env }) => {
  if (!isSameOrigin(request)) return jsonResponse({ message: "Cross-origin team updates are not allowed." }, 403);
  const result = await requirePermission(request, env, "team_workspace");
  if (result.response || !result.actor) return result.response!;
  const body = await readRequest(request);
  if (body instanceof Response) return body;
  if (
    typeof body.id !== "string" ||
    typeof body.title !== "string" ||
    !body.title.trim() ||
    body.title.trim().length > 120 ||
    typeof body.description !== "string" ||
    body.description.length > 1200 ||
    !statuses.has(body.status as TaskStatus) ||
    !priorities.has(body.priority as TaskPriority) ||
    !validDueDate(body.dueDate)
  ) {
    return jsonResponse({ message: "Enter a valid task update." }, 400);
  }
  try {
    const previous = await env.DB.prepare(
      "SELECT assignee_email, status, title FROM cms_tasks WHERE id = ?",
    ).bind(body.id).first<{ assignee_email: string | null; status: TaskStatus; title: string }>();
    if (!previous) return jsonResponse({ message: "Task not found." }, 404);
    const assigneeEmail = await validAssignee(env, body.assigneeEmail);
    if (assigneeEmail === undefined) return jsonResponse({ message: "Choose an active team member." }, 400);
    const updated = await env.DB.prepare(
      `UPDATE cms_tasks
       SET title = ?, description = ?, status = ?, priority = ?, assignee_email = ?,
           due_date = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
    )
      .bind(
        body.title.trim(),
        body.description.trim(),
        body.status,
        body.priority,
        assigneeEmail,
        body.dueDate,
        body.id,
      )
      .run();
    if (!updated.meta.changes) return jsonResponse({ message: "Task not found." }, 404);
    await writeAudit(env, result.actor, "task.update", body.id);
    if (
      assigneeEmail !== previous.assignee_email ||
      body.status !== previous.status
    ) {
      await notifyCmsUsers(
        env,
        result.actor.email,
        await taskRecipients(env, body.id, [previous.assignee_email ?? "", assigneeEmail ?? ""]),
        "Team task updated",
        `“${body.title.trim()}” was updated by ${result.actor.displayName || result.actor.email}.`,
        "/cms",
      );
    }
    return jsonResponse({ message: "Task updated." });
  } catch (error) {
    console.error(`Could not update team task ${body.id}.`, error);
    return jsonResponse({ message: "Could not update this task." }, 500);
  }
};
