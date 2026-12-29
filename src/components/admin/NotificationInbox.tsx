import { useCallback, useEffect, useState } from "react";
import { Bell, Check } from "lucide-react";

type CmsNotification = {
  id: string;
  actor: string;
  title: string;
  body: string;
  createdAt: string;
  readAt: string | null;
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
  if (!response.ok) throw new Error(result.message || `Notifications failed with HTTP ${response.status}.`);
  return result;
}

function formatTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export default function NotificationInbox() {
  const [notifications, setNotifications] = useState<CmsNotification[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const result = await request<{ notifications: CmsNotification[] }>("/api/admin/notifications");
    setNotifications(result.notifications);
  }, []);

  useEffect(() => {
    void load().catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : "Could not load notifications.");
    });
  }, [load]);

  async function markRead(id: string) {
    setError("");
    try {
      await request("/api/admin/notifications", {
        method: "PUT",
        body: JSON.stringify({ id }),
      });
      setNotifications((items) => items.map((item) => item.id === id ? { ...item, readAt: new Date().toISOString() } : item));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update this notification.");
    }
  }

  async function markAllRead() {
    setError("");
    try {
      await request("/api/admin/notifications", {
        method: "PUT",
        body: JSON.stringify({ all: true }),
      });
      setNotifications((items) => items.map((item) => ({ ...item, readAt: item.readAt ?? new Date().toISOString() })));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update notifications.");
    }
  }

  const unreadCount = notifications.filter((item) => !item.readAt).length;

  return (
    <details className="cms-notification-menu">
      <summary aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}>
        <Bell size={17} />
        {unreadCount > 0 && <span>{unreadCount > 99 ? "99+" : unreadCount}</span>}
      </summary>
      <section className="cms-notification-popover" aria-label="Your notifications">
        <header>
          <div><h2>Notifications</h2><p>{unreadCount} unread</p></div>
          {unreadCount > 0 && <button type="button" className="cms-text-button" onClick={() => void markAllRead()}>Mark all read</button>}
        </header>
        {error && <p className="cms-error" role="alert">{error}</p>}
        {notifications.length ? notifications.map((item) => (
          <article className={`cms-notification-item${item.readAt ? " read" : ""}`} key={item.id}>
            <div><strong>{item.title}</strong><p>{item.body}</p><small>{item.actor} · {formatTime(item.createdAt)}</small></div>
            {!item.readAt && (
              <button type="button" className="cms-icon-button light" aria-label="Mark as read" onClick={() => void markRead(item.id)}>
                <Check size={16} />
              </button>
            )}
          </article>
        )) : <p className="cms-empty-state">You have no notifications yet.</p>}
      </section>
    </details>
  );
}
