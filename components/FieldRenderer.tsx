"use client";

import { useEffect, useId, useState } from "react";
import MerchTagsField from "@/components/fields/MerchTagsField";
import KonfolioLinkPreview from "@/components/forms/KonfolioLinkPreview";
import { RichText } from "@/components/forms/RichText";
import ExportIcon from "@/components/icons/ExportIcon";

export type Field = {
  id: string;
  type: string;
  label: string;
  field_key?: string;
  required: boolean;
  placeholder?: string;
  options?: string[];
  page?: number;
  conditional?: { fieldKey: string; value: string } | null;
  /** Body text style */
  textStyle?: "heading" | "body";
  /** Layout: unset = half for single-line inputs, full for everything else */
  width?: "half" | "full";
  /** Consecutive fields with the same group share a block */
  group?: string;
  /** Long response limit */
  wordLimit?: number;
  /** Import File: allowed type ids; empty/unset = any file */
  acceptTypes?: string[];
};

export const DEFAULT_WORD_LIMIT = 300;

/** Organizer-supplied image or file shown on the form. URL lives in `placeholder`, file name in `label`. */
export const MEDIA_TYPE = "media" as const;

export const isImageUrl = (url: string) => /\.(png|jpe?g|gif|webp|avif|svg|bmp)(\?.*)?$/i.test(url);

const FULL_WIDTH_TYPES = new Set([
  "long_text",
  "textarea",
  "radio",
  "single_choice",
  "multiple_choice",
  "checkbox",
  "multi_choice",
  "plain_text",
  "image",
  "file",
  "divider",
  "media",
]);

export function isMerchandiseField(field: Field) {
  if (field.field_key === "merchandise") return true;
  return field.label.trim().toLowerCase() === "your merchandise";
}

export function isKonfolioLinkField(field: Field) {
  if (field.field_key === "konfolio_link") return true;
  return field.label.trim().toLowerCase() === "konfolio link";
}

/** Whether the field spans both columns on desktop */
export function isFullWidth(field: Field) {
  if (field.width) return field.width === "full";
  return FULL_WIDTH_TYPES.has(field.type);
}

export const countWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** Keeps the first `limit` words, preserving the original spacing */
function clampWords(text: string, limit: number) {
  const re = /\S+/g;
  let match: RegExpExecArray | null;
  let count = 0;
  while ((match = re.exec(text))) {
    count++;
    if (count === limit) return text.slice(0, match.index + match[0].length);
  }
  return text;
}

export const FILE_TYPES = [
  { id: "png", label: "PNG", accept: ".png,image/png" },
  { id: "jpg", label: "JPG", accept: ".jpg,.jpeg,image/jpeg" },
  { id: "gif", label: "GIF", accept: ".gif,image/gif" },
  { id: "svg", label: "SVG", accept: ".svg,image/svg+xml" },
  { id: "webp", label: "WEBP", accept: ".webp,image/webp" },
  { id: "pdf", label: "PDF", accept: ".pdf,application/pdf" },
  { id: "pptx", label: "PPTX", accept: ".ppt,.pptx" },
  { id: "mp4", label: "MP4", accept: ".mp4,video/mp4" },
  { id: "mov", label: "MOV", accept: ".mov,video/quicktime" },
  { id: "mp3", label: "MP3", accept: ".mp3,audio/mpeg" },
  { id: "wav", label: "WAV", accept: ".wav,audio/wav" },
  { id: "zip", label: "ZIP", accept: ".zip,application/zip" },
] as const;

export const fileTypeLabels = (ids?: string[]) =>
  FILE_TYPES.filter((t) => ids?.includes(t.id)).map((t) => t.label);

const acceptAttr = (ids?: string[]) =>
  ids?.length ? FILE_TYPES.filter((t) => ids.includes(t.id)).map((t) => t.accept).join(",") : undefined;

/** Same rules the browser uses for `accept` */
const matchesAccept = (file: File, accept?: string) =>
  !accept ||
  accept.split(",").some((token) => {
    const t = token.trim().toLowerCase();
    if (t.startsWith(".")) return file.name.toLowerCase().endsWith(t);
    if (t.endsWith("/*")) return file.type.startsWith(t.slice(0, -1));
    return file.type === t;
  });

/* ---------- Shared styles ---------- */
const LABEL = "font-inter text-[17px] leading-[140%] text-[#262626]";
const INPUT =
  "h-[40px] w-full rounded-[8px] border border-[#A5A5A5]/50 bg-white px-[16px] font-inter text-[15px] leading-[140%] text-[#262626] placeholder:text-[#A5A5A5] outline-none transition-colors focus:border-[#262626]/60";
const TEXTAREA =
  "h-[120px] w-full resize-none rounded-[8px] border border-[#A5A5A5]/50 bg-white px-[16px] py-[12px] font-inter text-[15px] leading-[140%] text-[#262626] placeholder:text-[#A5A5A5] outline-none transition-colors focus:border-[#262626]/60";
const OPTION_TEXT = "font-inter text-[15px] leading-[140%] text-[#262626]";
const HELP_TEXT = "m-0 font-inter text-[12px] leading-[130%] text-[#A5A5A5]";
const FOCUS_RING =
  "peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#262626]";

function LabelText({ field }: { field: Field }) {
  return (
    <>
      <RichText html={field.label} />
      {field.required && <span className="ml-[5px] text-[#DC2626]">*</span>}
    </>
  );
}

/* ---------- Icons ---------- */
function ChevronDown({ className = "" }: { className?: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M4 6l4 4 4-4" stroke="#A5A5A5" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg width="36" height="40" viewBox="0 0 36 40" fill="none" aria-hidden="true">
      <path d="M4 2h18l10 10v24a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" stroke="#A5A5A5" strokeWidth="2" />
      <path d="M22 2v10h10M10 22h16M10 29h10" stroke="#A5A5A5" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/* ---------- Upload box (image / file) ---------- */
function UploadBox({
  id,
  kind,
  value,
  onChange,
  accept,
}: {
  id: string;
  kind: "image" | "file";
  value: unknown;
  onChange: (file: File) => void;
  accept?: string;
}) {
  const [dragOver, setDragOver] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const file = value instanceof File ? value : null;
  // Autofill can supply an already-uploaded URL
  const existingUrl = typeof value === "string" && value ? value : null;

  useEffect(() => {
    if (!file || kind !== "image") {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file, kind]);

  const imageSrc = kind === "image" ? (previewUrl ?? existingUrl) : null;
  const fileName = file?.name ?? existingUrl?.split("/").pop() ?? null;
  const allowed = kind === "image" ? "image/*" : accept;
  const accepts = (f: File) => matchesAccept(f, allowed);

  return (
    <label
      htmlFor={id}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const dropped = e.dataTransfer.files?.[0];
        if (!dropped) return;
        if (accepts(dropped)) onChange(dropped);
        else alert("That file type isn't accepted for this question.");
      }}
      className={`relative flex h-[140px] w-full cursor-pointer flex-col items-center justify-center gap-[8px] overflow-hidden rounded-[15px] border bg-white transition-colors ${
        dragOver ? "border-[#262626]" : "border-[#E5E5E5] hover:border-[#A5A5A5]"
      }`}
    >
      {imageSrc ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- blob URLs */}
          <img src={imageSrc} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <span className="sr-only">Change image</span>
        </>
      ) : fileName ? (
        <>
          <FileIcon />
          <span className="flex max-w-[80%] flex-col items-center font-inter text-[14px] leading-[140%] text-[#A5A5A5]">
            <span className="max-w-full truncate">{fileName}</span>
            <span className="underline">Change file</span>
          </span>
        </>
      ) : (
        <>
          <ExportIcon width={40} height={40} className="shrink-0" style={{ color: "#A5A5A5" }} />
          <span className="text-center font-inter text-[14px] leading-[140%] text-[#A5A5A5]">
            Drop your {kind} here or
            <br />
            <span className="underline">browse files</span>
          </span>
        </>
      )}

      <input
        id={id}
        type="file"
        accept={allowed}
        className="sr-only"
        onChange={(e) => {
          const picked = e.target.files?.[0];
          if (picked) onChange(picked);
          e.target.value = "";
        }}
      />
    </label>
  );
}

/* ---------- Renderer ---------- */
export default function FieldRenderer({
  field,
  value,
  onChange,
}: {
  field: Field;
  value: any;
  onChange: (val: any) => void;
}) {
  const id = useId();

  const label = (
    <label htmlFor={id} className={LABEL}>
      <LabelText field={field} />
    </label>
  );

  if (field.type === MEDIA_TYPE) {
    const url = field.placeholder;
    if (!url) return null;
    if (isImageUrl(url)) {
      // eslint-disable-next-line @next/next/no-img-element -- keeps the image's own aspect ratio
      return <img src={url} alt="" className="block h-auto w-full rounded-[15px]" />;
    }
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-[12px] rounded-[15px] border border-[#E5E5E5] bg-white px-[20px] py-[16px] transition-colors hover:border-[#A5A5A5]"
      >
        <FileIcon />
        <span className="min-w-0 flex-1 truncate font-inter text-[15px] text-[#262626]">
          {field.label || "Attached file"}
        </span>
        <span className="shrink-0 font-inter text-[13px] text-[#A5A5A5] underline">Open</span>
      </a>
    );
  }

  // Body text: content lives in placeholder (set in the editor)
  if (field.type === "plain_text") {
    const text = field.placeholder || (field.label !== "Body Text" ? field.label : "");
    if (!text) return null;
    return field.textStyle === "heading" ? (
      <RichText
        as="h3"
        html={text}
        className="m-0 whitespace-pre-line font-inter text-[20px] font-normal leading-[140%] text-[#262626]"
      />
    ) : (
      <RichText
        as="p"
        html={text}
        className="m-0 whitespace-pre-line font-inter text-[15px] leading-[140%] text-[#262626]"
      />
    );
  }

  if (field.type === "divider") {
    return <hr className="m-0 w-full border-0 border-t border-[#999999]" />;
  }

  if (field.type === "short_text" || field.type === "text") {
    const konfolio = isKonfolioLinkField(field);
    return (
      <div className="flex flex-col gap-[8px]">
        {label}
        <input
          id={id}
          type="text"
          inputMode={konfolio ? "url" : undefined}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={field.placeholder || (konfolio ? "https://konfolio.com/" : "")}
          className={INPUT}
        />
        {konfolio && <KonfolioLinkPreview value={value} />}
      </div>
    );
  }

  if (field.type === "long_text" || field.type === "textarea") {
    const text = typeof value === "string" ? value : "";
    const limit = field.wordLimit ?? DEFAULT_WORD_LIMIT;
    return (
      <div className="flex flex-col gap-[8px]">
        {label}
        <textarea
          id={id}
          value={text}
          onChange={(e) => {
            const next = e.target.value;
            onChange(countWords(next) > limit ? clampWords(next, limit) : next);
          }}
          placeholder={field.placeholder ?? ""}
          className={TEXTAREA}
        />
        <p aria-live="polite" className={`${HELP_TEXT} self-end`}>
          {countWords(text)} / {limit} words
        </p>
      </div>
    );
  }

  if (field.type === "radio" || field.type === "single_choice" || field.type === "multiple_choice") {
    return (
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className={`${LABEL} mb-[8px] p-0`}>
          <LabelText field={field} />
        </legend>
        <div className="flex flex-col gap-[8px]">
          {(field.options ?? []).map((opt) => {
            const checked = value === opt;
            return (
              <label key={opt} className="flex cursor-pointer items-center gap-[8px]">
                <input
                  type="radio"
                  name={id}
                  value={opt}
                  checked={checked}
                  onChange={() => onChange(opt)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-full border border-[#262626] ${FOCUS_RING}`}
                >
                  {checked && <span className="h-[10px] w-[10px] rounded-full bg-[#262626]" />}
                </span>
                <span className={OPTION_TEXT}>{opt}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
    );
  }

  if (field.type === "checkbox" || field.type === "multi_choice") {
    const selected: string[] = Array.isArray(value) ? value : [];
    return (
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className={`${LABEL} mb-[8px] p-0`}>
          <LabelText field={field} />
        </legend>
        <div className="flex flex-col gap-[8px]">
          {(field.options ?? []).map((opt) => {
            const checked = selected.includes(opt);
            return (
              <label key={opt} className="flex cursor-pointer items-center gap-[8px]">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => onChange(checked ? selected.filter((s) => s !== opt) : [...selected, opt])}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-[3px] border ${FOCUS_RING} ${
                    checked ? "border-[#262626] bg-[#262626]" : "border-[#262626] bg-white"
                  }`}
                >
                  {checked && (
                    <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                      <path d="M2 6l3 3 5-5" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </span>
                <span className={OPTION_TEXT}>{opt}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
    );
  }

  if ((field.type === "dropdown" || field.type === "select") && isMerchandiseField(field)) {
    return <MerchTagsField label={label} options={field.options} value={value} onChange={onChange} />;
  }

  if (field.type === "dropdown" || field.type === "select") {
    return (
      <div className="flex flex-col gap-[8px]">
        {label}
        <div className="relative">
          <select
            id={id}
            value={value ?? ""}
            onChange={(e) => onChange(e.target.value)}
            className={`${INPUT} cursor-pointer appearance-none pr-[40px] ${value ? "" : "text-[#A5A5A5]"}`}
          >
            <option value="" disabled>
              Select
            </option>
            {(field.options ?? []).map((opt) => (
              <option key={opt} value={opt} className="text-[#262626]">
                {opt}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-[16px] top-1/2 -translate-y-1/2" />
        </div>
      </div>
    );
  }

  if (field.type === "date") {
    return (
      <div className="flex flex-col gap-[8px]">
        {label}
        <input
          id={id}
          type="date"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          className={`${INPUT} ${value ? "" : "text-[#A5A5A5]"}`}
        />
      </div>
    );
  }

  if (field.type === "image" || field.type === "file") {
    const labels = field.type === "file" ? fileTypeLabels(field.acceptTypes) : [];
    return (
      <div className="flex flex-col gap-[8px]">
        {label}
        <UploadBox id={id} kind={field.type} value={value} onChange={onChange} accept={acceptAttr(field.acceptTypes)} />
        {labels.length > 0 && <p className={HELP_TEXT}>Accepted: {labels.join(", ")}</p>}
      </div>
    );
  }

  return null;
}