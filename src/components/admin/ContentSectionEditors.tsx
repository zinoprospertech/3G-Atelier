import { lazy, Suspense, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { FormCopy, FormKey, SiteContent, SitePageSetting } from "../../cms";
import { defaultContent } from "../../data/default-content";
const RichTextEditor = lazy(() => import("./RichTextEditor"));

const formKeys: FormKey[] = ["orders", "feedback", "registrations", "newsletter"];
const formLabels: Record<FormKey, string> = {
  orders: "Orders",
  feedback: "Feedback",
  registrations: "Registrations",
  newsletter: "Newsletter",
};

function isServiceOffers(value: unknown): value is SiteContent["pages"]["home"]["offers"] {
  return Array.isArray(value) && value.every((offer) =>
    typeof offer === "object" &&
    offer !== null &&
    typeof offer.title === "string" &&
    typeof offer.body === "string" &&
    typeof offer.published === "boolean",
  );
}

export function NavigationEditor({
  navigation,
  onChange,
}: {
  navigation: SiteContent["navigation"];
  onChange: (value: SiteContent["navigation"]) => void;
}) {
  function update(index: number, field: "path" | "label", value: string) {
    onChange(navigation.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item));
  }

  function move(index: number, amount: -1 | 1) {
    const target = index + amount;
    if (target < 0 || target >= navigation.length) return;
    const reordered = [...navigation];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    onChange(reordered);
  }

  return (
    <div className="cms-structured-editor">
      <div className="cms-editor-intro">
        <div><h3>Navigation links</h3><p>Choose the page path and visitor-facing label for each link.</p></div>
        <button className="cms-secondary-button" onClick={() => onChange([...navigation, { path: "", label: "" }])}><Plus size={16} /> Add link</button>
      </div>
      {!navigation.length && <p className="cms-empty-state">No navigation links. Add one to restore your site menu.</p>}
      {navigation.map((item, index) => (
        <article className="cms-navigation-row" key={`${index}-${item.path}`}>
          <div className="cms-navigation-order">
            <button type="button" aria-label={`Move ${item.label || "link"} up`} title="Move up" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={16} /></button>
            <button type="button" aria-label={`Move ${item.label || "link"} down`} title="Move down" disabled={index === navigation.length - 1} onClick={() => move(index, 1)}><ArrowDown size={16} /></button>
          </div>
          <label className="cms-field-label">Menu label<input className="cms-input" value={item.label} onChange={(event) => update(index, "label", event.target.value)} placeholder="e.g. About us" maxLength={80} /></label>
          <label className="cms-field-label">Page path<input className="cms-input" value={item.path} onChange={(event) => update(index, "path", event.target.value)} placeholder="e.g. /about" maxLength={200} /></label>
          <button className="cms-icon-button light cms-remove-button" type="button" aria-label={`Remove ${item.label || "link"}`} title="Remove link" onClick={() => onChange(navigation.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={17} /></button>
        </article>
      ))}
    </div>
  );
}

export function PageManagementEditor({
  pages,
  onChange,
}: {
  pages: SitePageSetting[];
  onChange: (value: SitePageSetting[]) => void;
}) {
  function update(path: string, patch: Partial<SitePageSetting>) {
    onChange(pages.map((page) => page.path === path ? { ...page, ...patch } : page));
  }

  function move(index: number, amount: -1 | 1) {
    const target = index + amount;
    if (target < 0 || target >= pages.length) return;
    const next = [...pages];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  }

  return (
    <div className="cms-structured-editor">
      <div className="cms-editor-intro">
        <div>
          <h3>Published site pages</h3>
          <p>Every route in the public site is listed here. Unpublished pages are hidden from menus and direct visits.</p>
        </div>
      </div>
      <div className="cms-page-management">
        {pages.map((page, index) => (
          <article className="cms-page-management-row" key={page.path}>
            <div className="cms-page-management-order">
              <button type="button" aria-label={`Move ${page.label} up`} disabled={index === 0} onClick={() => move(index, -1)}><ArrowUp size={15} /></button>
              <button type="button" aria-label={`Move ${page.label} down`} disabled={index === pages.length - 1} onClick={() => move(index, 1)}><ArrowDown size={15} /></button>
            </div>
            <div className="cms-page-management-title">
              <strong>{page.label}</strong>
              <code>{page.path}</code>
            </div>
            <label className="cms-checkbox-label">
              <input
                type="checkbox"
                checked={page.published}
                disabled={page.path === "/"}
                onChange={(event) => update(page.path, {
                  published: event.target.checked,
                  showInNavigation: event.target.checked && page.showInNavigation,
                })}
              />
              Published
            </label>
            <label className="cms-checkbox-label">
              <input
                type="checkbox"
                checked={page.showInNavigation}
                disabled={!page.published}
                onChange={(event) => update(page.path, { showInNavigation: event.target.checked })}
              />
              Show in menu
            </label>
          </article>
        ))}
      </div>
    </div>
  );
}

export function SocialLinksEditor({
  links,
  onChange,
}: {
  links: SiteContent["socialLinks"];
  onChange: (value: SiteContent["socialLinks"]) => void;
}) {
  return (
    <div className="cms-structured-editor">
      <div className="cms-editor-intro">
        <div>
          <h3>Contact and social links</h3>
          <p>Add optional public channels such as Instagram, Facebook, email, or phone.</p>
        </div>
        <button className="cms-secondary-button" type="button" onClick={() => onChange([...links, { id: crypto.randomUUID(), label: "", url: "", published: true }])}>
          <Plus size={16} /> Add link
        </button>
      </div>
      {links.map((link, index) => (
        <article className="cms-navigation-row" key={link.id}>
          <label className="cms-field-label">Link label<input className="cms-input" value={link.label} onChange={(event) => onChange(links.map((item, itemIndex) => itemIndex === index ? { ...item, label: event.target.value } : item))} placeholder="e.g. Instagram" maxLength={80} /></label>
          <label className="cms-field-label">Link URL<input className="cms-input" value={link.url} onChange={(event) => onChange(links.map((item, itemIndex) => itemIndex === index ? { ...item, url: event.target.value } : item))} placeholder="https://…, mailto:… or tel:…" maxLength={500} /></label>
          <label className="cms-checkbox-label"><input type="checkbox" checked={link.published} onChange={(event) => onChange(links.map((item, itemIndex) => itemIndex === index ? { ...item, published: event.target.checked } : item))} />Published</label>
          <button className="cms-icon-button light cms-remove-button" type="button" aria-label={`Remove ${link.label || `link ${index + 1}`}`} onClick={() => onChange(links.filter((_, itemIndex) => itemIndex !== index))}>
            <Trash2 size={17} />
          </button>
        </article>
      ))}
    </div>
  );
}

export function VideosEditor({
  videos,
  onChange,
}: {
  videos: SiteContent["videos"];
  onChange: (value: SiteContent["videos"]) => void;
}) {
  return (
    <div className="cms-structured-editor">
      <div className="cms-editor-intro">
        <div>
          <h3>Video gallery</h3>
          <p>Embed public YouTube videos. Video files are not uploaded to D1.</p>
        </div>
        <button className="cms-secondary-button" type="button" onClick={() => onChange([...videos, { id: crypto.randomUUID(), title: "", url: "", published: true }])}>
          <Plus size={16} /> Add video
        </button>
      </div>
      {!videos.length && <p className="cms-empty-state">No videos yet. Add a YouTube embed URL to feature a video.</p>}
      {videos.map((video, index) => (
        <article className="cms-seo-card" key={video.id}>
          <div className="cms-form-grid">
            <label className="cms-field-label">Video title<input className="cms-input" value={video.title} onChange={(event) => onChange(videos.map((item, itemIndex) => itemIndex === index ? { ...item, title: event.target.value } : item))} maxLength={120} /></label>
            <label className="cms-field-label">YouTube embed URL<input className="cms-input" type="url" value={video.url} onChange={(event) => onChange(videos.map((item, itemIndex) => itemIndex === index ? { ...item, url: event.target.value } : item))} placeholder="https://www.youtube.com/embed/VIDEO_ID" maxLength={500} /></label>
            <label className="cms-checkbox-label"><input type="checkbox" checked={video.published} onChange={(event) => onChange(videos.map((item, itemIndex) => itemIndex === index ? { ...item, published: event.target.checked } : item))} />Published</label>
            <button className="cms-text-button danger" type="button" onClick={() => onChange(videos.filter((_, itemIndex) => itemIndex !== index))}>
              <Trash2 size={15} /> Remove video
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}

function labelFromKey(key: string) {
  if (/^\d+$/.test(key)) return `Paragraph ${Number(key) + 1}`;
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]/g, " ")
    .replace(/^./, (letter) => letter.toUpperCase());
}

function labelForItem(listLabel: string, index: number) {
  const singular = listLabel.endsWith("ies")
    ? `${listLabel.slice(0, -3)}y`
    : listLabel.endsWith("s")
      ? listLabel.slice(0, -1)
      : listLabel;
  return `${singular} ${index + 1}`;
}

function blankValue(template: unknown): unknown {
  if (typeof template === "string") return "";
  if (typeof template === "number") return 0;
  if (typeof template === "boolean") return false;
  if (Array.isArray(template)) return [];
  if (template && typeof template === "object") {
    return Object.fromEntries(
      Object.entries(template).map(([key, value]) => [
        key,
        key === "id" ? crypto.randomUUID() : blankValue(value),
      ]),
    );
  }
  return "";
}

function isRichText(path: string[]) {
  const field = path[path.length - 1];
  return (
    path.includes("paragraphs") ||
    ["body", "mission", "signatureBody", "whoBody", "ctaBody", "intro", "desc"].includes(field)
  );
}

function isUrlField(field: string) {
  return ["image", "img", "map", "logo", "tutorialUrl"].includes(field);
}

function ContentValueEditor({
  label,
  path,
  value,
  template,
  onChange,
}: {
  label: string;
  path: string[];
  value: unknown;
  template: unknown;
  onChange: (value: unknown) => void;
}) {
  if (Array.isArray(value)) {
    const itemTemplate = Array.isArray(template) ? template[0] : undefined;
    return (
      <div className="cms-array-field">
        <div className="cms-array-heading">
          <strong>{label}</strong>
          <button className="cms-text-button" type="button" onClick={() => onChange([...value, blankValue(itemTemplate)])}><Plus size={15} /> Add {label.endsWith("s") ? label.slice(0, -1).toLowerCase() : label.toLowerCase()}</button>
        </div>
        {value.map((item, index) => (
          <article className="cms-array-item" key={`${path.join(".")}-${index}`}>
            <div className="cms-array-item-heading">
              <strong>{labelForItem(label, index)}</strong>
              <button className="cms-text-button danger" type="button" onClick={() => onChange(value.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={14} /> Remove</button>
            </div>
            <ContentValueEditor
              label={labelForItem(label, index)}
              path={[...path, String(index)]}
              value={item}
              template={itemTemplate}
              onChange={(next) => onChange(value.map((entry, itemIndex) => itemIndex === index ? next : entry))}
            />
          </article>
        ))}
      </div>
    );
  }

  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const templateRecord = template && typeof template === "object"
      ? template as Record<string, unknown>
      : {};
    return (
      <fieldset className="cms-structured-object">
        {path.length > 1 && <legend>{label}</legend>}
        <div className="cms-object-fields">
          {Object.entries(record).map(([key, child]) => (
            <ContentValueEditor
              key={[...path, key].join(".")}
              label={labelFromKey(key)}
              path={[...path, key]}
              value={child}
              template={templateRecord[key]}
              onChange={(next) => onChange({ ...record, [key]: next })}
            />
          ))}
        </div>
      </fieldset>
    );
  }

  if (typeof value === "string") {
    if (isRichText(path)) {
      return (
        <div className="cms-field-label cms-rich-field">
          <span>{label}</span>
          <Suspense fallback={<div className="cms-rich-text-editor">Loading rich-text editor…</div>}>
            <RichTextEditor value={value} onChange={onChange} label={label} />
          </Suspense>
        </div>
      );
    }
    const multiline = value.length > 100 || ["address", "description"].includes(path[path.length - 1]);
    return (
      <label className="cms-field-label">
        {label}
        {multiline && !isUrlField(path[path.length - 1]) ? (
          <textarea className="cms-input" value={value} onChange={(event) => onChange(event.target.value)} rows={3} />
        ) : (
          <input className="cms-input" type="text" value={value} onChange={(event) => onChange(event.target.value)} />
        )}
      </label>
    );
  }

  if (typeof value === "number") {
    return <label className="cms-field-label">{label}<input className="cms-input" type="number" value={value} onChange={(event) => onChange(Number(event.target.value))} /></label>;
  }

  if (typeof value === "boolean") {
    return <label className="cms-checkbox-label"><input type="checkbox" checked={value} onChange={(event) => onChange(event.target.checked)} />{label}</label>;
  }

  return null;
}

function PageGroup({
  pageKey,
  page,
  onChange,
}: {
  pageKey: string;
  page: unknown;
  onChange: (value: unknown) => void;
}) {
  const [open, setOpen] = useState(pageKey === "home");
  const template = defaultContent.pages[pageKey as keyof SiteContent["pages"]];
  const pageRecord = page as Record<string, unknown>;
  const templateRecord = template as Record<string, unknown>;

  return (
    <details className="cms-page-group" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{labelFromKey(pageKey)}</summary>
      {open && (
        <div className="cms-page-fields">
          {Object.entries(pageRecord).filter(([key]) => pageKey !== "home" || key !== "offers").map(([key, value]) => (
            <ContentValueEditor
              key={key}
              label={labelFromKey(key)}
              path={[pageKey, key]}
              value={value}
              template={templateRecord[key]}
              onChange={(next) => onChange({ ...pageRecord, [key]: next })}
            />
          ))}
        </div>
      )}
    </details>
  );
}

export function PagesEditor({
  pages,
  onChange,
}: {
  pages: SiteContent["pages"];
  onChange: (value: SiteContent["pages"]) => void;
}) {
  return (
    <div className="cms-structured-editor cms-pages-editor">
      <p className="cms-editor-hint">Edit headings and page copy; use the rich-text controls for paragraphs, descriptions, and tips.</p>
      {Object.entries(pages).map(([pageKey, page]) => (
        <PageGroup
          key={pageKey}
          pageKey={pageKey}
          page={page}
          onChange={(next) => onChange({ ...pages, [pageKey]: next } as SiteContent["pages"])}
        />
      ))}
      <details className="cms-page-group">
        <summary>Services</summary>
        <div className="cms-page-fields">
          <ContentValueEditor
            label="Services"
            path={["home", "offers"]}
            value={pages.home.offers}
            template={defaultContent.pages.home.offers}
            onChange={(offers) => {
              if (isServiceOffers(offers)) {
                onChange({ ...pages, home: { ...pages.home, offers } });
              }
            }}
          />
        </div>
      </details>
    </div>
  );
}

export function FormsEditor({
  forms,
  onChange,
}: {
  forms: SiteContent["forms"];
  onChange: (value: SiteContent["forms"]) => void;
}) {
  const [selectedForm, setSelectedForm] = useState<FormKey>("orders");
  const copy = forms[selectedForm];

  function updateCopy(value: FormCopy) {
    onChange({ ...forms, [selectedForm]: value });
  }

  return (
    <div className="cms-structured-editor">
      <div className="cms-editor-intro">
        <div><h3>Form wording</h3><p>Choose a form to edit its title, introduction, field labels, and button.</p></div>
      </div>
      <div className="cms-section-tabs cms-form-tabs" aria-label="Form type">
        {formKeys.map((key) => (
          <button key={key} className={selectedForm === key ? "cms-section-tab active" : "cms-section-tab"} onClick={() => setSelectedForm(key)}>
            {formLabels[key]}
          </button>
        ))}
      </div>
      <div className="cms-form-grid cms-copy-fields">
        <label className="cms-field-label">Form title<input className="cms-input" value={copy.title} onChange={(event) => updateCopy({ ...copy, title: event.target.value })} maxLength={120} /></label>
        <label className="cms-field-label">Submit button label<input className="cms-input" value={copy.button} onChange={(event) => updateCopy({ ...copy, button: event.target.value })} maxLength={80} /></label>
        <div className="cms-field-label cms-field-wide cms-rich-field">
          <span>Introduction</span>
          <Suspense fallback={<div className="cms-rich-text-editor">Loading rich-text editor…</div>}>
            <RichTextEditor key={selectedForm} value={copy.intro} onChange={(intro) => updateCopy({ ...copy, intro })} label={`${formLabels[selectedForm]} introduction`} />
          </Suspense>
        </div>
        <div className="cms-label-fields cms-field-wide">
          <h3>Field labels</h3>
          <div className="cms-form-grid">
            {Object.entries(copy.labels).map(([field, label]) => (
              <label className="cms-field-label" key={field}>
                {labelFromKey(field)}
                <input className="cms-input" value={label} onChange={(event) => updateCopy({ ...copy, labels: { ...copy.labels, [field]: event.target.value } })} maxLength={100} />
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function SeoEditor({
  seo,
  onChange,
}: {
  seo: SiteContent["seo"];
  onChange: (value: SiteContent["seo"]) => void;
}) {
  return (
    <div className="cms-structured-editor cms-seo-editor">
      <p className="cms-editor-hint">Update the page title, search description, and preview image for each route.</p>
      {Object.entries(seo).map(([path, entry]) => (
        <article className="cms-seo-card" key={path}>
          <h3>{path}</h3>
          <div className="cms-form-grid">
            <label className="cms-field-label">Page title<input className="cms-input" value={entry.title} onChange={(event) => onChange({ ...seo, [path]: { ...entry, title: event.target.value } })} maxLength={200} /></label>
            <label className="cms-field-label">Preview image URL<input className="cms-input" value={entry.image} onChange={(event) => onChange({ ...seo, [path]: { ...entry, image: event.target.value } })} maxLength={2000} /></label>
            <label className="cms-field-label cms-field-wide">Search description<textarea className="cms-input" value={entry.description} onChange={(event) => onChange({ ...seo, [path]: { ...entry, description: event.target.value } })} rows={2} maxLength={300} /></label>
          </div>
        </article>
      ))}
    </div>
  );
}
