"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil, Plus } from "lucide-react";
import ArrowDown from "@/components/icons/ArrowDown";

export type StatusOption = { key: string; label: string; color: string };

export const DEFAULT_STATUS_OPTIONS: StatusOption[] = [
  { key: "pending", label: "Pending", color: "#E9E9E9" },
  { key: "rejected", label: "Reject", color: "#FFE3E3" },
  { key: "waitlist", label: "Waitlist", color: "#FFEBD6" },
  { key: "accepted", label: "Accept", color: "#DDF5DD" },
  { key: "declined", label: "Decline", color: "#E9E9E9" },
];

const NEW_LABEL_COLOR = "#E9E9E9";
const SYNC_EVENT = "konfolio-status-options";

/** Per-form status labels, kept in sync across every StatusSelect on the page */
export function useStatusOptions(formId: string) {
  const storageKey = `konfolio_status_options_${formId}`;
  const [options, setOptions] = useState<StatusOption[]>(DEFAULT_STATUS_OPTIONS);

  useEffect(() => {
    const load = () => {
      try {
        const raw = localStorage.getItem(storageKey);
        setOptions(raw ? JSON.parse(raw) : DEFAULT_STATUS_OPTIONS);
      } catch {
        setOptions(DEFAULT_STATUS_OPTIONS);
      }
    };
    // localStorage only exists after mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const onSync = (e: Event) => {
      if ((e as CustomEvent).detail === storageKey) load();
    };
    window.addEventListener(SYNC_EVENT, onSync);
    return () => window.removeEventListener(SYNC_EVENT, onSync);
  }, [storageKey]);

  const save = useCallback(
    (next: StatusOption[]) => {
      setOptions(next);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: storageKey }));
    },
    [storageKey],
  );

  return [options, save] as const;
}

function Dot({ color }: { color: string }) {
  return <span aria-hidden className="h-[14px] w-[14px] shrink-0 rounded-full" style={{ backgroundColor: color }} />;
}

export default function StatusSelect({
  value,
  options,
  onChange,
  onSaveOptions,
  disabled = false,
  ariaLabel = "Status",
  className = "w-[150px] text-[15px]",
}: {
  value: string;
  options: StatusOption[];
  onChange: (key: string) => void;
  onSaveOptions: (next: StatusOption[]) => void;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const dragIndex = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<StatusOption[]>([]);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);

  const current = options.find((o) => o.key === value);
  const list = editing ? draft : options;

  const close = () => {
    setOpen(false);
    setEditing(false);
    setPos(null);
  };

  // Fixed to the viewport, so the table's scroll area can't clip it; opens upward when there's no room below
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = triggerRef.current?.getBoundingClientRect();
      const menuH = menuRef.current?.offsetHeight ?? 0;
      if (!r) return;
      const fitsBelow = r.bottom + 8 + menuH <= window.innerHeight;
      setPos({
        left: r.left,
        top: fitsBelow || r.top - 8 - menuH < 0 ? r.bottom + 8 : r.top - 8 - menuH,
        width: Math.max(r.width, 170),
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, editing, list.length]);

  // Outside click and Escape close it (Escape doesn't reach the drawer)
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const startEdit = () => {
    setDraft(options.map((o) => ({ ...o })));
    setEditing(true);
  };

  const addLabel = () => {
    const key = `custom_${crypto.randomUUID().slice(0, 8)}`;
    setDraft((d) => [...d, { key, label: "", color: NEW_LABEL_COLOR }]);
    setNewKey(key);
  };

  const moveTo = (to: number) => {
    const from = dragIndex.current;
    if (from === null || from === to) return;
    setDraft((d) => {
      const next = [...d];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
    dragIndex.current = to;
  };

  const saveEdit = () => {
    const cleaned = draft
      .map((o) => ({ ...o, label: o.label.trim() || options.find((x) => x.key === o.key)?.label || "" }))
      .filter((o) => o.label);
    onSaveOptions(cleaned);
    setEditing(false);
    setNewKey(null);
  };

  const rowClass = "flex h-[36px] w-full items-center gap-[12px] rounded-[8px] px-[10px] text-left text-[#262626]";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => (open ? close() : setOpen(true))}
        className={`flex h-[26px] items-center justify-between gap-[8px] rounded-full bg-[#EDEDED] pl-[15px] pr-[14px] text-[#262626] outline-none disabled:opacity-60 ${className}`}
      >
        <span className="truncate">{current?.label ?? value}</span>
        <ArrowDown className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            aria-label={ariaLabel}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              left: pos?.left ?? 0,
              top: pos?.top ?? 0,
              width: pos?.width,
              visibility: pos ? "visible" : "hidden",
            }}
            className={`z-[1000] rounded-[15px] bg-white px-[10px] py-[8px] font-inter shadow-[0_4px_25px_rgba(0,0,0,0.08)] ${className.replace(/\bw-\S+/g, "")}`}
          >
            {list.map((o, i) =>
              editing ? (
                <div
                  key={o.key}
                  draggable
                  onDragStart={() => (dragIndex.current = i)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    moveTo(i);
                  }}
                  onDragEnd={() => (dragIndex.current = null)}
                  className={`${rowClass} cursor-grab active:cursor-grabbing hover:bg-[#F7F7F7]`}
                >
                  <Dot color={o.color} />
                  <input
                    value={o.label}
                    autoFocus={o.key === newKey}
                    placeholder="Label"
                    aria-label={`Status label ${i + 1}`}
                    onChange={(e) =>
                      setDraft((d) => d.map((x) => (x.key === o.key ? { ...x, label: e.target.value } : x)))
                    }
                    onKeyDown={(e) => e.key === "Enter" && saveEdit()}
                    className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-[#A5A5A5]"
                  />
                </div>
              ) : (
                <button
                  key={o.key}
                  type="button"
                  role="option"
                  aria-selected={o.key === value}
                  onClick={() => {
                    if (o.key !== value) onChange(o.key);
                    close();
                  }}
                  className={`${rowClass} hover:bg-[#F7F7F7] ${o.key === value ? "bg-[#F7F7F7]" : ""}`}
                >
                  <Dot color={o.color} />
                  <span className="truncate">{o.label}</span>
                </button>
              ),
            )}

            <div className="mx-[6px] my-[8px] border-t border-[#E9E9E9]" />

            {editing ? (
              <>
                <button type="button" onClick={addLabel} className={`${rowClass} !text-[#A5A5A5] hover:bg-[#F7F7F7]`}>
                  <Plus size={16} strokeWidth={1.5} className="shrink-0" />
                  Label
                </button>
                <button
                  type="button"
                  onClick={saveEdit}
                  className="mt-[6px] h-[32px] w-full rounded-[10px] bg-[#262626] text-white hover:bg-black"
                >
                  Save Edit
                </button>
              </>
            ) : (
              <button type="button" onClick={startEdit} className={`${rowClass} !text-[#A5A5A5] hover:bg-[#F7F7F7]`}>
                <Pencil size={15} strokeWidth={1.5} className="shrink-0 text-[#262626]" />
                Edit
              </button>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}