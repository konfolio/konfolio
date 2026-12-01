"use client";

import { useEffect, useState } from "react";
import { Calendar, Check, ChevronDown, CornerDownRight, FileText, Image as ImageIcon, Trash2 } from "lucide-react";
import { AddFieldMenu, FieldActionsMenu, type AddChoice } from "@/components/forms/FieldMenus";
import { DEFAULT_WORD_LIMIT, isKonfolioLinkField, isMerchandiseField } from "@/components/FieldRenderer";
import { OPTION_TYPES, isQuestionType, normalizeType, type Field } from "@/lib/formFieldPresets";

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
};

/** Text input that grows with its content */
function InlineInput({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  className: string;
}) {
  return (
    <span className="inline-grid min-w-[3ch] max-w-full">
      <span aria-hidden="true" className={`invisible col-start-1 row-start-1 whitespace-pre ${className}`}>
        {value || placeholder}
      </span>
      <input
        value={value}
        placeholder={placeholder}
        aria-label={label}
        size={1}
        onChange={(e) => onChange(e.target.value)}
        className={`col-start-1 row-start-1 w-full min-w-0 bg-transparent outline-none placeholder:text-[#A5A5A5] ${className}`}
      />
    </span>
  );
}

function OptionMark({ type, faded = false }: { type: "radio" | "checkbox"; faded?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`h-[16px] w-[16px] shrink-0 border ${type === "radio" ? "rounded-full" : "rounded-[3px]"} ${
        faded ? "border-[#D3D3D3]" : "border-[#262626]"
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
                className={`inline-flex shrink-0 cursor-pointer items-center gap-[5px] font-inter text-[12px] text-[#A5A5A5] transition-[color,opacity] hover:text-[#262626] disabled:hidden ${
                  count ? "" : "opacity-0 focus-visible:opacity-100 group-hover/opt:opacity-100"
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
function RequiredToggle({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-[8px] font-inter text-[15px] leading-[140%] text-[#A5A5A5]">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`flex h-[18px] w-[18px] items-center justify-center rounded-[4px] border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#262626]/30 ${
          checked ? "border-[#262626] bg-[#262626]" : "border-[#A5A5A5] bg-white"
        }`}
      >
        {checked && <Check className="h-[12px] w-[12px] text-white" strokeWidth={2.5} />}
      </span>
      Required
    </label>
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
}: Props) {

  const [commonTagsOpen, setCommonTagsOpen] = useState(false);
  const type = normalizeType(field.type);
  const options = field.options ?? [];
  const question = isQuestionType(type);
  const fixedWidth = question && type !== "long_text";
  const followProps = onFollowUp ? { followUps, onFollowUp } : {};

  const setOptions = (next: string[]) => onChange({ options: next });
  const setOption = (i: number, value: string) => setOptions(options.map((o, j) => (j === i ? value : o)));
  const removeOption = (i: number) => setOptions(options.filter((_, j) => j !== i));
  const addOption = () => setOptions([...options, `Option ${options.length + 1}`]);

  const changeType = (next: string) => {
    const updates: Partial<Field> = { type: next };
    if (OPTION_TYPES.has(next) && options.length === 0) updates.options = ["Option 1"];
    if (next === "long_text" && !field.wordLimit) updates.wordLimit = DEFAULT_WORD_LIMIT;
    onChange(updates);
  };

  const actions = (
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
        return (
          <>
            <div className="h-[120px] w-full rounded-[8px] border border-[#A5A5A5]/50 bg-white" />
            <label className="mt-[8px] flex cursor-text items-center justify-end gap-[6px] font-inter text-[12px] text-[#A5A5A5]">
              <WordLimitInput
                value={field.wordLimit ?? DEFAULT_WORD_LIMIT}
                onChange={(wordLimit) => onChange({ wordLimit })}
              />
              word limit
            </label>
          </>
        );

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
              <div className="mt-[8px] flex max-w-[450px] flex-col gap-[6px]">
                <button
                  type="button"
                  aria-expanded={commonTagsOpen}
                  onClick={() => setCommonTagsOpen((v) => !v)}
                  className={`flex cursor-pointer items-center justify-between ${OPTION_TEXT}`}
                >
                  Common Tags
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-4 w-4 transition-transform ${commonTagsOpen ? "rotate-180" : ""}`}
                    strokeWidth={1.5}
                  />
                </button>
                {commonTagsOpen ? (
                  <OptionList options={options} onSet={setOption} onRemove={removeOption} onAdd={addOption} />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setCommonTagsOpen(true);
                      addOption();
                    }}
                    className={`cursor-pointer text-left ${GHOST}`}
                  >
                    + Add Option
                  </button>
                )}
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
          <div className="flex h-[140px] w-full flex-col items-center justify-center gap-[8px] rounded-[15px] border border-[#E5E5E5] bg-white text-center font-inter text-[14px] leading-[140%] text-[#A5A5A5]">
            {type === "image" ? (
              <ImageIcon aria-hidden="true" className="h-10 w-10" strokeWidth={1.25} />
            ) : (
              <FileText aria-hidden="true" className="h-10 w-10" strokeWidth={1.25} />
            )}
            <span>
              Drop {type} here or
              <br />
              click to open files
            </span>
          </div>
        );

      case "plain_text": {
        const heading = field.textStyle === "heading";
        return (
          <div className="flex items-end gap-[12px] border-b border-transparent pb-[6px] transition-colors focus-within:border-[#D3D3D3] group-hover/field:border-[#D3D3D3]">
            <textarea
              value={field.placeholder}
              onChange={(e) => onChange({ placeholder: e.target.value })}
              placeholder="As the wise once said…"
              aria-label="Body text"
              rows={1}
              className={`min-h-[24px] min-w-0 flex-1 resize-none bg-transparent font-inter leading-[140%] text-[#262626] outline-none placeholder:text-[#999999] [field-sizing:content] ${
                heading ? "text-[20px]" : "text-[15px]"
              }`}
            />
            <div className={`flex shrink-0 items-center gap-[10px] font-inter text-[14px] ${REVEAL}`}>
              <button
                type="button"
                aria-label="Heading style"
                aria-pressed={heading}
                onClick={() => onChange({ textStyle: "heading" })}
                className={`cursor-pointer ${heading ? "text-[#262626]" : "text-[#A5A5A5] hover:text-[#262626]"}`}
              >
                H
              </button>
              <button
                type="button"
                aria-label="Body style"
                aria-pressed={!heading}
                onClick={() => onChange({ textStyle: "body" })}
                className={`cursor-pointer ${!heading ? "text-[#262626]" : "text-[#A5A5A5] hover:text-[#262626]"}`}
              >
                Aa
              </button>
            </div>
            {actions}
          </div>
        );
      }

      case "divider":
        return (
          <div className="py-[12px]">
            <hr className="m-0 border-0 border-t border-[#A5A5A5]" />
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className={`group/field relative ${fixedWidth ? "md:w-[450px] md:max-w-full" : ""}`}>
      {question && (
        <div className="mb-[8px] flex min-w-0 items-center">
          <InlineInput
            value={field.label}
            onChange={(label) => onChange({ label })}
            placeholder="Question"
            label="Question"
            className={LABEL}
          />
          {field.required && <span className={`ml-[5px] ${ASTERISK}`}>*</span>}
        </div>
      )}

      {renderBody()}

      {question && (
        <div className={`mt-[12px] ${REVEAL}`}>
          <RequiredToggle checked={Boolean(field.required)} onChange={(required) => onChange({ required })} />
        </div>
      )}

      {/* ⋮ beside the label, + beside the input, delete beside "Required" */}
      {question && (
        <div className={`absolute left-full top-0 z-10 flex flex-col items-center gap-[16px] pl-[16px] ${REVEAL}`}>
          {actions}
          <AddFieldMenu onSelect={onAdd} label="Add question next to this one" />
          <button
            type="button"
            aria-label="Delete question"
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