"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AlignJustify,
  ArrowLeft,
  ArrowRight,
  Calendar,
  CheckCheck,
  ChevronDown,
  CircleChevronDown,
  CircleDot,
  Copy,
  Image as ImageIcon,
  LetterText,
  Minus,
  MoreVertical,
  Plus,
  Type,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { COMMON_QUESTIONS, type CommonQuestionId } from "@/lib/formFieldPresets";

export type AddChoice = { kind: "type"; type: string } | { kind: "preset"; id: CommonQuestionId };

const TYPE_ICONS: Record<string, LucideIcon> = {
  short_text: Type,
  long_text: LetterText,
  date: Calendar,
  dropdown: CircleChevronDown,
  radio: CircleDot,
  checkbox: CheckCheck,
  plain_text: AlignJustify,
  image: ImageIcon, // legacy
  media: ImageIcon,
  file: Upload,
  divider: Minus,
};

type CommonQuestion = (typeof COMMON_QUESTIONS)[number];

/** Presets the + menu offers; the editor passes only the ones missing from the form */
const CommonQuestionsContext = createContext<readonly CommonQuestion[]>(COMMON_QUESTIONS);
export const CommonQuestionsProvider = CommonQuestionsContext.Provider;

/* ---------- Building blocks ---------- */
type Align = "left" | "right" | "side" | "center";

const POPOVER_POSITION: Record<Align, string> = {
  left: "left-0 top-full mt-[6px]",
  right: "right-0 top-full mt-[6px]",
  side: "left-full top-0 ml-[12px]",
  center: "left-1/2 top-full mt-[6px] -translate-x-1/2",
};

function MenuPopover({
  label,
  icon,
  align = "right",
  triggerClassName = "text-[#A5A5A5] hover:text-[#262626]",
  children,
}: {
  label: string;
  icon: ReactNode;
  align?: Align;
  triggerClassName?: string;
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
        className={`flex h-[24px] w-[24px] cursor-pointer items-center justify-center transition-colors ${triggerClassName}`}
      >
        {icon}
      </button>
      {open && (
        <div
          role="menu"
          className={`absolute z-40 max-h-[70vh] w-[240px] overflow-y-auto rounded-[15px] bg-white py-[10px] shadow-[2px_4px_25px_rgba(0,0,0,0.12)] ${POPOVER_POSITION[align]}`}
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
  disabled = false,
  indent = false,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  indent?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full cursor-pointer items-center gap-[12px] py-[6px] pr-[15px] text-left font-inter text-[15px] leading-[140%] text-[#262626] transition-colors hover:bg-black/[0.03] disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent ${
        indent ? "pl-[40px]" : "pl-[15px]"
      }`}
    >
      <Icon aria-hidden="true" className="h-[15px] w-[15px] shrink-0 text-[#A5A5A5]" strokeWidth={1.5} />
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
    ["file", "Import File"],
  ],
  [
    ["dropdown", "Dropdown Select"],
    ["radio", "Radio Select"],
    ["checkbox", "Multiple Select"],
  ],
  [
    ["plain_text", "Body Text"],
    ["media", "Image / File"],
    ["divider", "Divider"],
  ],
];

export function AddFieldMenu({
  onSelect,
  label = "Add question below",
  align = "right",
  triggerClassName = "text-[#262626] transition-opacity hover:opacity-70",
  exclude = [],
}: {
  onSelect: (choice: AddChoice) => void;
  label?: string;
  align?: Align;
  triggerClassName?: string;
  /** Field types to leave out of this menu */
  exclude?: readonly string[];
}) {
  const [commonOpen, setCommonOpen] = useState(true);
  const commonQuestions = useContext(CommonQuestionsContext);
  const sections = ADD_SECTIONS.map((s) => s.filter(([type]) => !exclude.includes(type))).filter(
    (s) => s.length > 0,
  );

  return (
    <MenuPopover
      label={label}
      align={align}
      triggerClassName={triggerClassName}
      icon={<Plus className="h-[18px] w-[18px]" strokeWidth={1.5} />}
    >
      {(close) => (
        <>
          {sections.map((section, i) => (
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

          {commonQuestions.length > 0 && (
            <>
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
                commonQuestions.map((q) => (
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
        </>
      )}
    </MenuPopover>
  );
}

/* ---------- Field actions (⋮): type changes + duplicate ---------- */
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
  onChangeType,
  onDuplicate,
  canMoveLeft = false,
  canMoveRight = false,
  onMoveLeft,
  onMoveRight,
  align = "side",
}: {
  currentType: string;
  canChangeType: boolean;
  onChangeType: (type: string) => void;
  onDuplicate: () => void;
  canMoveLeft?: boolean;
  canMoveRight?: boolean;
  onMoveLeft?: () => void;
  onMoveRight?: () => void;
  align?: Align;
}) {
  return (
    <MenuPopover
      label="Question options"
      align={align}
      icon={<MoreVertical className="h-[18px] w-[18px]" strokeWidth={1.5} />}
    >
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
            {onMoveLeft && (
              <MenuItem icon={ArrowLeft} label="Move Left" disabled={!canMoveLeft} onClick={run(onMoveLeft)} />
            )}
            {onMoveRight && (
              <MenuItem icon={ArrowRight} label="Move Right" disabled={!canMoveRight} onClick={run(onMoveRight)} />
            )}
          </>
        );
      }}
    </MenuPopover>
  );
}