"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import DOMPurify from "isomorphic-dompurify";

const ALLOWED_TAGS = ["b", "strong", "i", "em", "u", "a", "br", "div", "p", "span"];

let hooked = false;
function purifier() {
  if (!hooked) {
    // Every link opens in a new tab, safely
    DOMPurify.addHook("afterSanitizeAttributes", (node) => {
      if (node.tagName === "A") {
        node.setAttribute("target", "_blank");
        node.setAttribute("rel", "noopener noreferrer");
      }
    });
    hooked = true;
  }
  return DOMPurify;
}

/** Keeps only bold, italic, underline, links and line breaks */
export const sanitizeRichText = (html: string) =>
  purifier().sanitize(html ?? "", { ALLOWED_TAGS, ALLOWED_ATTR: ["href"] });

/** Plain text for places that can't show formatting (alerts, keys, exports) */
export function stripHtml(html: string) {
  return (html ?? "")
    .replace(/<br\s*\/?>|<\/(div|p)>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/** The editor's HTML, or "" when it has no text */
export const readEditor = (node: HTMLElement) => (node.textContent?.trim() ? node.innerHTML : "");

/** Adds https:// (or mailto:) when missing; null when it isn't a usable link */
export function normalizeUrl(raw: string) {
  let u = raw.trim();
  if (!u) return null;
  if (!/^(https?:\/\/|mailto:)/i.test(u)) u = (u.includes("@") && !u.includes("/") ? "mailto:" : "https://") + u;
  return /^(mailto:[^\s@]+@[^\s@]+\.[^\s@]+|https?:\/\/[^\s/.]+\.\S+)$/i.test(u) ? u : null;
}

/** Shows saved rich text on the live form */
export function RichText({
  html,
  as: Tag = "span",
  className = "",
}: {
  html: string;
  as?: "span" | "p" | "h3" | "div";
  className?: string;
}) {
  return (
    <Tag
      className={`[&_a]:underline [&_a]:underline-offset-2 ${className}`}
      dangerouslySetInnerHTML={{ __html: sanitizeRichText(html) }}
    />
  );
}

const SHORTCUTS: Record<string, string> = { b: "bold", i: "italic", u: "underline" };

type InputProps = {
  value: string;
  onChange: (html: string) => void;
  ariaLabel: string;
  placeholder?: string;
  className?: string;
  /** Blocks Enter and joins pasted lines (question labels) */
  singleLine?: boolean;
  onLinkClick?: (a: HTMLAnchorElement) => void;
};

/** Editable text that supports ⌘/Ctrl + B / I / U */
export const RichTextInput = forwardRef<HTMLDivElement, InputProps>(function RichTextInput(
  { value, onChange, ariaLabel, placeholder, className = "", singleLine = false, onLinkClick },
  ref,
) {
  const el = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => el.current as HTMLDivElement);

  // Only touch the DOM when the value changed from outside (load, undo), so the caret stays put
  useEffect(() => {
    if (el.current && el.current.innerHTML !== value) el.current.innerHTML = value ?? "";
  }, [value]);

  const emit = () => {
    const node = el.current;
    if (!node) return;
    const next = readEditor(node);
    if (!next && node.innerHTML) node.innerHTML = "";
    onChange(next);
  };

  return (
    <div
      ref={el}
      contentEditable
      suppressContentEditableWarning
      role="textbox"
      aria-label={ariaLabel}
      aria-multiline={!singleLine}
      data-placeholder={placeholder}
      onInput={emit}
      onKeyDown={(e) => {
        const cmd = (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey ? SHORTCUTS[e.key.toLowerCase()] : undefined;
        if (cmd) {
          e.preventDefault();
          document.execCommand(cmd);
          emit();
        } else if (singleLine && e.key === "Enter") {
          e.preventDefault();
        }
      }}
      onPaste={(e) => {
        e.preventDefault();
        let text = e.clipboardData.getData("text/plain");
        if (singleLine) text = text.replace(/\s*\n\s*/g, " ");
        document.execCommand("insertText", false, text);
      }}
      onDrop={(e) => e.preventDefault()}
      onClick={(e) => {
        const a = (e.target as HTMLElement).closest("a");
        if (a && onLinkClick) {
          e.preventDefault();
          onLinkClick(a);
        }
      }}
      className={`whitespace-pre-wrap break-words outline-none empty:before:pointer-events-none empty:before:text-[#A5A5A5] empty:before:content-[attr(data-placeholder)] [&_a]:underline [&_a]:underline-offset-2 ${className}`}
    />
  );
});