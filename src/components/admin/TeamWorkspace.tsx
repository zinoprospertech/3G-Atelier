import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CalendarDays, MessageSquare, Plus } from "lucide-react";

type TaskStatus = "open" | "in_progress" | "done";
type TaskPriority = "low" | "normal" | "urgent";
type TeamMember = { email: string; displayName: string; jobTitle: string };
type TaskComment = { id: string; authorEmail: string; body: string; createdAt: string };
type TeamTask = {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeEmail: string | null;
  assigneeName: string;
  createdBy: string;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
  comments: TaskComment[];
};
type TaskDraft = {
  title: string;
  description: string;
  priority: TaskPriority;
  assigneeEmail: string;
  dueDate: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      ...init?.headers,
    },
  });
  const result = await response.json() as T & { message?: string };
  if (!response.ok) {
    throw new Error(result.message || `Team request failed with HTTP ${response.status}.`);
  }
  return result;
}

const taskStatuses: Array<{ id: TaskStatus; label: string }> = [
  { id: "open", label: "To do" },
  { id: "in_progress", label: "In progress" },
  { id: "done", label: "Done" },
];

function memberLabel(member: TeamMember) {
  return member.displayName ? `${member.displayName} (${member.email})` : member.email;
}

export default function TeamWorkspace() {
  const [tasks, setTasks] = useState<TeamTask[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [draft, setDraft] = useState<TaskDraft>({
    title: "",
    description: "",
    priority: "normal",
    assigneeEmail: "",
    dueDate: "",
  });
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const result = await request<{ tasks: TeamTask[]; members: TeamMember[] }>("/api/admin/tasks");
    setTasks(result.tasks);
    setMembers(result.members);
  }, []);

  useEffect(() => {
    void load().catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : "Could not load team tasks.");
    });
  }, [load]);

  async function createTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request("/api/admin/tasks", {
        method: "POST",
        body: JSON.stringify({ kind: "task", ...draft }),
      });
      setDraft({ title: "", description: "", priority: "normal", assigneeEmail: "", dueDate: "" });
      await load();
      setMessage("Task added to the shared workspace.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not create this task.");
    } finally {
      setBusy(false);
    }
  }

  async function updateTask(task: TeamTask, patch: Partial<TeamTask>) {
    setBusyId(task.id);
    setError("");
    setMessage("");
    try {
      await request("/api/admin/tasks", {
        method: "PUT",
        body: JSON.stringify({
          id: task.id,
          title: patch.title ?? task.title,
          description: patch.description ?? task.description,
          status: patch.status ?? task.status,
          priority: patch.priority ?? task.priority,
          assigneeEmail: patch.assigneeEmail === undefined ? task.assigneeEmail : patch.assigneeEmail,
          dueDate: patch.dueDate ?? task.dueDate,
        }),
      });
      await load();
      setMessage("Task updated.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this task.");
    } finally {
      setBusyId("");
    }
  }

  async function addComment(event: FormEvent<HTMLFormElement>, task: TeamTask) {
    event.preventDefault();
    const body = (comments[task.id] ?? "").trim();
    if (!body) return;
    setBusyId(task.id);
    setError("");
    setMessage("");
    try {
      await request("/api/admin/tasks", {
        method: "POST",
        body: JSON.stringify({ kind: "comment", taskId: task.id, body }),
      });
      setComments((current) => ({ ...current, [task.id]: "" }));
      await load();
      setMessage("Comment added to the team discussion.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not add this comment.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <section className="cms-team-workspace">
      <div className="cms-workspace-intro">
        <div>
          <p className="cms-eyebrow">SHARED WORK</p>
          <h2>Team tasks and discussion</h2>
          <p>Assign follow-ups, track progress, and keep decisions together with each task.</p>
        </div>
        <span>{tasks.length} active and completed tasks</span>
      </div>

      <form className="cms-card cms-task-create" onSubmit={(event) => void createTask(event)}>
        <h3><Plus size={18} /> Add a shared task</h3>
        <div className="cms-form-grid">
          <label className="cms-field-label">
            Task
            <input className="cms-input" value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} maxLength={120} required />
          </label>
          <label className="cms-field-label">
            Assign to
            <select className="cms-input" value={draft.assigneeEmail} onChange={(event) => setDraft({ ...draft, assigneeEmail: event.target.value })}>
              <option value="">Unassigned</option>
              {members.map((member) => <option key={member.email} value={member.email}>{memberLabel(member)}</option>)}
            </select>
          </label>
          <label className="cms-field-label">
            Priority
            <select className="cms-input" value={draft.priority} onChange={(event) => setDraft({ ...draft, priority: event.target.value as TaskPriority })}>
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="urgent">Urgent</option>
            </select>
          </label>
          <label className="cms-field-label">
            Due date
            <input className="cms-input" type="date" value={draft.dueDate} onChange={(event) => setDraft({ ...draft, dueDate: event.target.value })} />
          </label>
          <label className="cms-field-label cms-field-wide">
            Details
            <textarea className="cms-input" value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} maxLength={1200} rows={2} />
          </label>
        </div>
        <button className="cms-primary-button" disabled={busy}>{busy ? "Adding…" : "Add task"}</button>
      </form>

      {error && <p className="cms-error" role="alert">{error}</p>}
      {message && <p className="cms-status-message" role="status">{message}</p>}

      <div className="cms-task-board">
        {taskStatuses.map((status) => {
          const columnTasks = tasks.filter((task) => task.status === status.id);
          return (
            <section className="cms-task-column" key={status.id}>
              <header><h3>{status.label}</h3><span>{columnTasks.length}</span></header>
              {columnTasks.length ? columnTasks.map((task) => (
                <article className="cms-task-card" key={task.id}>
                  <div className="cms-task-card-heading">
                    <h4>{task.title}</h4>
                    <span className={`cms-task-priority ${task.priority}`}>{task.priority}</span>
                  </div>
                  {task.description && <p>{task.description}</p>}
                  <label className="cms-field-label">
                    Progress
                    <select
                      className="cms-input"
                      value={task.status}
                      disabled={busyId === task.id}
                      onChange={(event) => void updateTask(task, { status: event.target.value as TaskStatus })}
                    >
                      {taskStatuses.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                    </select>
                  </label>
                  <label className="cms-field-label">
                    Owner
                    <select
                      className="cms-input"
                      value={task.assigneeEmail ?? ""}
                      disabled={busyId === task.id}
                      onChange={(event) => void updateTask(task, { assigneeEmail: event.target.value || null })}
                    >
                      <option value="">Unassigned</option>
                      {members.map((member) => <option key={member.email} value={member.email}>{memberLabel(member)}</option>)}
                    </select>
                  </label>
                  {task.dueDate && <p className="cms-task-due"><CalendarDays size={14} /> Due {task.dueDate}</p>}
                  <p className="cms-task-creator">Created by {task.createdBy}</p>
                  <div className="cms-task-comments">
                    <h5><MessageSquare size={14} /> Discussion ({task.comments.length})</h5>
                    {task.comments.map((comment) => (
                      <div className="cms-task-comment" key={comment.id}>
                        <strong>{comment.authorEmail}</strong><p>{comment.body}</p>
                      </div>
                    ))}
                    <form onSubmit={(event) => void addComment(event, task)}>
                      <label className="cms-field-label">
                        Add a comment
                        <textarea
                          className="cms-input"
                          value={comments[task.id] ?? ""}
                          onChange={(event) => setComments((current) => ({ ...current, [task.id]: event.target.value }))}
                          maxLength={1000}
                          rows={2}
                        />
                      </label>
                      <button className="cms-text-button" disabled={busyId === task.id || !(comments[task.id] ?? "").trim()}>
                        Post comment
                      </button>
                    </form>
                  </div>
                </article>
              )) : <p className="cms-empty-state">No tasks here.</p>}
            </section>
          );
        })}
      </div>
    </section>
  );
}
