"use client";

import { useEffect, useId, useRef, useState } from "react";
import ExportIcon from "@/components/icons/ExportIcon";
import {
  Calendar,
  Check,
  ChevronDown,
  CornerDownRight,
  FileText,
  Image as ImageIcon,
  Link as LinkIcon,
  MoreVertical,
  Trash2,
} from "lucide-react";
import { DEFAULT_WORD_LIMIT, FILE_TYPES, MEDIA_TYPE, fileTypeLabels, isImageUrl, isKonfolioLinkField, isMerchandiseField } from "@/components/FieldRenderer";
import { RichTextInput, normalizeUrl, readEditor } from "@/components/forms/RichText";
import { AddFieldMenu, FieldActionsMenu, type AddChoice } from "@/components/forms/FieldMenus";
import { OPTION_TYPES, isQuestionType, normalizeType, type Field } from "@/lib/formFieldPresets";
import { MERCH_COMMON_DEFAULTS, MERCH_ROWS } from "@/lib/merchCategories";

export type { Field };

const LABEL = "font-inter text-[17px] leading-[140%] text-[#262626]";
const ASTERISK = "font-inter text-[17px] leading-[140%] text-[#DC2626]";
const OPTION_TEXT = "font-inter text-[15px] leading-[140%] text-[#262626]";
const PREVIEW_BOX =
  "flex h-[40px] w-full items-center justify-between rounded-[8px] border border-[#A5A5A5]/50 bg-white px-[16px] font-inter text-[15px] text-[#A5A5A5]";
const GHOST = "font-inter text-[15px] leading-[140%] text-[#D3D3D3] transition-colors hover:text-[#A5A5A5]";
const HELP_TEXT = "m-0 font-inter text-[12px] leading-[130%] text-[#A5A5A5]";
const REVEAL = "opacity-0 transition-opacity group-hover/field:opacity-100 has-[:focus-visible]:opacity-100 group-has-[[aria-haspopup=menu][aria-expanded=true]]/field:opacity-100";

type Props = {
  field: Field;
  canMoveLeft: boolean;
  canMoveRight: boolean;
  onChange: (updates: Partial<Field>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onAdd: (choice: AddChoice) => void;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  followUps?: Record<string, number>;
  onFollowUp?: (option: string) => void;
  onUploadMedia?: (file: File) => Promise<string>;
  /** Always required: the Required toggle is shown checked and can't be changed */
  requiredLocked?: boolean;
  /** False hides deletion: the delete button is disabled */
  canDelete?: boolean;
};

function OptionMark({ type, faded = false }: { type: "radio" | "checkbox"; faded?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`h-[16px] w-[16px] shrink-0 border ${type === "radio" ? "rounded-full" : "rounded-[3px]"} ${faded ? "border-[#D3D3D3]" : "border-[#262626]"
        }`}
    />
  );
}

function OptionList({
  mark,
  options,
  onSet,
  onRemove,
  onAdd,
  followUps,
  onFollowUp,
}: {
  mark?: "radio" | "checkbox";
  options: string[];
  onSet: (index: number, value: string) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
  /** Follow-up count per option */
  followUps?: Record<string, number>;
  /** Shows "Add follow-up" on each option when set */
  onFollowUp?: (option: string) => void;
}) {
  return (
    <div className="flex max-w-[450px] flex-col gap-[8px]">
      {options.map((opt, i) => {
        const count = followUps?.[opt] ?? 0;
        return (
          <div key={i} className="group/opt flex items-center gap-[8px]">
            {mark && <OptionMark type={mark} />}
            <input
              value={opt}
              onChange={(e) => onSet(i, e.target.value)}
              placeholder="Option"
              aria-label={`Option ${i + 1}`}
              className={`min-w-0 flex-1 bg-transparent outline-none placeholder:text-[#D3D3D3] ${OPTION_TEXT}`}
            />
            {onFollowUp && (
              <button
                type="button"
                onClick={() => onFollowUp(opt)}
                disabled={!opt.trim()}
                className={`inline-flex shrink-0 cursor-pointer items-center gap-[5px] font-inter text-[12px] text-[#A5A5A5] transition-[color,opacity] hover:text-[#262626] disabled:hidden ${count ? "" : "opacity-0 focus-visible:opacity-100 group-hover/opt:opacity-100"
                  }`}
              >
                <CornerDownRight aria-hidden="true" className="h-[14px] w-[14px]" strokeWidth={1.5} />
                {count ? `${count} follow-up${count > 1 ? "s" : ""}` : "Add follow-up"}
              </button>
            )}
            <button
              type="button"
              aria-label={`Delete option ${i + 1}`}
              onClick={() => onRemove(i)}
              className="shrink-0 cursor-pointer text-[#262626] opacity-0 transition-opacity hover:text-[#FF4603] focus-visible:opacity-100 group-hover/opt:opacity-100"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>
        );
      })}
      <button type="button" onClick={onAdd} className={`flex cursor-pointer items-center gap-[8px] text-left ${GHOST}`}>
        {mark ? <OptionMark type={mark} faded /> : <span aria-hidden="true">+</span>}
        Add Option
      </button>
    </div>
  );
}

/** Inline word-limit editor; saves on blur or Enter */
function WordLimitInput({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);

  const commit = () => {
    const n = parseInt(draft, 10);
    const next = Number.isFinite(n) && n > 0 ? n : value;
    setDraft(String(next));
    if (next !== value) onChange(next);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label="Word limit"
      value={draft}
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, "").slice(0, 4))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className="w-[40px] cursor-text border-0 border-b border-[#A5A5A5] bg-transparent text-right text-[#A5A5A5] outline-none transition-colors hover:border-[#262626] hover:text-[#262626] focus:border-[#262626] focus:text-[#262626]"
    />
  );
}

/** "Required" checkbox under each question */
function RequiredToggle({
  checked,
  onChange,
  disabled = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      title={disabled ? "This question is always required" : undefined}
      className={`inline-flex items-center gap-[8px] font-inter text-[15px] leading-[140%] text-[#A5A5A5] ${
        disabled ? "cursor-not-allowed" : "cursor-pointer"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => {
          if (!disabled) onChange(e.target.checked);
        }}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`flex h-[18px] w-[18px] items-center justify-center rounded-[4px] border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#262626]/30 ${
          checked
            ? disabled
              ? "border-[#A5A5A5] bg-[#A5A5A5]"
              : "border-[#262626] bg-[#262626]"
            : "border-[#A5A5A5] bg-white"
        }`}
      >
        {checked && <Check className="h-[12px] w-[12px] text-white" strokeWidth={2.5} />}
      </span>
      Required
    </label>
  );
}

const MAX_MEDIA_MB = 10;

/** Organizer uploads an image or file that applicants will see */
function MediaEditor({
  url,
  name,
  onUpload,
  onChange,
}: {
  url?: string;
  name: string;
  onUpload?: (file: File) => Promise<string>;
  onChange: (updates: Partial<Field>) => void;
}) {
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const upload = async (file?: File | null) => {
    if (!file || busy || !onUpload) return;
    if (file.size > MAX_MEDIA_MB * 1024 * 1024) {
      alert(`Please choose a file under ${MAX_MEDIA_MB} MB.`);
      return;
    }
    setBusy(true);
    try {
      const publicUrl = await onUpload(file);
      onChange({ placeholder: publicUrl, label: file.name });
    } catch (err) {
      console.error("Media upload failed:", err);
      alert("Upload failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const picker = (
    <input
      id={inputId}
      type="file"
      className="sr-only"
      disabled={busy}
      onChange={(e) => {
        upload(e.target.files?.[0]);
        e.target.value = "";
      }}
    />
  );

  const dropProps = {
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(true);
    },
    onDragLeave: () => setDragOver(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      upload(e.dataTransfer.files?.[0]);
    },
  };

  if (!url) {
    return (
      <label
        htmlFor={inputId}
        {...dropProps}
        className={`flex h-[140px] w-full cursor-pointer flex-col items-center justify-center gap-[8px] rounded-[15px] border border-dashed text-center font-inter text-[14px] leading-[140%] text-[#A5A5A5] transition-colors ${dragOver ? "border-[#262626] bg-black/10" : "border-[#A5A5A5] bg-transparent hover:border-[#262626] hover:bg-black/5"
          }`}
      >
        <ImageIcon aria-hidden="true" className="h-10 w-10" strokeWidth={1.25} />
        <span>
          {busy ? (
            "Uploading…"
          ) : (
            <>
              Drop image or file here or
              <br />
              click to open files
            </>
          )}
        </span>
        {picker}
      </label>
    );
  }

  return (
    <div {...dropProps} className="flex flex-col gap-[8px]">
      {isImageUrl(url) ? (
        // eslint-disable-next-line @next/next/no-img-element -- keeps the image's own aspect ratio
        <img src={url} alt="" className={`block h-auto w-full rounded-[15px] ${dragOver ? "opacity-60" : ""}`} />
      ) : (
        <div
          className={`flex items-center gap-[12px] rounded-[15px] border bg-white px-[20px] py-[16px] font-inter text-[15px] text-[#262626] ${dragOver ? "border-[#262626]" : "border-[#E5E5E5]"
            }`}
        >
          <FileText aria-hidden="true" className="h-6 w-6 shrink-0 text-[#A5A5A5]" strokeWidth={1.25} />
          <span className="truncate">{name || "Attached file"}</span>
        </div>
      )}
      <div className={`flex justify-end gap-[15px] font-inter text-[13px] text-[#A5A5A5] ${REVEAL}`}>
        <label htmlFor={inputId} className="cursor-pointer hover:text-[#262626]">
          {busy ? "Uploading…" : "Replace"}
        </label>
        <button
          type="button"
          onClick={() => onChange({ placeholder: "", label: "" })}
          className="cursor-pointer hover:text-[#FF4603]"
        >
          Remove
        </button>
        {picker}
      </div>
    </div>
  );
}

/** Body Text: rich text plus links; link / H / Aa sit under the line */
function BodyTextEditor({
  field,
  onChange,
}: {
  field: Field;
  onChange: (updates: Partial<Field>) => void;
}) {
  const heading = field.textStyle === "heading";
  const editor = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const saved = useRef<Range | null>(null);
  const [link, setLink] = useState<{ mode: "form" | "view"; anchor: HTMLAnchorElement | null } | null>(null);
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [hint, setHint] = useState("");

  const emit = () => {
    if (editor.current) onChange({ placeholder: readEditor(editor.current) });
  };
  const close = () => {
    setLink(null);
    setError("");
  };

  // Close the link box on outside click or Escape
  useEffect(() => {
    if (!link) return;
    const onDown = (e: MouseEvent) => {
      if (!panel.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [link]);

  useEffect(() => {
    if (!hint) return;
    const t = setTimeout(() => setHint(""), 2500);
    return () => clearTimeout(t);
  }, [hint]);

  const linkAtSelection = () => {
    const n = window.getSelection()?.anchorNode ?? null;
    const el = n?.nodeType === Node.TEXT_NODE ? n.parentElement : (n as Element | null);
    return el && editor.current?.contains(el) ? el.closest("a") : null;
  };

  const startLink = () => {
    const sel = window.getSelection();
    if (!sel?.rangeCount || !editor.current?.contains(sel.anchorNode)) {
      setHint("Select text first");
      return;
    }
    const existing = linkAtSelection();
    if (existing) {
      setUrl(existing.getAttribute("href") ?? "");
      setLink({ mode: "form", anchor: existing });
      return;
    }
    const range = sel.getRangeAt(0);
    if (range.collapsed) {
      setHint("Select text first");
      return;
    }
    saved.current = range.cloneRange();
    setUrl("");
    setLink({ mode: "form", anchor: null });
  };

  const applyLink = () => {
    const href = normalizeUrl(url);
    if (!href) {
      setError("Enter a valid link, like yourevent.com");
      return;
    }
    if (link?.anchor) {
      link.anchor.setAttribute("href", href);
    } else if (saved.current && editor.current) {
      editor.current.focus();
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(saved.current);
      document.execCommand("createLink", false, href);
    }
    emit();
    close();
  };

  const removeLink = (a: HTMLAnchorElement) => {
    editor.current?.focus();
    const range = document.createRange();
    range.selectNodeContents(a);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    document.execCommand("unlink");
    emit();
    close();
  };

  const styleButton = (active: boolean) =>
    `cursor-pointer ${active ? "text-[#262626]" : "text-[#A5A5A5] hover:text-[#262626]"}`;

  return (
    <div>
      <div className="border-b border-transparent pb-[6px] transition-colors focus-within:border-[#D3D3D3] group-hover/field:border-[#D3D3D3]">
        <RichTextInput
          ref={editor}
          value={field.placeholder ?? ""}
          onChange={(html) => onChange({ placeholder: html })}
          placeholder="As the wise once said…"
          ariaLabel="Body text"
          onLinkClick={(a) => setLink({ mode: "view", anchor: a })}
          className={`min-h-[24px] w-full font-inter leading-[140%] text-[#262626] ${heading ? "text-[20px]" : "text-[15px]"
            }`}
        />
      </div>

      <div ref={panel} className="relative">
        <div className={`mt-[8px] flex items-center justify-end gap-[10px] font-inter text-[14px] ${REVEAL}`}>
          {hint && (
            <span role="status" className="mr-auto text-[12px] text-[#A5A5A5]">
              {hint}
            </span>
          )}
          <button
            type="button"
            aria-label="Heading style"
            aria-pressed={heading}
            onClick={() => onChange({ textStyle: "heading" })}
            className={styleButton(heading)}
          >
            H
          </button>
          <button
            type="button"
            aria-label="Body style"
            aria-pressed={!heading}
            onClick={() => onChange({ textStyle: "body" })}
            className={styleButton(!heading)}
          >
            Aa
          </button>
          <button
            type="button"
            aria-label="Add link"
            aria-pressed={Boolean(link)}
            onMouseDown={(e) => {
              e.preventDefault(); // keep the text selection
              startLink();
            }}
            className={`flex items-center ${styleButton(Boolean(link))}`}
          >
            <LinkIcon className="h-[15px] w-[15px]" strokeWidth={1.5} />
          </button>
        </div>

        {link && (
          <div
            role="dialog"
            aria-label="Link"
            className="absolute right-0 top-full z-40 mt-[6px] w-[300px] rounded-[15px] bg-white p-[12px] shadow-[2px_4px_25px_rgba(0,0,0,0.12)]"
          >
            {link.mode === "view" && link.anchor ? (
              <div className="flex items-center gap-[10px] font-inter text-[13px] text-[#262626]">
                <a
                  href={link.anchor.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-w-0 flex-1 truncate text-[#A5A5A5] underline"
                >
                  {link.anchor.getAttribute("href")}
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setUrl(link.anchor!.getAttribute("href") ?? "");
                    setLink({ mode: "form", anchor: link.anchor });
                  }}
                  className="cursor-pointer hover:opacity-70"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => removeLink(link.anchor!)}
                  className="cursor-pointer hover:text-[#FF4603]"
                >
                  Remove
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  applyLink();
                }}
                className="flex flex-col gap-[6px]"
              >
                <div className="flex items-center gap-[8px]">
                  <input
                    autoFocus
                    value={url}
                    onChange={(e) => {
                      setUrl(e.target.value);
                      setError("");
                    }}
                    placeholder="yourevent.com"
                    aria-label="Link URL"
                    aria-invalid={Boolean(error)}
                    className="h-[32px] min-w-0 flex-1 rounded-[8px] border border-[#A5A5A5]/50 px-[10px] font-inter text-[14px] text-[#262626] outline-none placeholder:text-[#A5A5A5] focus:border-[#262626]/60"
                  />
                  <button
                    type="submit"
                    className="h-[32px] cursor-pointer rounded-full bg-[#262626] px-[14px] font-inter text-[13px] text-white hover:bg-black"
                  >
                    Apply
                  </button>
                </div>
                {error && <p className="m-0 font-inter text-[12px] text-[#DC2626]">{error}</p>}
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** "Accepts: …" menu under Import File */
function FileTypeMenu({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const labels = fileTypeLabels(value);
  const summary = !labels.length
    ? "Any file"
    : labels.length > 2
      ? `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`
      : labels.join(", ");

  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  const item = (key: string, label: string, checked: boolean, onClick: () => void) => (
    <button
      key={key}
      type="button"
      role="menuitemcheckbox"
      aria-checked={checked}
      onClick={onClick}
      className="flex w-full cursor-pointer items-center gap-[12px] px-[15px] py-[6px] text-left font-inter text-[15px] leading-[140%] text-[#262626] transition-colors hover:bg-black/[0.03]"
    >
      <span className="flex w-[15px] shrink-0 justify-center">
        {checked && <Check aria-hidden="true" className="h-[15px] w-[15px]" strokeWidth={1.5} />}
      </span>
      {label}
    </button>
  );

  return (
    <div ref={ref} className="relative flex justify-end">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex cursor-pointer items-center gap-[4px] font-inter text-[12px] text-[#A5A5A5] transition-colors hover:text-[#262626]"
      >
        Accepts: {summary}
        <ChevronDown aria-hidden="true" className={`h-[14px] w-[14px] transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.5} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-40 mt-[6px] max-h-[70vh] w-[240px] overflow-y-auto rounded-[15px] bg-white py-[10px] shadow-[2px_4px_25px_rgba(0,0,0,0.12)]"
        >
          {item("any", "Allow any file", value.length === 0, () => onChange([]))}
          <div role="separator" className="mx-[15px] my-[6px] border-t border-[#E5E5E5]" />
          {FILE_TYPES.map((t) => item(t.id, t.label, value.includes(t.id), () => toggle(t.id)))}
        </div>
      )}
    </div>
  );
}

/** Read-only preview of the built-in merch tags */
function MerchCategoryList() {
  return (
    <ul className="m-0 max-h-[260px] list-none overflow-y-auto rounded-[15px] border border-[#E5E5E5] bg-white p-0 py-[10px]">
      {MERCH_ROWS.map((row, i) =>
        row.type === "header" ? (
          <li
            key={`h-${row.label}`}
            className={`px-[15px] pb-[4px] font-inter text-[12px] text-[#A5A5A5] ${i ? "pt-[10px]" : ""}`}
          >
            {row.label}
          </li>
        ) : (
          <li key={`${row.group}-${row.label}`} className="px-[15px] py-[4px] font-inter text-[14px] text-[#262626]">
            {row.label}
          </li>
        ),
      )}
    </ul>
  );
}

export default function EditableField({
  field,
  canMoveLeft,
  canMoveRight,
  onChange,
  onDelete,
  onDuplicate,
  onAdd,
  onMoveLeft,
  onMoveRight,
  followUps,
  onFollowUp,
  onUploadMedia,
  requiredLocked = false,
  canDelete = true,
}: Props) {

  const [builtInTagsOpen, setBuiltInTagsOpen] = useState(false);
  const type = field.type === MEDIA_TYPE ? MEDIA_TYPE : normalizeType(field.type);
  const options = field.options ?? [];
  const question = type !== MEDIA_TYPE && isQuestionType(type);
  const fixedWidth = question && !["long_text", "file", "image"].includes(type);
  const hasSideMenu = question || type === "plain_text";
  const followProps = onFollowUp ? { followUps, onFollowUp } : {};

  const setOptions = (next: string[]) => onChange({ options: next });
  const setOption = (i: number, value: string) => setOptions(options.map((o, j) => (j === i ? value : o)));
  const removeOption = (i: number) => setOptions(options.filter((_, j) => j !== i));
  const addOption = () => setOptions([...options, `Option ${options.length + 1}`]);

  // Merch: built-in defaults stay locked; only organizer-added options are editable
  const isMerchDefault = (o: string) => (MERCH_COMMON_DEFAULTS as readonly string[]).includes(o);
  const merchDefaults = options.filter(isMerchDefault);
  const merchCustom = options.filter((o) => !isMerchDefault(o));
  const setMerchCustom = (next: string[]) => setOptions([...merchDefaults, ...next]);

  const changeType = (next: string) => {
    const updates: Partial<Field> = { type: next };
    if (OPTION_TYPES.has(next) && options.length === 0) updates.options = ["Option 1"];
    if (next === "long_text" && !field.wordLimit) updates.wordLimit = DEFAULT_WORD_LIMIT;
    onChange(updates);
  };

  // Locked questions (invoice identity fields): no type change, duplicate or move
  const menuLocked = requiredLocked || !canDelete;

  const actions = menuLocked ? (
    <button
      type="button"
      disabled
      aria-label="Question options unavailable"
      title="This question can't be changed"
      className="flex h-[24px] w-[24px] cursor-not-allowed items-center justify-center text-[#D3D3D3]"
    >
      <MoreVertical className="h-[18px] w-[18px]" strokeWidth={1.5} />
    </button>
  ) : (
    <FieldActionsMenu
      currentType={type}
      canChangeType={question}
      onChangeType={changeType}
      onDuplicate={onDuplicate}
      canMoveLeft={canMoveLeft}
      canMoveRight={canMoveRight}
      onMoveLeft={onMoveLeft}
      onMoveRight={onMoveRight}
    />
  );

  /** Sits on the right of the "Required" row */
  const footerExtra =
    type === "long_text" ? (
      <label className="flex cursor-text items-center gap-[6px] font-inter text-[12px] text-[#A5A5A5]">
        <WordLimitInput
          value={field.wordLimit ?? DEFAULT_WORD_LIMIT}
          onChange={(wordLimit) => onChange({ wordLimit })}
        />
        word limit
      </label>
    ) : type === "file" ? (
      <FileTypeMenu value={field.acceptTypes ?? []} onChange={(acceptTypes) => onChange({ acceptTypes })} />
    ) : null;

  const renderBody = () => {
    switch (type) {
      case "short_text": {
        const konfolio = isKonfolioLinkField(field);
        return (
          <>
            <div className={PREVIEW_BOX}>{field.placeholder || (konfolio ? "https://konfolio.com/" : "")}</div>
            {konfolio && <p className={`${HELP_TEXT} mt-[4px]`}>Konfolio does not show preview of external portfolios.</p>}
          </>
        );
      }

      case "long_text":
        return <div className="h-[120px] w-full rounded-[8px] border border-[#A5A5A5]/50 bg-white" />;

      case "date":
        return (
          <div className={PREVIEW_BOX}>
            MM / DD / YYYY
            <Calendar aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
          </div>
        );

      case "radio":
      case "checkbox":
        return (
          <OptionList
            mark={type}
            options={options}
            onSet={setOption}
            onRemove={removeOption}
            onAdd={addOption}
            {...(type === "radio" ? followProps : {})}
          />
        );

      case "dropdown":
        return (
          <>
            <div className={PREVIEW_BOX}>
              Select
              <ChevronDown aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
            </div>
            {isMerchandiseField(field) ? (
              <div className="mt-[8px] flex max-w-[450px] flex-col gap-[8px]">
                <button
                  type="button"
                  aria-expanded={builtInTagsOpen}
                  onClick={() => setBuiltInTagsOpen((v) => !v)}
                  className={`flex cursor-pointer items-center justify-between rounded-[4px] outline-none focus-visible:ring-2 focus-visible:ring-[#262626]/30 ${OPTION_TEXT}`}
                >
                  Built-in Tags
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-4 w-4 transition-transform ${builtInTagsOpen ? "rotate-180" : ""}`}
                    strokeWidth={1.5}
                  />
                </button>

                {builtInTagsOpen && <MerchCategoryList />}

                <OptionList
                  options={merchCustom}
                  onSet={(i, v) => setMerchCustom(merchCustom.map((o, j) => (j === i ? v : o)))}
                  onRemove={(i) => setMerchCustom(merchCustom.filter((_, j) => j !== i))}
                  onAdd={() => setMerchCustom([...merchCustom, `Option ${merchCustom.length + 1}`])}
                />
              </div>
            ) : (
              // dropdown, non-merch branch
              <div className="mt-[8px]">
                <OptionList options={options} onSet={setOption} onRemove={removeOption} onAdd={addOption} {...followProps} />
              </div>
            )}
          </>
        );

      case "image":
      case "file":
        return (
          <div className="flex h-[140px] w-full flex-col items-center justify-center gap-[8px] rounded-[15px] border border-dashed border-[#A5A5A5] bg-white text-center font-inter text-[14px] leading-[140%] text-[#A5A5A5]">
            <ExportIcon width={40} height={40} className="h-10 w-10 shrink-0" />
            <span>Applicants upload {type === "image" ? "an image" : "a file"} here</span>
          </div>
        );

      case MEDIA_TYPE:
        return (
          <div className="relative">
            <MediaEditor url={field.placeholder} name={field.label} onUpload={onUploadMedia} onChange={onChange} />
            <div className={`absolute left-full top-0 z-10 flex flex-col items-center gap-[16px] pl-[16px] ${REVEAL}`}>
              {actions}
              <button
                type="button"
                aria-label="Delete image or file"
                onClick={onDelete}
                className="flex h-[24px] w-[24px] cursor-pointer items-center justify-center text-[#A5A5A5] transition-colors hover:text-[#FF4603]"
              >
                <Trash2 className="h-[18px] w-[18px]" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        );

      case "plain_text":
        return <BodyTextEditor field={field} onChange={onChange} />;

      case "divider":
        return (
          <div className="relative py-[12px]">
            <hr className="m-0 w-full border-0 border-t border-[#d3d3d3]" />
            <div
              className={`absolute left-full top-1/2 z-10 flex -translate-y-1/2 items-center gap-[8px] pl-[8px] ${REVEAL}`}
            >
              <AddFieldMenu
                onSelect={onAdd}
                label="Add question below divider"
                triggerClassName="text-[#A5A5A5] hover:text-[#262626]"
              />
              <button
                type="button"
                aria-label="Delete divider"
                onClick={onDelete}
                className="flex h-[24px] w-[24px] cursor-pointer items-center justify-center text-[#262626] transition-colors hover:text-[#FF4603]"
              >
                <Trash2 className="h-[20px] w-[20px]" strokeWidth={1.5} />
              </button>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className={`group/field relative ${fixedWidth ? "md:w-[450px] md:max-w-full" : ""}`}>
      {question && (
        <div className="mb-[8px] flex min-w-0 items-start">
          <RichTextInput
            value={field.label}
            onChange={(label) => onChange({ label })}
            placeholder="Question"
            ariaLabel="Question"
            singleLine
            className={`min-w-[3ch] ${LABEL}`}
          />
          {field.required && <span className={`ml-[5px] shrink-0 ${ASTERISK}`}>*</span>}
        </div>
      )}

      {renderBody()}

      {question && (
        <div className={`mt-[12px] flex items-center justify-between gap-[12px] ${REVEAL}`}>
          <RequiredToggle
            checked={requiredLocked || Boolean(field.required)}
            disabled={requiredLocked}
            onChange={(required) => onChange({ required })}
          />
          {footerExtra}
        </div>
      )}

      {/* ⋮ beside the label, + beside the input, delete beside "Required" */}
      {hasSideMenu && (
        <div className={`absolute left-full top-0 z-10 flex flex-col items-center gap-[16px] pl-[16px] ${REVEAL}`}>
          {actions}
          <AddFieldMenu onSelect={onAdd} label="Add question next to this one" exclude={["divider"]} />
          <button
            type="button"
            aria-label={canDelete ? "Delete question" : "This question can't be deleted"}
            title={canDelete ? undefined : "This question can't be deleted"}
            disabled={!canDelete}
            onClick={onDelete}
            className="flex h-[24px] w-[24px] cursor-pointer items-center justify-center text-[#A5A5A5] transition-colors hover:text-[#FF4603] disabled:cursor-not-allowed disabled:text-[#D3D3D3] disabled:hover:text-[#D3D3D3]"
          >
            <Trash2 className="h-[18px] w-[18px]" strokeWidth={1.5} />
          </button>
        </div>
      )}
    </div>
  );
}