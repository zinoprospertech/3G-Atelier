import { useCallback, useEffect, useState } from "react";

type Revision = {
  id: string;
  section: string;
  data: unknown;
  status: "draft" | "pending" | "published" | "rejected";
  createdBy: string;
  createdAt: string;
  submittedAt: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string;
};

type HistoryEntry = {
  id: number;
  section: string;
  publishedBy: string;
  publishedAt: string;
};

type WorkflowData = { revisions: Revision[]; history: HistoryEntry[] };

async function workflowRequest<T>(init?: RequestInit): Promise<T> {
  const response = await fetch("/api/admin/content-workflow", {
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
    throw new Error(`Content workflow failed with HTTP ${response.status}.`);
  }
  if (!response.ok) throw new Error(result.message || `Content workflow failed with HTTP ${response.status}.`);
  return result;
}

function readableDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export function ContentDraftsPanel({
  section,
  refreshToken,
  onResume,
  onRestore,
}: {
  section: string;
  refreshToken: number;
  onResume: (revision: Revision) => void;
  onRestore: (id: number) => void;
}) {
  const [data, setData] = useState<WorkflowData>();
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const result = await workflowRequest<WorkflowData>();
    setData(result);
  }, []);

  useEffect(() => {
    let active = true;
    void workflowRequest<WorkflowData>()
      .then((result) => {
        if (active) {
          setData(result);
          setError("");
        }
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load content drafts.");
      });
    return () => {
      active = false;
    };
  }, [refreshToken]);

  async function restore(id: number) {
    setError("");
    try {
      await onRestore(id);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not restore this revision.");
    }
  }

  const drafts = data?.revisions.filter(
    (revision) => revision.section === section && ["draft", "rejected", "pending"].includes(revision.status),
  ) ?? [];
  const history = data?.history.filter((entry) => entry.section === section) ?? [];

  return (
    <section className="cms-card cms-content-workflow">
      <div>
        <p className="cms-eyebrow">DRAFTS & HISTORY</p>
        <h3>Work safely before publishing</h3>
        <p>Drafts stay private to you until submitted. A different authorized teammate must review and publish them.</p>
      </div>
      {error && <p className="cms-error" role="alert">{error}</p>}
      <div className="cms-revision-columns">
        <div>
          <h4>Your drafts and requests</h4>
          {drafts.length ? drafts.map((revision) => (
            <article className="cms-revision-row" key={revision.id}>
              <span className={`cms-status-pill ${revision.status === "pending" ? "draft" : revision.status === "rejected" ? "rejected" : "published"}`}>
                {revision.status === "pending" ? "Awaiting review" : revision.status === "rejected" ? "Returned" : "Draft"}
              </span>
              <span>{readableDate(revision.createdAt)}</span>
              {revision.reviewNote && <p>{revision.reviewNote}</p>}
              {revision.status !== "pending" && (
                <button type="button" className="cms-text-button" onClick={() => onResume(revision)}>
                  Continue this draft
                </button>
              )}
            </article>
          )) : <p className="cms-empty-state">No saved drafts for this section.</p>}
        </div>
        <div>
          <h4>Published revisions</h4>
          {history.length ? history.slice(0, 10).map((entry) => (
            <article className="cms-revision-row" key={entry.id}>
              <span>{readableDate(entry.publishedAt)}</span>
              <small>Published by {entry.publishedBy}</small>
              <button type="button" className="cms-text-button" onClick={() => void restore(entry.id)}>
                Restore as a new draft
              </button>
            </article>
          )) : <p className="cms-empty-state">Published history will appear after content is approved.</p>}
        </div>
      </div>
    </section>
  );
}

export function ContentReviewPanel({ actorEmail }: { actorEmail: string }) {
  const [data, setData] = useState<WorkflowData>();
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    const result = await workflowRequest<WorkflowData>();
    setData(result);
  }, []);

  useEffect(() => {
    void load().catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : "Could not load content review requests.");
    });
  }, [load]);

  async function decide(revision: Revision, decision: "approve" | "reject") {
    setBusyId(revision.id);
    setError("");
    setMessage("");
    try {
      await workflowRequest<{ message: string }>({
        method: "POST",
        body: JSON.stringify({
          action: "review",
          id: revision.id,
          value: decision,
          note: notes[revision.id] ?? "",
        }),
      });
      await load();
      setMessage(decision === "approve" ? "Content approved and published." : "Draft returned to its author.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not complete this review.");
    } finally {
      setBusyId("");
    }
  }

  const pending = data?.revisions.filter(
    (revision) => revision.status === "pending" && revision.createdBy !== actorEmail,
  ) ?? [];

  return (
    <section className="cms-content-reviews">
      <div className="cms-workspace-intro">
        <div>
          <p className="cms-eyebrow">CONTENT GOVERNANCE</p>
          <h2>Review before publishing</h2>
          <p>Review the saved snapshot. Approving publishes it to the public site; returning it keeps the live page unchanged.</p>
        </div>
        <span>{pending.length} awaiting review</span>
      </div>
      {error && <p className="cms-error" role="alert">{error}</p>}
      {message && <p className="cms-status-message" role="status">{message}</p>}
      {pending.length ? pending.map((revision) => (
        <article className="cms-card cms-review-request" key={revision.id}>
          <div className="cms-review-request-header">
            <div>
              <p className="cms-eyebrow">{revision.section.replace(/[A-Z]/g, (letter) => ` ${letter}`).toUpperCase()}</p>
              <h3>Submitted by {revision.createdBy}</h3>
              <small>{revision.submittedAt ? readableDate(revision.submittedAt) : readableDate(revision.createdAt)}</small>
            </div>
          </div>
          <details className="cms-review-payload">
            <summary>Inspect the exact content snapshot</summary>
            <pre>{JSON.stringify(revision.data, null, 2)}</pre>
          </details>
          <label className="cms-field-label">
            Review note (optional)
            <textarea
              className="cms-input"
              value={notes[revision.id] ?? ""}
              onChange={(event) => setNotes((current) => ({ ...current, [revision.id]: event.target.value }))}
              maxLength={500}
              rows={2}
              placeholder="Explain any changes needed if returning this draft."
            />
          </label>
          <div className="cms-inline-actions">
            <button type="button" className="cms-primary-button" disabled={busyId === revision.id} onClick={() => void decide(revision, "approve")}>
              {busyId === revision.id ? "Saving…" : "Approve and publish"}
            </button>
            <button type="button" className="cms-secondary-button" disabled={busyId === revision.id} onClick={() => void decide(revision, "reject")}>
              Return to author
            </button>
          </div>
        </article>
      )) : data ? (
        <p className="cms-empty-state">No content is waiting for review.</p>
      ) : !error ? (
        <p className="cms-empty-state">Loading review queue…</p>
      ) : null}
    </section>
  );
}
