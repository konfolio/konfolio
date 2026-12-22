"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";

export const cellText = "line-clamp-3 break-words leading-[18px]";
/** Empty answers ("—") in grey, real answers in black */
export const cellClass = (value: string) =>
  `${cellText} ${value === "—" ? "text-[#a5a5a5]" : "text-[#262626]"}`;

export const MAX_ANSWER_H = 54; // 3 lines × 18px

/** "Sep 7 2025 - 12:31PM" */
export function formatTimeSubmitted(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }).replace(",", "");
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s/g, "");
  return `${date} - ${time}`;
}

/** Returns an openable URL if the answer is a single link, otherwise null */
export function linkHref(value: string) {
  const v = value.trim();
  if (!v || /\s/.test(v)) return null;

  // Already has a scheme
  if (/^https?:\/\/[^\s/]+\.[^\s]+/i.test(v)) return v;

  // Bare domain (with or without www.), optional path / query / hash
  if (/^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#:]\S*)?$/i.test(v)) {
    return `https://${v}`;
  }

  return null;
}

/** Hover button that opens a link answer in a new tab */
export function OpenLinkButton({
  href,
  position = "right-0 top-1/2 -translate-y-1/2",
}: {
  href: string;
  /** Tailwind classes placing the button inside its `relative` parent */
  position?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      aria-label="Open link in new tab"
      title="Open in new tab"
      tabIndex={-1}
      className={`absolute ${position} grid h-7 w-7 place-items-center rounded-md border border-zinc-200 bg-white text-[#262626] opacity-0 shadow-sm transition-opacity hover:bg-zinc-50 group-hover/link:opacity-100`}
    >
      <ExternalLink size={16} strokeWidth={1.75} />
    </a>
  );
}

/** Hover button that copies a cell's text; shows a check once copied */
export function CopyCellButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(t);
  }, [copied]);

  const copy = async (e: React.MouseEvent) => {
    e.stopPropagation(); // don't open the drawer
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // clipboard blocked; nothing to do
    }
  };

  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? "Copied" : label}
      title={copied ? "Copied" : "Copy email"}
      tabIndex={-1}
      className="absolute right-[8px] top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md border border-zinc-200 bg-white text-[#262626] opacity-0 shadow-sm transition-opacity hover:bg-zinc-50 group-hover/copy:opacity-100"
    >
      <Icon size={16} strokeWidth={1.75} />
    </button>
  );
}

/** Grows a textarea with its text up to 3 lines, then scrolls */
function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, deps: unknown[]) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_ANSWER_H)}px`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

const textareaClass =
  "block w-full resize-none overflow-y-auto bg-transparent p-0 text-[14px] leading-[18px] text-[#262626] outline-none";

/** Shared read-mode look: reads like a normal cell; click or Enter/Space to edit */
function ClickToEdit({
  shown,
  label,
  onStart,
}: {
  shown: string;
  label: string;
  onStart: () => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Edit ${label}`}
      onClick={(e) => {
        e.stopPropagation();
        onStart();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onStart();
        }
      }}
      className={`${cellClass(shown)} w-fit max-w-full cursor-text focus-visible:bg-black/5 focus-visible:outline-none`}
    >
      {shown}
    </div>
  );
}

/** Unlocked answer: reads like a normal cell; click the text to edit */
export function EditableAnswer({
  value,
  label,
  onChange,
}: {
  value: string;
  label: string;
  onChange: (value: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  useAutoGrow(ref, [editing, value]);

  if (editing) {
    return (
      <textarea
        ref={ref}
        autoFocus
        rows={1}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setEditing(false)}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
            e.preventDefault();
            setEditing(false);
          }
        }}
        className={textareaClass}
      />
    );
  }

  const shown = value || "—";
  const href = linkHref(shown);
  return (
    <div className="group/link relative">
      <ClickToEdit shown={shown} label={label} onStart={() => setEditing(true)} />
      {href && <OpenLinkButton href={href} />}
    </div>
  );
}

/** Notes cell: click the text to edit; saves on Enter or click away, Escape cancels */
export function EditableNotes({
  value,
  label,
  onSave,
}: {
  value: string;
  label: string;
  onSave: (value: string) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null); // null = not editing
  const done = useRef(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  useAutoGrow(ref, [draft]);

  const start = () => {
    done.current = false;
    setDraft(value);
  };

  // Runs once per edit, even if blur also fires after Enter/Escape
  const finish = (save: boolean) => {
    if (done.current || draft === null) return;
    done.current = true;
    if (save && draft !== value) onSave(draft);
    setDraft(null);
  };

  if (draft !== null) {
    return (
      <textarea
        ref={ref}
        autoFocus
        rows={1}
        value={draft}
        aria-label={label}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => finish(true)}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.preventDefault();
            finish(false);
          } else if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            finish(true);
          }
        }}
        className={textareaClass}
      />
    );
  }

  return <ClickToEdit shown={value || "—"} label={label} onStart={start} />;
}