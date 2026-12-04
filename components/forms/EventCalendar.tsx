"use client";

import { useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "June", "July", "Aug", "Sept", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const toIso = (y: number, m: number, d: number) =>
  `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

const SELECT =
  "h-[26px] w-full cursor-pointer appearance-none rounded-[8px] border border-[#D3D3D3] bg-white pl-[8px] pr-[24px] font-inter text-[13px] text-[#262626] outline-none focus:border-[#262626]";

/** Range picker: first click sets start, second sets end */
export default function EventCalendar({
  start,
  end,
  onChange,
}: {
  start: string;
  end: string;
  /** `complete` is true once both ends are picked */
  onChange: (start: string, end: string, complete: boolean) => void;
}) {
  const today = new Date();
  const initial = start ? start.split("-").map(Number) : null;
  const [view, setView] = useState({
    year: initial?.[0] ?? today.getFullYear(),
    month: initial ? initial[1] - 1 : today.getMonth(),
  });
  const [pickingEnd, setPickingEnd] = useState(false);

  const { year, month } = view;
  const offset = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const trailing = (7 - ((offset + daysInMonth) % 7)) % 7;

  const thisYear = today.getFullYear();
  const years = Array.from(new Set([...Array.from({ length: 7 }, (_, i) => thisYear - 1 + i), year])).sort();

  const shift = (delta: number) =>
    setView(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

  const pick = (iso: string) => {
    if (pickingEnd && start) {
      const [a, b] = iso < start ? [iso, start] : [start, iso];
      setPickingEnd(false);
      onChange(a, b, true);
    } else {
      setPickingEnd(true);
      onChange(iso, iso, false);
    }
  };

  return (
    <div className="w-[256px] rounded-[12px] border border-[#D3D3D3] bg-white p-[12px] shadow-[2px_4px_25px_rgba(0,0,0,0.12)]">
      {/* Header */}
      <div className="flex items-center gap-[6px]">
        <button
          type="button"
          aria-label="Previous month"
          onClick={() => shift(-1)}
          className="flex h-[24px] w-[24px] shrink-0 cursor-pointer items-center justify-center text-[#262626] hover:opacity-70"
        >
          <ChevronLeft className="h-[16px] w-[16px]" strokeWidth={1.5} />
        </button>

        <div className="relative flex-1">
          <select
            aria-label="Month"
            value={month}
            onChange={(e) => setView((v) => ({ ...v, month: Number(e.target.value) }))}
            className={SELECT}
          >
            {MONTHS.map((m, i) => (
              <option key={m} value={i}>{m}</option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-[7px] top-1/2 h-[13px] w-[13px] -translate-y-1/2 text-[#262626]" strokeWidth={1.5} />
        </div>

        <div className="relative flex-1">
          <select
            aria-label="Year"
            value={year}
            onChange={(e) => setView((v) => ({ ...v, year: Number(e.target.value) }))}
            className={SELECT}
          >
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-[7px] top-1/2 h-[13px] w-[13px] -translate-y-1/2 text-[#262626]" strokeWidth={1.5} />
        </div>

        <button
          type="button"
          aria-label="Next month"
          onClick={() => shift(1)}
          className="flex h-[24px] w-[24px] shrink-0 cursor-pointer items-center justify-center text-[#262626] hover:opacity-70"
        >
          <ChevronRight className="h-[16px] w-[16px]" strokeWidth={1.5} />
        </button>
      </div>

      {/* Grid */}
      <div className="mt-[8px] grid grid-cols-7 gap-[2px] text-center font-inter text-[14px]">
        {WEEKDAYS.map((d) => (
          <span key={d} className="flex h-[24px] items-center justify-center text-[12px] text-[#A5A5A5]">
            {d}
          </span>
        ))}

        {Array.from({ length: offset }, (_, i) => (
          <span key={`lead-${i}`} />
        ))}

        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1;
          const iso = toIso(year, month, day);
          const selected = Boolean(start) && iso >= start && iso <= (end || start);
          return (
            <button
              key={iso}
              type="button"
              aria-pressed={selected}
              aria-label={new Date(year, month, day).toDateString()}
              onClick={() => pick(iso)}
              className={`flex h-[30px] cursor-pointer items-center justify-center rounded-[6px] transition-colors ${
                selected ? "bg-[#262626] text-white" : "text-[#262626] hover:bg-black/5"
              }`}
            >
              {day}
            </button>
          );
        })}

        {Array.from({ length: trailing }, (_, i) => (
          <span key={`trail-${i}`} aria-hidden="true" className="flex h-[30px] items-center justify-center text-[#A5A5A5]">
            {i + 1}
          </span>
        ))}
      </div>
    </div>
  );
}