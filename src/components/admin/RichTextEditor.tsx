import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Bold,
  Heading2,
  Heading3,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Underline,
  Undo2,
  Unlink,
} from "lucide-react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";

function editorContent(value: string) {
  if (!value || /<\/?[a-z][^>]*>/i.test(value)) return value;
  const escaped = value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return `<p>${escaped.replace(/\r?\n/g, "<br>")}</p>`;
}

function isSafeLink(value: string) {
  const trimmed = value.trim();
  if (/^(\/(?!\/)|#|\?)/.test(trimmed)) return true;
  try {
    return ["http:", "https:", "mailto:", "tel:"].includes(new URL(trimmed).protocol);
  } catch {
    return false;
  }
}

function ToolbarButton({
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={active ? "cms-rich-toolbar-button active" : "cms-rich-toolbar-button"}
      aria-label={label}
      title={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export default function RichTextEditor({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const changeRef = useRef(onChange);
  const [linkPanelOpen, setLinkPanelOpen] = useState(false);
  const [linkHref, setLinkHref] = useState("");
  const [linkError, setLinkError] = useState("");
  changeRef.current = onChange;

  const editor = useEditor(
    {
      extensions: [StarterKit.configure({ link: { openOnClick: false } })],
      content: editorContent(value),
      onUpdate: ({ editor: currentEditor }) => changeRef.current(currentEditor.getHTML()),
      editorProps: {
        attributes: {
          class: "cms-rich-text-content",
          "aria-label": label,
          "aria-multiline": "true",
        },
      },
    },
    [],
  );

  useEffect(() => {
    if (!editor) return;
    const nextContent = editorContent(value);
    if (editor.getHTML() !== nextContent) {
      editor.commands.setContent(nextContent, { emitUpdate: false });
    }
  }, [editor, value]);

  if (!editor) return <div className="cms-rich-text-editor" aria-label={label}>Loading editor…</div>;

  function saveLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isSafeLink(linkHref)) {
      setLinkError("Enter a valid web, email, phone, or site-relative link.");
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: linkHref.trim() }).run();
    setLinkPanelOpen(false);
    setLinkError("");
  }

  function openLinkPanel() {
    setLinkHref(editor.getAttributes("link").href ?? "");
    setLinkError("");
    setLinkPanelOpen(true);
  }

  return (
    <div className="cms-rich-text-editor">
      <div className="cms-rich-text-toolbar" role="toolbar" aria-label={`${label} formatting`}>
        <ToolbarButton label="Bold" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
          <Bold size={16} />
        </ToolbarButton>
        <ToolbarButton label="Italic" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <Italic size={16} />
        </ToolbarButton>
        <ToolbarButton label="Underline" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}>
          <Underline size={16} />
        </ToolbarButton>
        <span className="cms-rich-toolbar-divider" />
        <ToolbarButton label="Heading 2" active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>
          <Heading2 size={17} />
        </ToolbarButton>
        <ToolbarButton label="Heading 3" active={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}>
          <Heading3 size={17} />
        </ToolbarButton>
        <ToolbarButton label="Bulleted list" active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()}>
          <List size={17} />
        </ToolbarButton>
        <ToolbarButton label="Numbered list" active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()}>
          <ListOrdered size={17} />
        </ToolbarButton>
        <ToolbarButton label="Block quote" active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()}>
          <Quote size={16} />
        </ToolbarButton>
        <span className="cms-rich-toolbar-divider" />
        <ToolbarButton label="Add or edit link" active={editor.isActive("link")} onClick={openLinkPanel}>
          <LinkIcon size={16} />
        </ToolbarButton>
        {editor.isActive("link") && (
          <ToolbarButton label="Remove link" onClick={() => editor.chain().focus().unsetLink().run()}>
            <Unlink size={16} />
          </ToolbarButton>
        )}
        <span className="cms-rich-toolbar-spacer" />
        <ToolbarButton label="Undo" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}>
          <Undo2 size={16} />
        </ToolbarButton>
        <ToolbarButton label="Redo" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}>
          <Redo2 size={16} />
        </ToolbarButton>
      </div>
      {linkPanelOpen && (
        <form className="cms-link-form" onSubmit={saveLink}>
          <label className="cms-field-label">
            Link address
            <input
              className="cms-input"
              type="text"
              value={linkHref}
              onChange={(event) => setLinkHref(event.target.value)}
              placeholder="https://example.com or /about"
              autoFocus
              required
            />
          </label>
          <button className="cms-primary-button">Apply link</button>
          <button type="button" className="cms-text-button" onClick={() => setLinkPanelOpen(false)}>Cancel</button>
          {linkError && <p className="cms-error" role="alert">{linkError}</p>}
        </form>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}
