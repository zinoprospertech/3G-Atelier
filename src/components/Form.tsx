import { useEffect, useRef, useState, type FormEvent } from "react";
import { forms } from "../schema";
import { useContent } from "../data/content-context";
import type { FormKey } from "../cms";
import RichText from "./RichText";

type TurnstileWidgetOptions = {
  sitekey: string;
};

type TurnstileApi = {
  render: (container: HTMLElement, options: TurnstileWidgetOptions) => string;
  reset: (widgetId?: string) => void;
  remove: (widgetId?: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

export default function Form({
  type,
  initial = {},
}: {
  type: FormKey;
  initial?: Record<string, string>;
}) {
  const { content } = useContent();
  const fields = forms[type];
  const copy = content.forms[type];
  const intro = type === "registrations" && copy.intro.toLowerCase().includes("do you have any related service")
    ? fields.intro ?? ""
    : copy.intro;
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | undefined>(undefined);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const renderWidget = () => {
      if (!active || !window.turnstile || !box.current || widgetId.current) return;
      widgetId.current = window.turnstile.render(box.current, {
        sitekey: import.meta.env.VITE_TURNSTILE_SITE_KEY || "1x00000000000000000000AA",
      });
    };

    if (window.turnstile) {
      renderWidget();
    } else {
      let script = document.querySelector<HTMLScriptElement>(`script[src="${TURNSTILE_SCRIPT}"]`);
      if (!script) {
        script = document.createElement("script");
        script.src = TURNSTILE_SCRIPT;
        script.async = true;
        script.defer = true;
        document.head.appendChild(script);
      }
      script.addEventListener("load", renderWidget);
      script.addEventListener("error", () => {
        if (active) setMessage("Spam protection did not load. Check your connection and reload this page.");
      }, { once: true });
    }

    return () => {
      active = false;
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = undefined;
    };
  }, []);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setMessage("");
    try {
      const body = Object.fromEntries(new FormData(form).entries());
      const response = await fetch(`/api/${type}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json() as { message?: string };
      setMessage(result.message ?? "We could not confirm the submission. Please try again.");
      if (response.ok) form.reset();
    } catch {
      setMessage("Not sent. Check your connection and try again, or message us on WhatsApp.");
    } finally {
      if (widgetId.current) window.turnstile?.reset(widgetId.current);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={send} className={type === "newsletter" ? "public-form form-newsletter" : "public-form"}>
      <h2>{copy.title}</h2>
      <RichText value={intro} />
      {fields.fields.map(([name, fallbackLabel, type = "text", required, options]) => {
        const label = name === "last" ? "Last name" : copy.labels[name] || fallbackLabel;
        if (type === "stars") {
          return (
            <fieldset key={name}>
              <legend>{label}</legend>
              <div className="flex gap-3">
                {options!.map((option) => (
                  <label key={option}>
                    <input type="radio" name={name} value={option} required={required} /> {option}★
                  </label>
                ))}
              </div>
            </fieldset>
          );
        }
        if (type === "checkbox") {
          return (
            <label key={name} className="flex items-start gap-2">
              <input name={name} type="checkbox" value="true" required={required} />
              <span>{label}</span>
            </label>
          );
        }
        return (
          <label key={name} className="form-field-label">
            {label}{required && " (required)"}
            {type === "select" ? (
              <select name={name} className="field" defaultValue={initial[name] ?? options![0] ?? ""} required={required}>
                {options!.map((option) => <option key={option}>{option}</option>)}
              </select>
            ) : type === "textarea" ? (
              <textarea name={name} required={required} maxLength={2000} className="field" />
            ) : (
              <input
                name={name}
                type={type}
                required={required}
                maxLength={200}
                defaultValue={initial[name] ?? ""}
                className="field"
              />
            )}
          </label>
        );
      })}
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="honeypot" />
      <div ref={box} className="turnstile-container" />
      <button type="submit" className="btn" disabled={busy}>{busy ? "Sending…" : copy.button}</button>
      <p role="status" aria-live="polite">{message}</p>
    </form>
  );
}
