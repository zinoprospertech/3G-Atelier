import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CalendarDays, ClipboardList, Plus, Save } from "lucide-react";
import type { CmsSession } from "../../cms";

type Member = { email: string; displayName: string; jobTitle: string };
type ActionTask = {
  id: string;
  title: string;
  status: string;
  assignee_email: string | null;
  due_date: string;
};
type Meeting = {
  id: string;
  title: string;
  meetingDate: string;
  attendees: string[];
  agenda: string;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  tasks: ActionTask[];
};
type MeetingDraft = Omit<Meeting, "id" | "createdBy" | "createdAt" | "updatedAt" | "tasks"> & { id?: string };
type TaskDraft = { title: string; assigneeEmail: string; dueDate: string };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      ...init?.headers,
    },
  });
  let result: T & { message?: string };
  try {
    result = await response.json() as T & { message?: string };
  } catch {
    throw new Error(`Team request failed with HTTP ${response.status}.`);
  }
  if (!response.ok) throw new Error(result.message || `Team request failed with HTTP ${response.status}.`);
  return result;
}

function blankDraft(): MeetingDraft {
  return { title: "", meetingDate: "", attendees: [], agenda: "", notes: "" };
}

export default function TeamMeetings({ session }: { session: CmsSession }) {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [draft, setDraft] = useState<MeetingDraft>(blankDraft);
  const [actionDrafts, setActionDrafts] = useState<Record<string, TaskDraft>>({});
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const result = await request<{ meetings: Meeting[]; members: Member[] }>("/api/admin/meetings");
    setMeetings(result.meetings);
    setMembers(result.members);
  }, []);

  useEffect(() => {
    void load().catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : "Could not load team meetings.");
    });
  }, [load]);

  function updateDraft(key: keyof MeetingDraft, value: string | string[]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  function toggleAttendee(email: string) {
    setDraft((current) => ({
      ...current,
      attendees: current.attendees.includes(email)
        ? current.attendees.filter((entry) => entry !== email)
        : [...current.attendees, email],
    }));
  }

  async function saveMeeting(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { id, ...value } = draft;
      const result = await request<{ message: string }>("/api/admin/meetings", {
        method: id ? "PUT" : "POST",
        body: JSON.stringify({ ...value, id }),
      });
      setDraft(blankDraft());
      await load();
      setMessage(result.message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save meeting notes.");
    } finally {
      setBusy(false);
    }
  }

  async function addAction(event: FormEvent<HTMLFormElement>, meeting: Meeting) {
    event.preventDefault();
    const value = actionDrafts[meeting.id] ?? { title: "", assigneeEmail: "", dueDate: "" };
    if (!value.title.trim()) return;
    setBusyId(meeting.id);
    setError("");
    setMessage("");
    try {
      await request("/api/admin/tasks", {
        method: "POST",
        body: JSON.stringify({
          kind: "task",
          title: value.title,
          description: `Action from meeting: ${meeting.title}`,
          priority: "normal",
          assigneeEmail: value.assigneeEmail,
          dueDate: value.dueDate,
          meetingId: meeting.id,
        }),
      });
      setActionDrafts((current) => ({ ...current, [meeting.id]: { title: "", assigneeEmail: "", dueDate: "" } }));
      await load();
      setMessage("Meeting action added to the shared task board.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not add this meeting action.");
    } finally {
      setBusyId("");
    }
  }

  function editMeeting(meeting: Meeting) {
    setDraft({
      id: meeting.id,
      title: meeting.title,
      meetingDate: meeting.meetingDate,
      attendees: meeting.attendees,
      agenda: meeting.agenda,
      notes: meeting.notes,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <section className="cms-team-meetings">
      <div className="cms-workspace-intro">
        <div>
          <p className="cms-eyebrow">TEAM COLLABORATION</p>
          <h2>Meetings and decisions</h2>
          <p>Keep agendas and notes together; turn decisions into assigned tasks that appear on the team board.</p>
        </div>
        <span>{meetings.length} saved meeting{meetings.length === 1 ? "" : "s"}</span>
      </div>
      {error && <p className="cms-error" role="alert">{error}</p>}
      {message && <p className="cms-status-message" role="status">{message}</p>}

      <form className="cms-card cms-meeting-form" onSubmit={(event) => void saveMeeting(event)}>
        <h3>{draft.id ? "Edit meeting notes" : "Record a meeting"}</h3>
        <div className="cms-form-grid">
          <label className="cms-field-label">
            Meeting title
            <input className="cms-input" value={draft.title} onChange={(event) => updateDraft("title", event.target.value)} maxLength={120} required />
          </label>
          <label className="cms-field-label">
            Date
            <input className="cms-input" type="date" value={draft.meetingDate} onChange={(event) => updateDraft("meetingDate", event.target.value)} required />
          </label>
          <fieldset className="cms-meeting-attendees cms-field-wide">
            <legend>Invite teammates</legend>
            <div>
              {members.map((member) => (
                <label key={member.email}>
                  <input type="checkbox" checked={draft.attendees.includes(member.email)} onChange={() => toggleAttendee(member.email)} />
                  <span>{member.displayName || member.email}{member.jobTitle ? ` · ${member.jobTitle}` : ""}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="cms-field-label">
            Agenda
            <textarea className="cms-input" value={draft.agenda} onChange={(event) => updateDraft("agenda", event.target.value)} maxLength={3000} rows={3} />
          </label>
          <label className="cms-field-label">
            Meeting notes and decisions
            <textarea className="cms-input" value={draft.notes} onChange={(event) => updateDraft("notes", event.target.value)} maxLength={8000} rows={5} />
          </label>
        </div>
        <div className="cms-inline-actions">
          <button className="cms-primary-button" disabled={busy}>{busy ? "Saving…" : <><Save size={16} />{draft.id ? "Update notes" : "Save notes"}</>}</button>
          {draft.id && <button type="button" className="cms-text-button" onClick={() => setDraft(blankDraft())}>Cancel edit</button>}
        </div>
      </form>

      <div className="cms-meeting-list">
        {meetings.length ? meetings.map((meeting) => {
          const taskDraft = actionDrafts[meeting.id] ?? { title: "", assigneeEmail: "", dueDate: "" };
          return (
            <article className="cms-card cms-meeting-card" key={meeting.id}>
              <header>
                <div>
                  <p className="cms-eyebrow"><CalendarDays size={13} /> {meeting.meetingDate}</p>
                  <h3>{meeting.title}</h3>
                  <small>Recorded by {meeting.createdBy}</small>
                </div>
                <button type="button" className="cms-text-button" onClick={() => editMeeting(meeting)}>Edit notes</button>
              </header>
              <p><strong>Attendees:</strong> {meeting.attendees.map((email) => members.find((member) => member.email === email)?.displayName || email).join(", ") || "No attendees selected"}</p>
              {meeting.agenda && <section><h4>Agenda</h4><p>{meeting.agenda}</p></section>}
              {meeting.notes && <section><h4>Notes and decisions</h4><p>{meeting.notes}</p></section>}
              <section className="cms-meeting-actions">
                <h4><ClipboardList size={15} /> Action items ({meeting.tasks.length})</h4>
                {meeting.tasks.length > 0 && (
                  <ul>{meeting.tasks.map((task) => (
                    <li key={task.id}>
                      <strong>{task.title}</strong>
                      <span>{task.status.replace("_", " ")} · {members.find((member) => member.email === task.assignee_email)?.displayName || task.assignee_email || "Unassigned"}{task.due_date ? ` · Due ${task.due_date}` : ""}</span>
                    </li>
                  ))}</ul>
                )}
                <form onSubmit={(event) => void addAction(event, meeting)}>
                  <input className="cms-input" aria-label="Action item" placeholder="Action item" value={taskDraft.title} onChange={(event) => setActionDrafts((current) => ({ ...current, [meeting.id]: { ...taskDraft, title: event.target.value } }))} maxLength={120} required />
                  <select className="cms-input" aria-label="Assign action to" value={taskDraft.assigneeEmail} onChange={(event) => setActionDrafts((current) => ({ ...current, [meeting.id]: { ...taskDraft, assigneeEmail: event.target.value } }))}>
                    <option value="">Unassigned</option>
                    {members.map((member) => <option key={member.email} value={member.email}>{member.displayName || member.email}</option>)}
                  </select>
                  <input className="cms-input" aria-label="Action due date" type="date" value={taskDraft.dueDate} onChange={(event) => setActionDrafts((current) => ({ ...current, [meeting.id]: { ...taskDraft, dueDate: event.target.value } }))} />
                  <button className="cms-secondary-button" disabled={busyId === meeting.id}><Plus size={15} />{busyId === meeting.id ? "Adding…" : "Add action"}</button>
                </form>
              </section>
            </article>
          );
        }) : <p className="cms-empty-state">No meeting notes yet. Record a meeting above to capture decisions and actions.</p>}
      </div>
      <p className="cms-meeting-current-user">Signed in as {session.displayName || session.email}.</p>
    </section>
  );
}
