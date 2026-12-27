import { createElement, Fragment, type ReactNode } from "react";

const supportedTags = new Set([
  "a",
  "blockquote",
  "br",
  "code",
  "em",
  "h1",
  "h2",
  "h3",
  "h4",
  "hr",
  "i",
  "li",
  "ol",
  "p",
  "pre",
  "s",
  "strong",
  "u",
  "ul",
]);

const blockedTags = new Set(["embed", "iframe", "math", "object", "script", "style", "svg", "template"]);

function safeHref(value: string | null) {
  if (!value) return undefined;
  const href = value.trim();
  if (/^(\/(?!\/)|#|\?)/.test(href)) return href;
  try {
    return ["http:", "https:", "mailto:", "tel:"].includes(new URL(href).protocol)
      ? href
      : undefined;
  } catch {
    return undefined;
  }
}

function renderNode(node: Node, key: number): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent;
  if (node.nodeType !== Node.ELEMENT_NODE) return null;

  const element = node as Element;
  const tag = element.tagName.toLowerCase();
  if (blockedTags.has(tag)) return null;
  if (tag === "br" || tag === "hr") return createElement(tag, { key });
  const children = Array.from(element.childNodes).map((child, index) => renderNode(child, index));

  if (tag === "a") {
    const href = safeHref(element.getAttribute("href"));
    return href
      ? createElement("a", { key, href, rel: "noopener noreferrer" }, children)
      : createElement(Fragment, { key }, children);
  }
  if (supportedTags.has(tag)) return createElement(tag, { key }, children);
  return createElement(Fragment, { key }, children);
}

export default function RichText({
  value,
  className,
}: {
  value: string;
  className?: string;
}) {
  const parsed = new DOMParser().parseFromString(value, "text/html");
  const nodes = Array.from(parsed.body.childNodes);
  const children = nodes.map((node, index) => renderNode(node, index));
  const isTextOnly = nodes.every((node) => node.nodeType === Node.TEXT_NODE);

  return (
    <div className={className ? `rich-text ${className}` : "rich-text"}>
      {isTextOnly ? <p>{children}</p> : children}
    </div>
  );
}
