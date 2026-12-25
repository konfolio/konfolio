"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Pencil, Plus } from "lucide-react";
import ArrowDown from "@/components/icons/ArrowDown";
import { HIGHLIGHT_COLORS, type HighlightColor } from "./highlightColors";
import DeleteIcon from "@/components/icons/DeleteIcon";

export type StatusOption = { key: string; label: string; color: string };

const GREY: HighlightColor = { key: "grey", label: "Grey", swatch: "#C9C9C9", tint: "#E9E9E9" };

/** Colors a status label can use: grey plus the row highlight colors */
const STATUS_COLORS: HighlightColor[] = [GREY, ...HIGHLIGHT_COLORS];
const tintOf = (key: string) => STATUS_COLORS.find((c) => c.key === key)!.tint;

const hexToRgb = (hex: string) => {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

/** Closest palette color to any hex (old saved colors included) */
function nearestColor(color: string): HighlightColor {
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) return GREY;
  const [r, g, b] = hexToRgb(color);
  let best = GREY;
  let bestD = Infinity;
  for (const c of STATUS_COLORS) {
    const [r2, g2, b2] = hexToRgb(c.tint);
    const d = (r - r2) ** 2 + (g - g2) ** 2 + (b - b2) ** 2;
    if (d < bestD) {
      best = c;
      bestD = d;
    }
  }
  return best;
}

/** Swatch border in the same hue, like the color picker's swatches */
function borderFor(color: string) {
  return `color-mix(in srgb, ${nearestColor(color).swatch} 50%, ${color})`;
}

export const DEFAULT_STATUS_OPTIONS: StatusOption[] = [
  { key: "pending", label: "Pending", color: tintOf("grey") },
  { key: "accepted", label: "Accept", color: tintOf("green") },
  { key: "waitlist", label: "Waitlist", color: tintOf("orange") },
  { key: "rejected", label: "Reject", color: tintOf("red") },
  { key: "declined", label: "Declined", color: tintOf("grey") },
];

const NEW_LABEL_COLOR = GREY.tint;
const SYNC_EVENT = "konfolio-status-options";

/** Starting labels for an added Status column (older dropdown columns keep their own options) */
export function customStatusPresets(options?: string[]): StatusOption[] {
  const color = tintOf("grey");
  if (options?.length) {
    // The old default "Option 1" now reads "Status 1"; the key stays, so picked values still match
    return options.map((o) => ({ key: o, label: o.replace(/^Option (\d+)$/, "Status $1"), color }));
  }
  return [
    { key: "status_1", label: "Status 1", color },
    { key: "status_2", label: "Status 2", color },
  ];
}

/** What a cell shows before anything is picked: the first preset, even if labels are reordered */
export function defaultStatusKey(options: StatusOption[], presets: StatusOption[]): string {
  return (options.find((o) => o.key === presets[0]?.key) ?? options[0])?.key ?? "";
}

const optionsStorageKey = (id: string) => `konfolio_status_options_${id}`;

/** Saved labels for a form or added column */
export function readStatusOptions(
  id: string,
  defaults: StatusOption[] = DEFAULT_STATUS_OPTIONS,
): StatusOption[] {
  try {
    const raw = localStorage.getItem(optionsStorageKey(id));
    return raw ? JSON.parse(raw) : defaults;
  } catch {
    return defaults;
  }
}

/** Status labels, kept in sync across every StatusSelect on the page; `defaults` must be a stable reference */
export function useStatusOptions(formId: string, defaults: StatusOption[] = DEFAULT_STATUS_OPTIONS) {
  const storageKey = optionsStorageKey(formId);
  const [options, setOptions] = useState<StatusOption[]>(defaults);

  useEffect(() => {
    const load = () => {
      // Older saved colors (from before the palette) snap to the nearest palette color
      setOptions(
        readStatusOptions(formId, defaults).map((o) => ({ ...o, color: nearestColor(o.color).tint })),
      );
    };
    // localStorage only exists after mount
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const onSync = (e: Event) => {
      if ((e as CustomEvent).detail === storageKey) load();
    };
    window.addEventListener(SYNC_EVENT, onSync);
    return () => window.removeEventListener(SYNC_EVENT, onSync);
  }, [storageKey, formId, defaults]);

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
  return (
    <span
      aria-hidden
      className="h-[14px] w-[14px] shrink-0 rounded-full border"
      style={{ backgroundColor: color, borderColor: borderFor(color) }}
    />
  );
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
  /** Which label's color picker is open (edit mode only) */
  const [colorFor, setColorFor] = useState<string | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);

  const current = options.find((o) => o.key === value);
  const list = editing ? draft : options;

  const close = () => {
    setOpen(false);
    setEditing(false);
    setColorFor(null);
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

  const deleteLabel = (key: string) => {
    setDraft((d) => d.filter((x) => x.key !== key));
    setColorFor(null);
  };

  const setDraftColor = (key: string, color: string) => {
    setDraft((d) => d.map((x) => (x.key === key ? { ...x, color } : x)));
    setColorFor(null);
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
    if (cleaned.length === 0) return;
    onSaveOptions(cleaned);
    setEditing(false);
    setColorFor(null);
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
        style={{ backgroundColor: current?.color ?? GREY.tint }}
        className={`flex h-[26px] items-center justify-between gap-[8px] rounded-full pl-[15px] pr-[14px] text-[#262626] outline-none transition-colors disabled:opacity-60 ${className}`}
      >
        <span className="truncate">{current?.label ?? (value ? "Unknown status" : "")}</span>
        <ArrowDown className={`shrink-0 text-black/40 transition-transform ${open ? "rotate-180" : ""}`} />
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
            className={`z-[1000] rounded-[15px] bg-white px-[10px] py-[8px] font-inter shadow-[0_4px_25px_rgba(0,0,0,0.08)] ${className.replace(/(^|\s)(min-|max-)?w-\S+/g, "$1")}`}
          >
            {list.map((o, i) =>
              editing ? (
                <div
                  key={o.key}
                  // Not draggable while its color picker is open, so picking a color can't start a drag
                  draggable={colorFor !== o.key}
                  onDragStart={() => (dragIndex.current = i)}
                  onDragOver={(e) => {
                    e.preventDefault();
                    moveTo(i);
                  }}
                  onDragEnd={() => (dragIndex.current = null)}
                  className={`${rowClass} group/option relative cursor-grab active:cursor-grabbing hover:bg-[#F7F7F7]`}
                >
                  {/* Swatch: hover (or click) opens the color picker to the left */}
                  <span
                    className="flex shrink-0"
                    onMouseEnter={() => setColorFor(o.key)}
                    onMouseLeave={() => setColorFor((k) => (k === o.key ? null : k))}
                  >
                    <button
                      type="button"
                      aria-label={`Change color for ${o.label || "label"}`}
                      aria-haspopup="listbox"
                      aria-expanded={colorFor === o.key}
                      onClick={() => setColorFor((k) => (k === o.key ? null : o.key))}
                      className="flex cursor-pointer rounded-full transition-transform hover:scale-110"
                    >
                      <Dot color={o.color} />
                    </button>

                    {colorFor === o.key && (
                      <div
                        role="listbox"
                        aria-label={`Color for ${o.label || "label"}`}
                        // The ::before strip bridges the gap back to the swatch so the picker stays open while the cursor crosses it
                        className="absolute right-full top-[-8px] mr-[18px] w-[140px] cursor-default rounded-[15px] bg-white p-[6px] shadow-[0_4px_25px_rgba(0,0,0,0.08)] before:absolute before:left-full before:top-0 before:h-[52px] before:w-[28px] before:content-['']"
                      >
                        {STATUS_COLORS.map((c) => {
                          const selected = o.color.toLowerCase() === c.tint.toLowerCase();
                          return (
                            <button
                              key={c.key}
                              type="button"
                              role="option"
                              aria-selected={selected}
                              onClick={() => setDraftColor(o.key, c.tint)}
                              className={`flex h-[32px] w-full items-center gap-[10px] rounded-[8px] px-[10px] text-left text-[#262626] hover:bg-[#F7F7F7] ${selected ? "bg-[#F7F7F7]" : ""
                                }`}
                            >
                              <span
                                className="h-3 w-3 shrink-0 rounded-full border"
                                style={{ backgroundColor: c.tint, borderColor: borderFor(c.tint) }}
                              />
                              {c.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </span>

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

                  {/* New applications start as Pending, so it always stays */}
                  {o.key !== "pending" && draft.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Delete ${o.label || "label"}`}
                      title="Delete"
                      onClick={() => deleteLabel(o.key)}
                      className="shrink-0 cursor-pointer rounded-full p-1 text-[#A5A5A5] opacity-0 hover:text-[#262626] focus-visible:opacity-100 group-hover/option:opacity-100"
                    >
                      <DeleteIcon />
                    </button>
                  )}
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
              <button type="button" onClick={startEdit} className={`${rowClass} hover:bg-[#F7F7F7]`}>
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