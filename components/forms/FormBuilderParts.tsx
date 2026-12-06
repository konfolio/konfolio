"use client";

import { useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Trash2 } from "lucide-react";
import { AddFieldMenu, IconButton, type AddChoice } from "@/components/forms/FieldMenus";
import { blockKey, runsBy, type Field } from "@/lib/formFieldPresets";

/* ---------- Helpers (same as the forms editor) ---------- */
export const reindex = (list: Field[]) => list.map((f, i) => (f.sortOrder === i ? f : { ...f, sortOrder: i }));

/** Blocks across the whole form; a block never spans pages */
export const toBlocks = (list: Field[]) => runsBy(list, (f) => `${f.page ?? 1}|${blockKey(f)}`);

/** Text boxes keep their own native undo while focused */
export const isTextEntry = (el: EventTarget | null) => {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el.tagName === "TEXTAREA") return true;
  return (
    el.tagName === "INPUT" &&
    !["checkbox", "radio", "button", "submit", "file", "range", "color"].includes((el as HTMLInputElement).type)
  );
};

/** Types whose single answer can trigger follow-up questions */
export const CONDITIONAL_TYPES = new Set(["radio", "dropdown"]);

export const toFieldKey = (label: string) =>
  label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "question";

export const conditionDomId = (fieldKey: string, value: string) => `cond-${fieldKey}-${encodeURIComponent(value)}`;

/** Follow-ups that hang off `parent`, optionally only for some answers */
export const childrenOf = (list: Field[], parent: Field, values?: Set<string>) =>
  parent.field_key
    ? list.filter(
        (f) => f.conditional?.fieldKey === parent.field_key && (!values || values.has(f.conditional.value)),
      )
    : [];

/* ---------- Pieces ---------- */
export function ConditionalSection({
  id,
  value,
  canRemove,
  onRemove,
  children,
}: {
  id: string;
  value: string;
  canRemove: boolean;
  onRemove: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <section id={id} className="scroll-mt-[120px] rounded-[15px] bg-white px-[25px] py-[20px]">
      <div className="flex items-center justify-between gap-[12px]">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex cursor-pointer items-center gap-[12px] font-inter text-[15px] text-[#262626]"
        >
          <ChevronDown
            aria-hidden="true"
            className={`h-[18px] w-[18px] transition-transform ${open ? "rotate-180" : ""}`}
            strokeWidth={1.5}
          />
          If “{value}”
        </button>
        {canRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="flex cursor-pointer items-center gap-[6px] font-inter text-[13px] text-[#A5A5A5] transition-colors hover:text-[#FF4603]"
          >
            <Trash2 aria-hidden="true" className="h-[15px] w-[15px]" strokeWidth={1.5} />
            Remove condition
          </button>
        )}
      </div>
      {open && <div className="mt-[30px] flex flex-col">{children}</div>}
    </section>
  );
}

/** Space between blocks; on hover shows "– – – + – – –" that opens the add menu */
export function InsertGap({ className, onAdd }: { className: string; onAdd: (choice: AddChoice) => void }) {
  return (
    <div className={`group/gap relative flex items-center ${className}`}>
      <div className="flex w-full items-center gap-[12px] opacity-0 transition-opacity focus-within:opacity-100 group-hover/gap:opacity-100 has-[[aria-expanded=true]]:opacity-100">
        <span aria-hidden="true" className="flex-1 border-t border-dashed border-[#d3d3d3]" />
        <AddFieldMenu onSelect={onAdd} label="Add section here" align="center" />
        <span aria-hidden="true" className="flex-1 border-t border-dashed border-[#d3d3d3]" />
      </div>
    </div>
  );
}

export function BlockRail({
  noun,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onDelete,
  onAdd,
}: {
  noun: "question" | "group";
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
  onAdd: (choice: AddChoice) => void;
}) {
  const icon = "h-[20px] w-[20px]";
  return (
    // Outer padding bridges the gap, so hover isn't lost on the way to the rail
    <div className="absolute left-full top-0 h-full pl-[64px] opacity-0 transition-opacity focus-within:opacity-100 group-hover/block:opacity-100 has-[[aria-expanded=true]]:opacity-100">
      <div className="flex h-full flex-col items-center justify-between border-l border-[#A5A5A5] pl-[20px]">
        <IconButton label={`Move ${noun} up`} disabled={!canMoveUp} onClick={onMoveUp}>
          <ChevronUp className={icon} strokeWidth={1.5} />
        </IconButton>
        <AddFieldMenu onSelect={onAdd} label={`Add to this ${noun}`} exclude={["divider"]} />
        <IconButton label={`Delete ${noun}`} onClick={onDelete}>
          <Trash2 className={icon} strokeWidth={1.5} />
        </IconButton>
        <IconButton label={`Move ${noun} down`} disabled={!canMoveDown} onClick={onMoveDown}>
          <ChevronDown className={icon} strokeWidth={1.5} />
        </IconButton>
      </div>
    </div>
  );
}

/* ---------- Pages ---------- */
/** Stable sort by page, so each page's questions stay together and in order */
export const sortByPage = <T extends Pick<Field, "page">>(list: T[]) =>
  [...list].sort((a, b) => (a.page ?? 1) - (b.page ?? 1));

/** Swaps two pages' questions; the list stays grouped by page */
export const swapPages = (list: Field[], a: number, b: number): Field[] =>
  sortByPage(
    list.map((f) => {
      const p = f.page ?? 1;
      if (p === a) return { ...f, page: b };
      if (p === b) return { ...f, page: a };
      return f;
    }),
  );

/** Drops `remove` (a page's questions plus their dependents) and shifts later pages down */
export const removePage = (list: Field[], page: number, remove: Set<string>): Field[] =>
  list
    .filter((f) => !remove.has(f.id))
    .map((f) => ((f.page ?? 1) > page ? { ...f, page: (f.page ?? 1) - 1 } : f));

/** Hover menu for a page number (Move Left / Move Right / Delete) */
export function PageMenu({
  side,
  canMoveLeft,
  canMoveRight,
  canDelete,
  note,
  onMoveLeft,
  onMoveRight,
  onDelete,
}: {
  side: "top" | "bottom";
  canMoveLeft: boolean;
  canMoveRight: boolean;
  canDelete: boolean;
  /** Shown as a tooltip, e.g. why Delete is off */
  note?: string;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onDelete: () => void;
}) {
  const item =
    "flex cursor-pointer items-center gap-[12px] whitespace-nowrap text-left font-inter text-[15px] text-[#262626] transition-opacity hover:opacity-70 disabled:cursor-default disabled:text-[#D3D3D3] disabled:hover:opacity-100";
  const icon = "h-[16px] w-[16px]";

  return (
    // Padding bridges the gap so hover isn't lost on the way to the menu
    <div
      className={`invisible absolute left-1/2 z-40 -translate-x-1/2 opacity-0 transition-[opacity,visibility] group-hover/page:visible group-hover/page:opacity-100 group-has-[:focus-visible]/page:visible group-has-[:focus-visible]/page:opacity-100 ${
        side === "bottom" ? "top-full pt-[12px]" : "bottom-full pb-[12px]"
      }`}
    >
      <div
        role="menu"
        aria-label="Page options"
        title={note}
        className="relative flex flex-col gap-[16px] rounded-[15px] bg-white px-[20px] py-[18px] shadow-[2px_4px_25px_rgba(0,0,0,0.12)]"
      >
        <span
          aria-hidden="true"
          className={`absolute left-1/2 h-[12px] w-[12px] -translate-x-1/2 rotate-45 bg-white ${
            side === "bottom" ? "-top-[6px]" : "-bottom-[6px]"
          }`}
        />
        <button type="button" role="menuitem" disabled={!canMoveLeft} onClick={onMoveLeft} className={item}>
          <ChevronLeft aria-hidden="true" className={icon} strokeWidth={1.5} />
          Move Left
        </button>
        <button type="button" role="menuitem" disabled={!canMoveRight} onClick={onMoveRight} className={item}>
          <ChevronRight aria-hidden="true" className={icon} strokeWidth={1.5} />
          Move Right
        </button>
        <button type="button" role="menuitem" disabled={!canDelete} onClick={onDelete} className={item}>
          <Trash2 aria-hidden="true" className={icon} strokeWidth={1.5} />
          Delete
        </button>
      </div>
    </div>
  );
}

/** Page numbers for a navigator, each with its hover menu */
export function PageTabs({
  pageCount,
  activePage,
  menuSide,
  isPinned,
  deleteBlocker,
  onSelect,
  onMove,
  onDelete,
}: {
  pageCount: number;
  /** null when something other than a question page is showing (e.g. the cart) */
  activePage: number | null;
  menuSide: "top" | "bottom";
  /** Pages that stay put and can't be swapped with */
  isPinned?: (page: number) => boolean;
  /** Why a page can't be deleted, or null */
  deleteBlocker?: (page: number) => string | null;
  onSelect: (page: number) => void;
  onMove: (page: number, dir: -1 | 1) => void;
  onDelete: (page: number) => void;
}) {
  const pinned = (p: number) => isPinned?.(p) ?? false;

  return (
    <>
      {Array.from({ length: pageCount }, (_, i) => i + 1).map((p) => {
        const blocker = deleteBlocker?.(p) ?? null;
        return (
          <div key={p} className="group/page relative">
            <button
              type="button"
              aria-current={p === activePage ? "page" : undefined}
              onClick={() => onSelect(p)}
              className={`flex min-w-[28px] cursor-pointer justify-center border-b pb-[2px] ${
                p === activePage ? "border-[#262626]" : "border-transparent hover:border-[#D3D3D3]"
              }`}
            >
              {p}
            </button>
            <PageMenu
              side={menuSide}
              canMoveLeft={!pinned(p) && p > 1 && !pinned(p - 1)}
              canMoveRight={!pinned(p) && p < pageCount && !pinned(p + 1)}
              canDelete={!blocker}
              note={blocker ?? undefined}
              onMoveLeft={() => onMove(p, -1)}
              onMoveRight={() => onMove(p, 1)}
              onDelete={() => onDelete(p)}
            />
          </div>
        );
      })}
    </>
  );
}