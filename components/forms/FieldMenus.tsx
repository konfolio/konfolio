"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlignJustify,
  AlignLeft,
  Calendar,
  CheckCheck,
  ChevronDown,
  CircleDot,
  Copy,
  Image as ImageIcon,
  Minus,
  MoreVertical,
  Plus,
  Trash2,
  Type,
  Unlock,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { COMMON_QUESTIONS, type CommonQuestionId } from "@/lib/formFieldPresets";

export type AddChoice = { kind: "type"; type: string } | { kind: "preset"; id: CommonQuestionId };

const TYPE_ICONS: Record<string, LucideIcon> = {
  short_text: Type,
  long_text: AlignLeft,
  date: Calendar,
  dropdown: ChevronDown,
  radio: CircleDot,
  checkbox: CheckCheck,
  plain_text: AlignJustify,
  image: ImageIcon,
  file: Upload,
  divider: Minus,
};

/* ---------- Building blocks ---------- */
function MenuPopover({
  label,
  icon,
  align = "right",
  children,
}: {
  label: string;
  icon: ReactNode;
  align?: "left" | "right";
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex h-[24px] w-[24px] cursor-pointer items-center justify-center text-[#A5A5A5] transition-colors hover:text-[#262626]"
      >
        {icon}
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute top-full z-40 mt-[6px] max-h-[70vh] w-[240px] overflow-y-auto rounded-[15px] bg-white py-[10px] shadow-[2px_4px_25px_rgba(0,0,0,0.12)] ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

function MenuItem({
  icon: Icon,
  label,
  onClick,
  danger = false,
  disabled = false,
  indent = false,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
  indent?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full cursor-pointer items-center gap-[12px] py-[6px] pr-[15px] text-left font-inter text-[15px] leading-[140%] transition-colors hover:bg-black/[0.03] disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent ${
        indent ? "pl-[40px]" : "pl-[15px]"
      } ${danger ? "text-[#FF4603]" : "text-[#262626]"}`}
    >
      <Icon aria-hidden="true" className={`h-[15px] w-[15px] shrink-0 ${danger ? "" : "text-[#A5A5A5]"}`} strokeWidth={1.5} />
      {label}
    </button>
  );
}

const MenuDivider = () => <div role="separator" className="mx-[15px] my-[8px] border-t border-[#E5E5E5]" />;

export function IconButton({
  label,
  onClick,
  disabled = false,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-[24px] w-[24px] cursor-pointer items-center justify-center text-[#262626] transition-opacity hover:opacity-70 disabled:cursor-not-allowed disabled:text-[#D3D3D3] disabled:hover:opacity-100"
    >
      {children}
    </button>
  );
}

/* ---------- Add field (+) ---------- */
const ADD_SECTIONS: [string, string][][] = [
  [
    ["short_text", "Short Response"],
    ["long_text", "Long Response"],
    ["date", "Date Input"],
  ],
  [
    ["dropdown", "Dropdown Select"],
    ["radio", "Radio Select"],
    ["checkbox", "Multiple Select"],
  ],
  [
    ["plain_text", "Body Text"],
    ["image", "Image"],
    ["file", "Import File"],
    ["divider", "Divider"],
  ],
];

export function AddFieldMenu({
  onSelect,
  label = "Add question below",
  align = "right",
}: {
  onSelect: (choice: AddChoice) => void;
  label?: string;
  align?: "left" | "right";
}) {
  const [commonOpen, setCommonOpen] = useState(false);

  return (
    <MenuPopover label={label} align={align} icon={<Plus className="h-[18px] w-[18px]" strokeWidth={1.5} />}>
      {(close) => (
        <>
          {ADD_SECTIONS.map((section, i) => (
            <div key={i}>
              {i > 0 && <MenuDivider />}
              {section.map(([type, text]) => (
                <MenuItem
                  key={type}
                  icon={TYPE_ICONS[type]}
                  label={text}
                  onClick={() => {
                    onSelect({ kind: "type", type });
                    close();
                  }}
                />
              ))}
            </div>
          ))}
          <MenuDivider />
          <button
            type="button"
            aria-expanded={commonOpen}
            onClick={() => setCommonOpen((v) => !v)}
            className="flex w-full cursor-pointer items-center gap-[12px] px-[15px] py-[6px] text-left font-inter text-[15px] leading-[140%] text-[#262626] hover:bg-black/[0.03]"
          >
            <ChevronDown
              aria-hidden="true"
              className={`h-[15px] w-[15px] text-[#A5A5A5] transition-transform ${commonOpen ? "" : "-rotate-90"}`}
              strokeWidth={1.5}
            />
            Common Questions
          </button>
          {commonOpen &&
            COMMON_QUESTIONS.map((q) => (
              <MenuItem
                key={q.id}
                indent
                icon={TYPE_ICONS[q.type]}
                label={q.label}
                onClick={() => {
                  onSelect({ kind: "preset", id: q.id });
                  close();
                }}
              />
            ))}
        </>
      )}
    </MenuPopover>
  );
}

/* ---------- Field actions (⋮) ---------- */
const TYPE_ACTIONS: [string, string][] = [
  ["short_text", "Make Short Response"],
  ["long_text", "Make Long Response"],
  ["date", "Make Date Input"],
  ["radio", "Make Radio"],
  ["checkbox", "Make Checkbox"],
  ["dropdown", "Make Dropdown"],
];

export function FieldActionsMenu({
  currentType,
  canChangeType,
  canToggleRequired,
  canDelete,
  required,
  onChangeType,
  onDuplicate,
  onToggleRequired,
  onDelete,
}: {
  currentType: string;
  canChangeType: boolean;
  canToggleRequired: boolean;
  canDelete: boolean;
  required: boolean;
  onChangeType: (type: string) => void;
  onDuplicate: () => void;
  onToggleRequired: () => void;
  onDelete: () => void;
}) {
  return (
    <MenuPopover label="Question options" icon={<MoreVertical className="h-[18px] w-[18px]" strokeWidth={1.5} />}>
      {(close) => {
        const run = (fn: () => void) => () => {
          fn();
          close();
        };
        return (
          <>
            {canChangeType && (
              <>
                {TYPE_ACTIONS.map(([type, text]) => (
                  <MenuItem
                    key={type}
                    icon={TYPE_ICONS[type]}
                    label={text}
                    disabled={type === currentType}
                    onClick={run(() => onChangeType(type))}
                  />
                ))}
                <MenuDivider />
              </>
            )}
            <MenuItem icon={Copy} label="Duplicate" onClick={run(onDuplicate)} />
            {canToggleRequired && (
              <MenuItem icon={Unlock} label={required ? "Make Optional" : "Make Required"} onClick={run(onToggleRequired)} />
            )}
            <MenuItem icon={Trash2} label="Delete" danger disabled={!canDelete} onClick={run(onDelete)} />
          </>
        );
      }}
    </MenuPopover>
  );
}