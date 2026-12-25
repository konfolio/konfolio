"use client";

import { useRef, useState } from "react";
import useClickOutside from "@/components/hooks/useClickOutside";
import ArrowDown from "@/components/icons/ArrowDown";

type Option = string | { value: string; label: string };

/**
 * Dropdown box for filters.
 * Without `selected`: always shows "Select", and picks are listed by the parent.
 * With `selected`: shows the current choice.
 */
export default function FilterDropdown({
  label,
  options,
  onPick,
  selected,
  disabled = false,
}: {
  label: string;
  options: Option[];
  onPick: (value: string) => void;
  selected?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useClickOutside(ref, () => setOpen(false), { enabled: open, closeOnEsc: true });

  const items = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  const current = items.find((o) => o.value === selected);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={current ? `${label}: ${current.label}` : label}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled || items.length === 0}
        onClick={() => setOpen((v) => !v)}
        className={`flex h-8 w-full items-center justify-between gap-2 rounded-lg border border-[#D3D3D3] bg-white pl-2 pr-[10px] text-sm outline-none focus-visible:bg-[#F7F7F7] ${
          current ? "text-zinc-600" : "text-[#A5A5A5]"
        } ${items.length === 0 ? "opacity-50" : ""}`}
      >
        <span className="truncate">{current?.label ?? "Select"}</span>
        <ArrowDown
          color="#262626"
          className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={label}
          className="absolute inset-x-0 top-[38px] z-50 max-h-[230px] overflow-y-auto rounded-[15px] bg-white p-[8px] shadow-[0_4px_25px_rgba(0,0,0,0.08)]"
        >
          {items.map((o) => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={o.value === selected}
              title={o.label}
              onClick={() => {
                onPick(o.value);
                setOpen(false);
              }}
              className={`flex h-[32px] w-full items-center rounded-[8px] px-[10px] text-left text-sm text-[#262626] hover:bg-[#F7F7F7] ${
                o.value === selected ? "bg-[#F7F7F7]" : ""
              }`}
            >
              <span className="truncate">{o.label}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}