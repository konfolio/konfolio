"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import DeleteIcon from "@/components/icons/DeleteIcon";

export type AssignableApplicant = {
  id: string;
  submittedAt: string;
  notes?: string | null;
  status?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  preferredName?: string | null;
  businessName?: string | null;
};

export type ApplicantTab = { id: string; label: string; applicants: AssignableApplicant[] };

type Props = {
  open: boolean;
  onClose: () => void;
  itemName: string;
  tabs: ApplicantTab[];
  /** Applicant ids assigned to this item (across all tabs) */
  selectedIds: string[];
  onChange: (next: string[]) => void;
  /** Status is a dropdown when both are set; otherwise read-only */
  statusOptions?: string[];
  onChangeStatus?: (applicantId: string, status: string) => void;
  loading?: boolean;
};

const COLUMNS = ["#", "Time Submitted", "Notes", "Status", "First", "Last", "Preferred", "Business"];

/** "Sep 7, 2025 12:31PM" */
function formatSubmitted(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(/\s/g, "");
  return `${date} ${time}`;
}

function Checkbox({
  checked,
  indeterminate = false,
  onChange,
  label,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return (
    <span className="relative flex size-[13px] shrink-0 items-center justify-center">
      <input
        ref={ref}
        type="checkbox"
        aria-label={label}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer size-[13px] cursor-pointer appearance-none rounded-[3.25px] border border-[#262626] bg-white checked:bg-[#262626] indeterminate:bg-[#262626]"
      />
      <svg
        viewBox="0 0 10 8"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute hidden w-[8px] peer-checked:block"
      >
        <path d="M1 4l2.5 2.5L9 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {indeterminate && !checked && (
        <span aria-hidden="true" className="pointer-events-none absolute h-[1.5px] w-[7px] bg-white" />
      )}
    </span>
  );
}

export default function AssignApplicantModal({
  open,
  onClose,
  itemName,
  tabs,
  selectedIds,
  onChange,
  statusOptions,
  onChangeStatus,
  loading = false,
}: Props) {
  const [activeTabId, setActiveTabId] = useState(tabs[0]?.id ?? "");

  // Start on the first tab each time it opens
  useEffect(() => {
    if (open) setActiveTabId(tabs[0]?.id ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Escape closes
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
  const rows = activeTab?.applicants ?? [];
  const selected = new Set(selectedIds);
  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.id));
  const someSelected = rows.some((r) => selected.has(r.id));
  const count = selectedIds.length;
  const statusEditable = Boolean(statusOptions?.length && onChangeStatus);

  const toggle = (id: string, on: boolean) => {
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    onChange([...next]);
  };

  const toggleAll = () => {
    const next = new Set(selected);
    rows.forEach((r) => (allSelected ? next.delete(r.id) : next.add(r.id)));
    onChange([...next]);
  };

  return (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/[0.16] p-[20px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose(); // background click
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="assign-applicant-title"
        className="relative flex h-[75vh] w-[1230px] max-w-full flex-col rounded-[15px] bg-[#F7F7F7] px-[20px] pb-[20px] pt-[45px] shadow-[5px_5px_25px_rgba(0,0,0,0.1)]"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-[20px] top-[20px] size-[26px] cursor-pointer transition-opacity hover:opacity-70"
        >
          <DeleteIcon />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center gap-[6px] px-[40px] text-center font-inter">
          <h2 id="assign-applicant-title" className="m-0 text-[20px] font-normal leading-[1.4] text-[#262626]">
            Assign <span className="font-semibold">{itemName.trim() || "Item"}</span> To Applicant
          </h2>
          <p className="m-0 text-[15px] leading-[1.4] text-[#A5A5A5]">
            Selected applicants will have their purchasable items limited to this item and Add Ons.
          </p>
          <p className="m-0 text-[15px] leading-[1.4] text-[#A5A5A5]">
            {count} Applicant{count === 1 ? "" : "s"} Assigned
          </p>
        </div>

        {/* Tabs */}
        <div role="tablist" aria-label="Submission tabs" className="mt-[30px] flex shrink-0 overflow-x-auto">
          {tabs.map((t) => {
            const active = t.id === activeTab?.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTabId(t.id)}
                className={`h-[40px] w-[253px] shrink-0 cursor-pointer truncate rounded-t-[15px] px-[20px] font-inter text-[15px] text-[#262626] transition-colors ${
                  active ? "bg-[#FCFCFC]" : "bg-[#EDEDED] hover:bg-[#E5E5E5]"
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Table (scrolls inside the modal; header stays put) */}
        <div
          role="tabpanel"
          className="min-h-0 flex-1 overflow-auto rounded-b-[15px] rounded-tr-[15px] bg-white shadow-[0_0_15px_rgba(0,0,0,0.04)]"
        >
          <table className="w-full min-w-[1100px] table-fixed border-collapse font-inter text-[15px]">
            <colgroup>
              <col className="w-[46px]" />
              <col className="w-[47px]" />
              <col className="w-[188px]" />
              <col />
              <col className="w-[178px]" />
              <col className="w-[126px]" />
              <col className="w-[127px]" />
              <col className="w-[126px]" />
              <col />
            </colgroup>

            <thead>
              <tr className="sticky top-0 z-10 h-[46px] bg-[#FCFCFC] text-left">
                <th className="pl-[27px] font-normal">
                  <Checkbox
                    checked={allSelected}
                    indeterminate={someSelected && !allSelected}
                    onChange={toggleAll}
                    label={allSelected ? "Unassign everyone in this tab" : "Assign everyone in this tab"}
                  />
                </th>
                {COLUMNS.map((c) => (
                  <th key={c} className={`pr-[12px] font-normal ${c === "#" ? "text-[#A5A5A5]" : "text-[#262626]"}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {loading || rows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="h-[140px] text-center text-[#A5A5A5]">
                    {loading ? "Loading applicants…" : "No applicants in this tab yet."}
                  </td>
                </tr>
              ) : (
                rows.map((a, i) => {
                  const isOn = selected.has(a.id);
                  const name = [a.firstName, a.lastName].filter(Boolean).join(" ") || `applicant ${i + 1}`;
                  return (
                    <tr
                      key={a.id}
                      onClick={(e) => {
                        // Whole row toggles, except its own checkbox / dropdown
                        if ((e.target as HTMLElement).closest("input, select")) return;
                        toggle(a.id, !isOn);
                      }}
                      className={`h-[71px] cursor-pointer ${i % 2 ? "bg-[#F7F7F7]" : "bg-white"}`}
                    >
                      <td className="pl-[27px]">
                        <Checkbox checked={isOn} onChange={(on) => toggle(a.id, on)} label={`Assign ${name}`} />
                      </td>
                      <td className="text-[#A5A5A5]">{i + 1}</td>
                      <td className="truncate pr-[12px] text-[#A5A5A5]">{formatSubmitted(a.submittedAt)}</td>
                      <td className="truncate pr-[12px] text-[#A5A5A5]">{a.notes || "Notes"}</td>
                      <td className="pr-[12px]">
                        {statusEditable ? (
                          <span className="relative block w-[152px]">
                            <select
                              value={a.status ?? ""}
                              onChange={(e) => onChangeStatus!(a.id, e.target.value)}
                              aria-label={`Status for ${name}`}
                              className="h-[26px] w-full cursor-pointer appearance-none rounded-full bg-[#EDEDED] pl-[15px] pr-[34px] text-[15px] text-[#262626] outline-none"
                            >
                              {statusOptions!.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                            <ChevronDown
                              aria-hidden="true"
                              className="pointer-events-none absolute right-[12px] top-1/2 h-4 w-4 -translate-y-1/2 text-[#262626]"
                              strokeWidth={1.5}
                            />
                          </span>
                        ) : (
                          <span className="inline-flex h-[26px] min-w-[100px] items-center rounded-full bg-[#EDEDED] px-[15px] text-[#262626]">
                            {a.status || "Pending"}
                          </span>
                        )}
                      </td>
                      <td className="truncate pr-[12px] text-[#262626]">{a.firstName}</td>
                      <td className="truncate pr-[12px] text-[#262626]">{a.lastName}</td>
                      <td className="truncate pr-[12px] text-[#262626]">{a.preferredName}</td>
                      <td className="truncate pr-[20px] text-[#262626]">{a.businessName}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}