"use client";

import { useState } from "react";
import { Calendar, ChevronDown, FileText, Image as ImageIcon, Trash2 } from "lucide-react";
import { AddFieldMenu, FieldActionsMenu, IconButton, type AddChoice } from "@/components/forms/FieldMenus";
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
const REVEAL =
  "opacity-0 transition-opacity group-hover/field:opacity-100 focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100";

type Props = {
  field: Field;
  isProtected: boolean;
  /** "side": show + beside the field. "label": no + (fields inside a group use the group rail) */
  controls?: "side" | "label";
  onChange: (updates: Partial<Field>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onAdd: (choice: AddChoice) => void;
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
}: {
  mark?: "radio" | "checkbox";
  options: string[];
  onSet: (index: number, value: string) => void;
  onRemove: (index: number) => void;
  onAdd: () => void;
}) {
  return (
    <div className="flex max-w-[450px] flex-col gap-[8px]">
      {options.map((opt, i) => (
        <div key={i} className="group/opt flex items-center gap-[8px]">
          {mark && <OptionMark type={mark} />}
          <input
            value={opt}
            onChange={(e) => onSet(i, e.target.value)}
            placeholder="Option"
            aria-label={`Option ${i + 1}`}
            className={`min-w-0 flex-1 bg-transparent outline-none placeholder:text-[#D3D3D3] ${OPTION_TEXT}`}
          />
          <button
            type="button"
            aria-label={`Delete option ${i + 1}`}
            onClick={() => onRemove(i)}
            className="shrink-0 cursor-pointer text-[#262626] opacity-0 transition-opacity hover:text-[#FF4603] focus-visible:opacity-100 group-hover/opt:opacity-100"
          >
            <Trash2 className="h-4 w-4" strokeWidth={1.5} />
          </button>
        </div>
      ))}
      <button type="button" onClick={onAdd} className={`flex cursor-pointer items-center gap-[8px] text-left ${GHOST}`}>
        {mark ? <OptionMark type={mark} faded /> : <span aria-hidden="true">+</span>}
        Add Option
      </button>
    </div>
  );
}

export default function EditableField({
  field,
  isProtected,
  controls = "side",
  onChange,
  onDelete,
  onDuplicate,
  onAdd,
}: Props) {
  const [commonTagsOpen, setCommonTagsOpen] = useState(false);

  const type = normalizeType(field.type);
  const options = field.options ?? [];
  const question = isQuestionType(type);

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
      canChangeType={question && !isProtected}
      canToggleRequired={question}
      canDelete={!isProtected}
      required={field.required}
      onChangeType={changeType}
      onDuplicate={onDuplicate}
      onToggleRequired={() => onChange({ required: !field.required })}
      onDelete={onDelete}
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
            <label className="mt-[8px] flex items-center justify-end gap-[6px] font-inter text-[12px] text-[#A5A5A5]">
              <input
                type="number"
                min={1}
                value={field.wordLimit ?? ""}
                placeholder={String(DEFAULT_WORD_LIMIT)}
                onChange={(e) =>
                  onChange({ wordLimit: e.target.value === "" ? undefined : Math.max(1, Number(e.target.value)) })
                }
                className="w-[40px] border-0 border-b border-[#A5A5A5] bg-transparent text-right text-[#A5A5A5] outline-none [appearance:textfield] focus:border-[#262626] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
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
        return <OptionList mark={type} options={options} onSet={setOption} onRemove={removeOption} onAdd={addOption} />;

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
              <div className="mt-[8px]">
                <OptionList options={options} onSet={setOption} onRemove={removeOption} onAdd={addOption} />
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
              className={`min-h-[24px] min-w-0 flex-1 resize-none bg-transparent font-inter leading-[140%] outline-none placeholder:text-[#D3D3D3] [field-sizing:content] ${
                heading ? "text-[20px] text-[#262626]" : "text-[15px] text-[#A5A5A5]"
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

  // Line + up with the label row (choices, text) or the input row (inputs)
  const sideTop =
    type === "divider"
      ? "top-1/2 -translate-y-1/2"
      : type === "radio" || type === "checkbox" || type === "plain_text"
        ? "top-0 h-[24px]"
        : "top-[32px] h-[40px]";

  return (
    <div className="group/field relative">
      {question && (
        <div className="mb-[8px] flex items-center justify-between gap-[12px]">
          {/* Asterisk follows the text, same as the published form */}
          <span className="flex min-w-0 items-center">
            <InlineInput
              value={field.label}
              onChange={(label) => onChange({ label })}
              placeholder="Question"
              label="Question"
              className={LABEL}
            />
            {field.required && <span className={`ml-[5px] ${ASTERISK}`}>*</span>}
          </span>
          {/* Question options at the far right of the field */}
          <span className={`shrink-0 ${REVEAL}`}>{actions}</span>
        </div>
      )}

      {renderBody()}

      {controls === "side" && (
        // Padding (not margin) keeps hover alive while moving to the button
        <div className={`absolute left-full flex items-center gap-[8px] pl-[12px] ${sideTop} ${REVEAL}`}>
          <AddFieldMenu onSelect={onAdd} />
          {type === "divider" && (
            <IconButton label="Delete divider" onClick={onDelete}>
              <Trash2 className="h-[18px] w-[18px]" strokeWidth={1.5} />
            </IconButton>
          )}
        </div>
      )}
    </div>
  );
}