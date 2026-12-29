import { lazy, Suspense, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import type { FormCopy, FormKey, SiteContent, SitePageSetting } from "../../cms";
import RichText from "../RichText";
import { defaultContent } from "../../data/default-content";
import ImageUploadField from "./ImageUploadField";
const RichTextEditor = lazy(() => import("./RichTextEditor"));

const formKeys: FormKey[] = ["orders", "feedback", "registrations", "newsletter"];
const formLabels: Record<FormKey, string> = {
  orders: "Orders",
  feedback: "Feedback",
  registrations: "Registrations",
  newsletter: "Newsletter",
};

const editablePages = [
  { id: "home", label: "Home", path: "/", description: "The welcome page visitors see first." },
  { id: "about", label: "About", path: "/about", description: "Your atelier story, photo, and mission." },
  { id: "services", label: "Services", path: "/services", description: "Service cards shown on both Home and Services." },
  { id: "sewing", label: "Sewing Room", path: "/the-sewing-room", description: "Your advice sections and tutorial link." },
  { id: "gallery", label: "Gallery", path: "/gallery", description: "The gallery page headings; images are managed in Gallery." },
  { id: "contact", label: "Contact", path: "/contact-page", description: "The fitting page heading above its forms." },
  { id: "privacy", label: "Privacy", path: "/privacy", description: "The privacy page title and policy text." },
] as const;

type EditablePageId = (typeof editablePages)[number]["id"];

const pageFieldDescriptions: Record<string, string> = {
  "home.welcome": "The large headline at the top of the Home page.",
  "home.tagline": "The short line displayed directly under the Home headline.",
  "home.collectionCta": "The Home page button label that opens the Gallery.",
  "home.signatureTitle": "The heading above the atelier’s signature introduction.",
  "home.signatureBody": "The introductory text directly below the signature heading.",
  "home.whoTitle": "The heading above the 'Who We Are' story.",
  "home.whoBody": "The atelier story shown below 'Who We Are'.",
  "home.offersTitle": "The heading above the service cards on the Home page.",
  "home.reasonsTitle": "The heading above the reasons customers choose the atelier.",
  "home.reasons": "The short benefit cards shown near the bottom of the Home page.",
  "home.trustItems": "The standards strip shown between the Home page benefits and fitting invitation. Keep entries factual; do not add unverified years, awards, or customer counts.",
  "home.ctaTitle": "The final call-to-action heading on the Home page.",
  "home.ctaBody": "The supporting sentence below the final call-to-action heading.",
  "home.ctaLabel": "The final Home page button label; it opens the fitting page.",
  "about.heading": "The main heading at the top of the About page.",
  "about.image": "The large photo displayed below the About page heading.",
  "about.paragraphs": "The story paragraphs displayed below the About page photo.",
  "about.missionTitle": "The short label immediately before the mission statement.",
  "about.mission": "The mission statement at the end of the About page.",
  "sewing.heading": "The main heading at the top of the Sewing Room page.",
  "sewing.sections": "The advice sections and their tip cards on the Sewing Room page.",
  "sewing.tutorialUrl": "The YouTube embed URL shown in the Tutorials section.",
  "gallery.heading": "The main heading above products and images on the Gallery page.",
  "gallery.mediaHeading": "The heading above the gallery image collection.",
  "contact.heading": "The heading above the fitting and inquiry forms.",
  "privacy.title": "The main heading on the Privacy page and its footer link.",
  "privacy.body": "The policy text displayed beneath the Privacy page heading.",
};

const pageFieldLabels: Record<string, string> = {
  "home.welcome": "Home headline",
  "home.tagline": "Headline subtitle",
  "home.collectionCta": "Gallery button text",
  "home.signatureTitle": "Signature section heading",
  "home.signatureBody": "Signature introduction",
  "home.whoTitle": "Who we are heading",
  "home.whoBody": "Who we are introduction",
  "home.offersTitle": "Service section heading",
  "home.reasonsTitle": "Why choose us heading",
  "home.reasons": "Customer benefits",
  "home.trustItems": "Atelier standards strip",
  "home.ctaTitle": "Fitting invitation heading",
  "home.ctaBody": "Fitting invitation text",
  "home.ctaLabel": "Fitting button text",
  "about.heading": "About page heading",
  "about.image": "About page photo",
  "about.paragraphs": "Atelier story",
  "about.missionTitle": "Mission label",
  "about.mission": "Mission statement",
  "sewing.heading": "Sewing Room heading",
  "sewing.sections": "Advice sections and tips",
  "sewing.tutorialUrl": "YouTube tutorial embed URL",
  "gallery.heading": "Gallery page heading",
  "gallery.mediaHeading": "Gallery images heading",
  "contact.heading": "Fitting page heading",
  "privacy.title": "Privacy page heading",
  "privacy.body": "Privacy policy text",
};

const editablePageLabels: Record<string, string> = Object.fromEntries(
  editablePages.map(({ id, label }) => [id, label]),
);

function pageFieldDescription(path: string[], label: string) {
  const pageKey = path[0];
  const fieldKey = path[1];
  const exactDescription = pageFieldDescriptions[`${pageKey}.${fieldKey}`];
  if (exactDescription && path.length === 2) return exactDescription;
  if (path.includes("paragraphs")) return `A story paragraph displayed on the ${editablePageLabels[pageKey] ?? "site"} page.`;
  if (path.includes("items")) return `${label} appears in a tip card on the Sewing Room page.`;
  if (path.includes("reasons")) return `${label} appears in a benefit card on the Home page.`;
  if (path.includes("offers")) return `${label} appears in service cards on both Home and Services.`;
  if (exactDescription) return `${label} is part of ${exactDescription.charAt(0).toLowerCase()}${exactDescription.slice(1)}.`;
  return `Shown in the ${editablePageLabels[pageKey] ?? "site"} page content.`;
}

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

function isImageField(field: string) {
  return ["image", "img"].includes(field);
}

function ContentValueEditor({
  label,
  path,
  value,
  template,
  helpText,
  onChange,
}: {
  label: string;
  path: string[];
  value: unknown;
  template: unknown;
  helpText?: string;
  onChange: (value: unknown) => void;
}) {
  const guidance = helpText ?? pageFieldDescription(path, label);
  if (Array.isArray(value)) {
    const itemTemplate = Array.isArray(template) ? template[0] : undefined;
    return (
      <div className="cms-array-field">
        <div className="cms-array-heading">
          <div><strong>{label}</strong><small className="cms-field-help">{guidance}</small></div>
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
              helpText={pageFieldDescription([...path, String(index)], labelForItem(label, index))}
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
        {path.length > 1 && <p className="cms-field-help">{guidance}</p>}
        <div className="cms-object-fields">
          {Object.entries(record).map(([key, child]) => (
            <ContentValueEditor
              key={[...path, key].join(".")}
              label={labelFromKey(key)}
              path={[...path, key]}
              value={child}
              template={templateRecord[key]}
              helpText={pageFieldDescription([...path, key], labelFromKey(key))}
              onChange={(next) => onChange({ ...record, [key]: next })}
            />
          ))}
        </div>
      </fieldset>
    );
  }

  if (typeof value === "string") {
    if (isImageField(path[path.length - 1])) {
      return (
        <ImageUploadField
          label={label}
          value={value}
          permission="pages_navigation"
          description={guidance}
          onChange={onChange}
        />
      );
    }
    if (isRichText(path)) {
      return (
        <div className="cms-field-label cms-rich-field">
          <span>{label}</span>
          <small className="cms-field-help">{guidance}</small>
          <Suspense fallback={<div className="cms-rich-text-editor">Loading rich-text editor…</div>}>
            <RichTextEditor value={value} onChange={onChange} label={label} />
          </Suspense>
        </div>
      );
    }
    const multiline = value.length > 100 || ["address", "description"].includes(path[path.length - 1]);
    return (
      <div className="cms-field-label">
        <label>
          {label}
          {multiline && !isUrlField(path[path.length - 1]) ? (
            <textarea className="cms-input" value={value} onChange={(event) => onChange(event.target.value)} rows={3} />
          ) : (
            <input className="cms-input" type="text" value={value} onChange={(event) => onChange(event.target.value)} />
          )}
        </label>
        <small className="cms-field-help">{guidance}</small>
      </div>
    );
  }

  if (typeof value === "number") {
    return <label className="cms-field-label">{label}<input className="cms-input" type="number" value={value} onChange={(event) => onChange(Number(event.target.value))} /><small className="cms-field-help">{guidance}</small></label>;
  }

  if (typeof value === "boolean") {
    return <label className="cms-checkbox-label"><input type="checkbox" checked={value} onChange={(event) => onChange(event.target.checked)} />{label}<small className="cms-field-help">{guidance}</small></label>;
  }

  return null;
}

function PageGroup({
  pageKey,
  pages,
  onChange,
}: {
  pageKey: string;
  pages: SiteContent["pages"];
  onChange: (value: SiteContent["pages"]) => void;
}) {
  const template = defaultContent.pages[pageKey as keyof SiteContent["pages"]];
  const pageRecord = pages[pageKey as keyof SiteContent["pages"]] as unknown as Record<string, unknown>;
  const templateRecord = template as Record<string, unknown>;

  return (
    <div className="cms-page-fields">
      {Object.entries(pageRecord)
        .filter(([key]) => (key !== "title" || pageKey === "privacy") && (pageKey !== "home" || key !== "offers"))
        .map(([key, value]) => {
          const label = pageFieldLabels[`${pageKey}.${key}`] ?? labelFromKey(key);
          return (
            <ContentValueEditor
              key={key}
              label={label}
              path={[pageKey, key]}
              value={value}
              template={templateRecord[key]}
              helpText={pageFieldDescriptions[`${pageKey}.${key}`] ?? pageFieldDescription([pageKey, key], label)}
              onChange={(next) => onChange({
                ...pages,
                [pageKey]: { ...pageRecord, [key]: next },
              } as SiteContent["pages"])}
            />
          );
        })}
    </div>
  );
}

function PagePreview({
  pageId,
  pages,
}: {
  pageId: EditablePageId;
  pages: SiteContent["pages"];
}) {
  const home = pages.home;
  const sectionTitle = editablePages.find(({ id }) => id === pageId);

  return (
    <aside className="cms-page-preview-panel" aria-live="polite">
      <div className="cms-page-preview-heading">
        <div><span className="cms-eyebrow">LIVE DRAFT PREVIEW</span><h3>{sectionTitle?.label}</h3></div>
        <code>{sectionTitle?.path}</code>
      </div>
      <div className="cms-page-preview">
        {pageId === "home" && (
          <>
            <div className="cms-preview-hero"><h1>{home.welcome}</h1><p>{home.tagline}</p><span>{home.collectionCta}</span></div>
            <h2>{home.signatureTitle}</h2><RichText value={home.signatureBody} />
            <h2>{home.whoTitle}</h2><RichText value={home.whoBody} />
            <h2>{home.offersTitle}</h2>
            <div className="cms-preview-cards">{home.offers.filter((item) => item.published).map((item, index) => <article key={`${item.title}-${index}`}><h3>{item.title}</h3><RichText value={item.body} /></article>)}</div>
            <h2>{home.reasonsTitle}</h2>
            <div className="cms-preview-cards">{home.reasons.map((item, index) => <article key={`${item.title}-${index}`}><h3>{item.title}</h3><RichText value={item.body} /></article>)}</div>
            <h2>Atelier standards</h2><ul>{home.trustItems.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul>
            <h2>{home.ctaTitle}</h2><RichText value={home.ctaBody} /><span className="cms-preview-button">{home.ctaLabel}</span>
          </>
        )}
        {pageId === "about" && (
          <>
            <h1>{pages.about.heading}</h1>
            {pages.about.image && <img className="cms-preview-feature-image" src={pages.about.image} alt="About page draft" />}
            {pages.about.paragraphs.map((paragraph, index) => <RichText key={index} value={paragraph} />)}
            <p><strong>{pages.about.missionTitle}</strong></p><RichText value={pages.about.mission} />
          </>
        )}
        {pageId === "services" && (
          <>
            <h1>Services</h1><p>Thoughtful design, expert tailoring, and personal styling for every occasion.</p>
            <div className="cms-preview-cards">{home.offers.filter((item) => item.published).map((item, index) => <article key={`${item.title}-${index}`}><h2>{item.title}</h2><RichText value={item.body} /><span className="cms-preview-button">Request a fitting</span></article>)}</div>
            <p className="cms-preview-note">These service cards also appear in the Home page’s “{home.offersTitle}” section.</p>
          </>
        )}
        {pageId === "sewing" && (
          <>
            <h1>{pages.sewing.heading}</h1>
            {pages.sewing.sections.map((section, index) => <section key={`${section.title}-${index}`}><h2>{section.title}</h2><div className="cms-preview-cards">{section.items.map((item, itemIndex) => <article key={`${item.title}-${itemIndex}`}><h3>{item.title}</h3><RichText value={item.body} /></article>)}</div></section>)}
            <h2>Tutorials</h2><p className="cms-preview-note">{pages.sewing.tutorialUrl || "Add a YouTube embed URL to show the tutorial here."}</p>
          </>
        )}
        {pageId === "gallery" && (
          <><h1>{pages.gallery.heading}</h1><p>Published products and images appear here from the Products and Gallery editors.</p><h2>{pages.gallery.mediaHeading}</h2></>
        )}
        {pageId === "contact" && (
          <><h1>{pages.contact.heading}</h1><div className="cms-preview-form"><strong>Fitting request form</strong><span>Form fields and their labels are managed in the Form copy section.</span></div></>
        )}
        {pageId === "privacy" && <><h1>{pages.privacy.title}</h1><RichText value={pages.privacy.body} /></>}
      </div>
      <p className="cms-page-preview-footnote">This preview updates as you edit. Save changes to publish them to the website.</p>
    </aside>
  );
}

export function PagesEditor({
  pages,
  onChange,
}: {
  pages: SiteContent["pages"];
  onChange: (value: SiteContent["pages"]) => void;
}) {
  const [selectedPage, setSelectedPage] = useState<EditablePageId>("home");
  return (
    <div className="cms-structured-editor cms-pages-editor">
      <div className="cms-editor-intro">
        <div><h3>Page content</h3><p>Choose a page, edit the fields that appear there, and review the live draft preview before saving.</p></div>
      </div>
      <div className="cms-section-tabs cms-page-editor-tabs" aria-label="Page to edit">
        {editablePages.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={selectedPage === id}
            className={selectedPage === id ? "cms-section-tab active" : "cms-section-tab"}
            onClick={() => setSelectedPage(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="cms-page-editor-layout">
        <section className="cms-page-editor-fields">
          <div className="cms-page-editor-summary">
            <h3>{editablePages.find(({ id }) => id === selectedPage)?.label}</h3>
            <p>{editablePages.find(({ id }) => id === selectedPage)?.description}</p>
            <small>The browser-tab title and search description are in the SEO section. Changes here remain drafts until saved.</small>
          </div>
          {selectedPage === "services" ? (
            <ContentValueEditor
              label="Service cards"
              path={["home", "offers"]}
              value={pages.home.offers}
              template={defaultContent.pages.home.offers}
              helpText="Add, edit, publish, or remove the services shown on both the Home and Services pages."
              onChange={(offers) => {
                if (isServiceOffers(offers)) onChange({ ...pages, home: { ...pages.home, offers } });
              }}
            />
          ) : (
            <PageGroup pageKey={selectedPage} pages={pages} onChange={onChange} />
          )}
        </section>
        <PagePreview pageId={selectedPage} pages={pages} />
      </div>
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
            <ImageUploadField
              label="Search preview image"
              value={entry.image}
              permission="seo"
              description="Image used when this page is shared in search results or messaging apps."
              onChange={(image) => onChange({ ...seo, [path]: { ...entry, image } })}
            />
            <label className="cms-field-label cms-field-wide">Search description<textarea className="cms-input" value={entry.description} onChange={(event) => onChange({ ...seo, [path]: { ...entry, description: event.target.value } })} rows={2} maxLength={300} /></label>
          </div>
        </article>
      ))}
    </div>
  );
}
