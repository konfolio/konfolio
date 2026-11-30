"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Plus } from "lucide-react";

export const FORM_TAGS = [
  "No AI",
  "Tables Provided",
  "Chairs Provided",
  "Refreshments Provided",
  "Single-Day Okay",
  "Original Art Only",
  "Fan Art Restricted",
  "NSFW Not Allowed",
  "NSFW - Restricted Area",
  "No Commercial Items",
  "No Resale",
];

type Props = {
  selected: string[];
  onChange: (next: string[]) => void;
  /** Override the tag list if it lives elsewhere */
  options?: string[];
};

export default function TagPicker({ selected, onChange, options = FORM_TAGS }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click or Escape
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

  // New tags go first, so they show up right after "+ Tag"
  const toggle = (tag: string) =>
    onChange(selected.includes(tag) ? selected.filter((t) => t !== tag) : [tag, ...selected]);

  return (
    <div ref={ref} className="relative self-start">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex h-[30px] cursor-pointer items-center gap-[6px] rounded-full border border-[#A5A5A5] px-[15px] font-inter text-[15px] text-[#A5A5A5] transition-colors hover:border-[#262626] hover:text-[#262626]"
      >
        <Plus aria-hidden="true" className="h-[14px] w-[14px]" strokeWidth={1.5} />
        Tag
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Event tags"
          className="absolute left-0 top-full z-40 mt-[8px] w-[240px] rounded-[15px] bg-white py-[10px] shadow-[2px_4px_25px_rgba(0,0,0,0.1)]"
        >
          {options.map((tag) => {
            const checked = selected.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                role="menuitemcheckbox"
                aria-checked={checked}
                onClick={() => toggle(tag)}
                className="flex w-full cursor-pointer items-center gap-[12px] px-[20px] py-[8px] text-left font-inter text-[15px] leading-[140%] text-[#262626] transition-colors hover:bg-black/[0.03]"
              >
                {/* Fixed slot so every label lines up, checked or not */}
                <span aria-hidden="true" className="flex w-[16px] shrink-0 justify-center">
                  {checked && <Check className="h-[16px] w-[16px]" strokeWidth={1.5} />}
                </span>
                {tag}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}