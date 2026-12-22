"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import type { Order, StatusFilter } from "./ApplicationsTable";
import { ArrowLeft, Eye, Filter, Pencil, Search, X } from "lucide-react";
import CheckIcon from "@/components/icons/CheckIcon";
import ArrowDown from "@/components/icons/ArrowDown";

export type ViewModeControls = {
  viewOnly: boolean;
  onChange: (viewOnly: boolean) => void;
};

/** Where the back arrow goes from the applications list */
const MY_FORMS_PATH = "/my-forms";

type FormMeta = {
  id: string;
  title?: string | null;
  status?: string | null;
  application_deadline?: string | null;
  organizer_id?: string | null;
};

export type PortfolioHeaderControls = {
  onBack: () => void;
  applicant: ReactNode;
  navigation: ReactNode;
};

type NoticeDateField = { key: string; label: string };

function prettyStatus(status?: string | null) {
  if (status === "limit_reached") return "Inactive - Limit Reached";
  if (!status) return "Draft";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function statusDotColor(status?: string | null) {
  switch (status) {
    case "receiving":
      return "bg-[#14B814]";
    case "closed":
      return "bg-rose-500";
    case "limit_reached":
      return "bg-[#A5A5A5]";
    case "draft":
    default:
      return "bg-zinc-400";
  }
}

const STATUS_OPTIONS: { value: Exclude<StatusFilter, "all">; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "accepted", label: "Accept" },
  { value: "rejected", label: "Reject" },
];

function statusChipLabel(value: StatusFilter) {
  return STATUS_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

const selectClass =
  "h-8 w-full cursor-pointer appearance-none rounded-lg border border-zinc-200 bg-white pl-2 pr-7 text-sm text-zinc-600 outline-none";
const selectArrowClass =
  "pointer-events-none absolute right-[10px] top-1/2 -translate-y-1/2";
/** Shared look for the header's round icon buttons */
const iconButtonClass =
  "flex h-[36px] w-[36px] items-center justify-center rounded-full text-[#A5A5A5] transition-colors hover:bg-black/5 hover:text-[#262626] disabled:text-[#D3D3D3] disabled:hover:bg-transparent";
/** Active state: white fill, dark icon (open filter, selected mode) */
const activeClass = "!bg-white !text-[#262626] shadow-[0_2px_10px_rgba(0,0,0,0.08)]";
const ICON = { size: 20, strokeWidth: 1.5 } as const;

export default function OrganizerFormHeader({
  formId,
  appCount,
  portfolio,
  viewMode,
  statusFilter,
  onStatusFilterChange,
  searchQuery,
  onSearchChange,
  order,
  onOrderChange,
  locationOptions,
  locationFilter,
  onLocationFilterChange,
  merchOptions,
  merchFilter,
  onMerchFilterChange,
  noticeDateField,
  noticeDateFilter,
  onNoticeDateFilterChange,
}: {
  formId: string;
  appCount: number;
  portfolio?: PortfolioHeaderControls;
  viewMode?: ViewModeControls;
  statusFilter: StatusFilter;
  onStatusFilterChange: (value: StatusFilter) => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  order: Order;
  onOrderChange: (value: Order) => void;
  locationOptions: string[];
  locationFilter: string[];
  onLocationFilterChange: (value: string[]) => void;
  merchOptions: string[];
  merchFilter: string[];
  onMerchFilterChange: (value: string[]) => void;
  noticeDateField: NoticeDateField | null;
  noticeDateFilter: string | null;
  onNoticeDateFilterChange: (value: string | null) => void;
}) {
  const [form, setForm] = useState<FormMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterOpen, setFilterOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const deadline = form?.application_deadline
    ? Date.parse(form.application_deadline)
    : NaN;

  const effectiveStatus =
    form?.status === "receiving" &&
    Number.isFinite(deadline) &&
    now >= deadline
      ? "limit_reached"
      : form?.status;

  // Update the header at the deadline without requiring a page refresh.
  useEffect(() => {
    if (form?.status !== "receiving" || !Number.isFinite(deadline)) {
      return;
    }

    let timer: number | undefined;

    function checkDeadline() {
      if (timer !== undefined) window.clearTimeout(timer);

      const currentTime = Date.now();
      setNow(currentTime);

      if (currentTime < deadline) {
        // Browser timers cannot exceed a signed 32-bit delay.
        timer = window.setTimeout(
          checkDeadline,
          Math.min(deadline - currentTime, 2_147_483_647),
        );
      }
    }

    checkDeadline();
    window.addEventListener("focus", checkDeadline);
    document.addEventListener("visibilitychange", checkDeadline);

    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener("focus", checkDeadline);
      document.removeEventListener("visibilitychange", checkDeadline);
    };
  }, [deadline, form?.status]);
  const [searchOpen, setSearchOpen] = useState(false);
  const showSearch = searchOpen || searchQuery.length > 0;

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);

      try {
        const formRes = await fetch(`/api/forms/${formId}`, {
          cache: "no-store",
        });
        const formJson = await formRes.json().catch(() => ({}));

        if (cancelled) return;

        setNow(Date.now());
        setForm(formRes.ok ? formJson.form : null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [formId]);

  function toggleLocation(value: string) {
    onLocationFilterChange(
      locationFilter.includes(value)
        ? locationFilter.filter((v) => v !== value)
        : [...locationFilter, value],
    );
  }

  function toggleMerch(value: string) {
    onMerchFilterChange(
      merchFilter.includes(value)
        ? merchFilter.filter((v) => v !== value)
        : [...merchFilter, value],
    );
  }

  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = [];

    if (statusFilter !== "all") {
      chips.push({
        key: `status:${statusFilter}`,
        label: statusChipLabel(statusFilter),
        onRemove: () => onStatusFilterChange("all"),
      });
    }

    for (const loc of locationFilter) {
      chips.push({
        key: `location:${loc}`,
        label: loc,
        onRemove: () => toggleLocation(loc),
      });
    }

    for (const tag of merchFilter) {
      chips.push({
        key: `merch:${tag}`,
        label: tag,
        onRemove: () => toggleMerch(tag),
      });
    }

    if (noticeDateFilter) {
      chips.push({
        key: "noticeDate",
        label: noticeDateFilter,
        onRemove: () => onNoticeDateFilterChange(null),
      });
    }

    return chips;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, locationFilter, merchFilter, noticeDateFilter]);

  const visibleChips = activeChips.slice(0, 3);
  const extraChipCount = activeChips.length - visibleChips.length;
  const hasActiveFilters = activeChips.length > 0 || order !== "time_submitted";

  return (
    <div className="relative z-10 shrink-0 pb-[15px] pt-[10px] font-inter text-[#262626]">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex w-full min-w-0 flex-wrap items-center gap-x-[16px] gap-y-[8px] self-end lg:w-auto lg:flex-1 lg:flex-nowrap">
          {portfolio ? (
            <button
              type="button"
              className="shrink-0 hover:opacity-70"
              aria-label="Back to applications list"
              title="Back to applications list"
              onClick={portfolio.onBack}
            >
              <ArrowLeft size={24} strokeWidth={1.5} />
            </button>
          ) : (
            <Link
              href={MY_FORMS_PATH}
              className="shrink-0 hover:opacity-70"
              aria-label="Back to my forms"
              title="Back to my forms"
            >
              <ArrowLeft size={24} strokeWidth={1.5} />
            </Link>
          )}

          {/* Title (truncates first when space runs out) */}
          <div className="flex min-w-0 flex-1 items-center gap-[16px] text-[18px] leading-[1.4] lg:flex-initial">
            {portfolio ? (
              <>
                <button
                  type="button"
                  onClick={portfolio.onBack}
                  title="Back to applications list"
                  className="min-w-0 shrink truncate text-left hover:opacity-70"
                >
                  {loading ? "Loading..." : form?.title || "Untitled Form"}
                </button>
                <span aria-hidden="true">/</span>
                {portfolio.applicant}
              </>
            ) : (
              <h1 className="m-0 truncate text-[18px] font-normal leading-[1.4]" title={form?.title ?? undefined}>
                {loading ? "Loading..." : form?.title || "Untitled Form"}
              </h1>
            )}
          </div>

          {/* Form status, count, edit link */}
          <div className="flex w-full shrink-0 flex-wrap items-center gap-x-[16px] gap-y-2 whitespace-nowrap pl-[40px] text-[14px] leading-[1.4] lg:ml-[8px] lg:w-auto lg:flex-nowrap lg:gap-x-[20px] lg:pl-0">
            <span className="flex items-center gap-[8px]">
              <span className={`h-[8px] w-[8px] rounded-full ${statusDotColor(effectiveStatus)}`} />
              {loading ? "Loading..." : prettyStatus(effectiveStatus)}
            </span>
            <span className="text-[#A5A5A5]">
              {loading ? "Loading..." : `${appCount} application${appCount === 1 ? "" : "s"}`}
            </span>
            <Link
              href={`/organizer/forms/${formId}/edit`}
              className="text-[#A5A5A5] underline underline-offset-[3px] hover:text-[#262626]"
            >
              Edit Form
            </Link>
          </div>
        </div>

        <div className="flex max-w-full shrink-0 flex-wrap items-center gap-[10px] pl-[40px] lg:pl-0">
          {portfolio?.navigation}

          {/* Search: icon until opened */}
          {showSearch ? (
            <div className="relative">
              <Search
                size={18}
                strokeWidth={1.5}
                aria-hidden
                className="pointer-events-none absolute left-[12px] top-1/2 -translate-y-1/2 text-[#A5A5A5]"
              />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                onBlur={() => {
                  if (!searchQuery) setSearchOpen(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    onSearchChange("");
                    setSearchOpen(false);
                  }
                }}
                placeholder="Search applicants"
                aria-label="Search applicants"
                className="h-[36px] w-[200px] rounded-full bg-white pl-[36px] pr-[12px] text-[14px] outline-none placeholder:text-[#A5A5A5] focus:border-[#262626]/60 lg:w-[240px]"
              />
            </div>
          ) : (
            <button
              type="button"
              aria-label="Search applicants"
              onClick={() => setSearchOpen(true)}
              className={iconButtonClass}
            >
              <Search {...ICON} />
            </button>
          )}

          {visibleChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onRemove}
              title={`Remove "${chip.label}" filter`}
              className="group flex h-[25px] items-center gap-[6px] rounded-full border border-[#A5A5A5] px-[20px] text-[15px] leading-none hover:border-[#262626]"
            >
              {chip.label}
              <X
                size={12}
                strokeWidth={1.5}
                aria-hidden
                className="-mr-[8px] hidden text-[#A5A5A5] group-hover:block group-focus-visible:block"
              />
            </button>
          ))}

          {extraChipCount > 0 && (
            <button
              type="button"
              onClick={() => setFilterOpen(true)}
              className="flex h-[25px] items-center rounded-full border border-[#A5A5A5] px-[20px] text-[15px] leading-none text-[#A5A5A5] hover:text-[#262626]"
            >
              +{extraChipCount}
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setFilterOpen((v) => !v)}
              aria-label="Open filters"
              aria-expanded={filterOpen}
              className={`${iconButtonClass} relative ${filterOpen ? activeClass : ""}`}
            >
              <Filter {...ICON} />
              {hasActiveFilters && (
                <span className="absolute right-[7px] top-[7px] h-[6px] w-[6px] rounded-full bg-[#262626]" />
              )}
            </button>

            {filterOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setFilterOpen(false)}
                />
                <div className="absolute right-0 top-11 z-40 flex divide-x divide-zinc-100 rounded-2xl bg-white p-5 text-sm shadow-[0_4px_25px_rgba(0,0,0,0.08)]">
                  {/* Order */}
                  <div className="flex w-40 flex-col gap-3 pr-5">
                    <p className="font-medium text-zinc-800">Order</p>
                    <div className="flex flex-col gap-2">
                      {(
                        [
                          { value: "time_submitted", label: "Time Submitted" },
                          { value: "alphabetical", label: "Alphabetical" },
                        ] as { value: Order; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          onClick={() => onOrderChange(opt.value)}
                          className="flex items-center gap-2 text-left text-zinc-600 hover:text-zinc-900"
                        >
                          <span className="flex w-3 shrink-0 items-center justify-center">
                            {order === opt.value && <CheckIcon />}
                          </span>
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Status */}
                  <div className="flex w-36 flex-col gap-3 px-5">
                    <div className="flex items-center justify-between">
                      <p className="font-medium text-zinc-800">Status</p>
                      <button
                        aria-label="Clear status filter"
                        onClick={() => onStatusFilterChange("all")}
                        className="text-zinc-400 hover:text-zinc-700"
                      >
                        ×
                      </button>
                    </div>
                    <div className="flex flex-col gap-2">
                      {STATUS_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          onClick={() =>
                            onStatusFilterChange(
                              statusFilter === opt.value ? "all" : opt.value,
                            )
                          }
                          className="flex items-center gap-2 text-left text-zinc-600 hover:text-zinc-900"
                        >
                          <span className="flex w-3 shrink-0 items-center justify-center">
                            {statusFilter === opt.value && <CheckIcon />}
                          </span>
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Location */}
                  <div className="flex w-48 flex-col gap-3 px-5">
                    <div className="flex items-center justify-between">
                      <p className="font-medium text-zinc-800">Location</p>
                      <button
                        aria-label="Clear location filter"
                        onClick={() => onLocationFilterChange([])}
                        className="text-zinc-400 hover:text-zinc-700"
                      >
                        ×
                      </button>
                    </div>
                    <div className="relative">
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) toggleLocation(e.target.value);
                        }}
                        className={selectClass}
                      >
                        <option value="">Select</option>
                        {locationOptions
                          .filter((loc) => !locationFilter.includes(loc))
                          .map((loc) => (
                            <option key={loc} value={loc}>
                              {loc}
                            </option>
                          ))}
                      </select>
                      <ArrowDown className={`${selectArrowClass} [&_path]:stroke-[#262626]`} />
                    </div>
                    <div className="flex flex-col gap-2">
                      {locationFilter.map((loc) => (
                        <button
                          key={loc}
                          onClick={() => toggleLocation(loc)}
                          className="flex items-center gap-2 text-left text-zinc-600 hover:text-zinc-900"
                        >
                          <span className="flex w-3 shrink-0 items-center justify-center">
                            <CheckIcon />
                          </span>
                          {loc}
                        </button>
                      ))}
                      {locationOptions.length === 0 && (
                        <p className="text-zinc-400">No locations yet</p>
                      )}
                    </div>
                  </div>

                  {/* Merchandise */}
                  <div className="flex w-48 flex-col gap-3 px-5">
                    <div className="flex items-center justify-between">
                      <p className="font-medium text-zinc-800">Merchandise</p>
                      <button
                        aria-label="Clear merchandise filter"
                        onClick={() => onMerchFilterChange([])}
                        className="text-zinc-400 hover:text-zinc-700"
                      >
                        ×
                      </button>
                    </div>
                    <div className="relative">
                      <select
                        value=""
                        onChange={(e) => {
                          if (e.target.value) toggleMerch(e.target.value);
                        }}
                        className={selectClass}
                      >
                        <option value="">Select</option>
                        {merchOptions
                          .filter((tag) => !merchFilter.includes(tag))
                          .map((tag) => (
                            <option key={tag} value={tag}>
                              {tag}
                            </option>
                          ))}
                      </select>
                      <ArrowDown className={`${selectArrowClass} [&_path]:stroke-[#262626]`} />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {merchFilter.map((tag) => (
                        <button
                          key={tag}
                          onClick={() => toggleMerch(tag)}
                          className="rounded-full border border-zinc-300 bg-zinc-100 px-3 py-1 text-xs text-zinc-800"
                        >
                          {tag}
                        </button>
                      ))}
                      {merchOptions.length === 0 && (
                        <p className="text-zinc-400">No tags yet</p>
                      )}
                    </div>
                  </div>

                  {/* Earliest Notice Date */}
                  {noticeDateField && (
                    <div className="flex w-44 flex-col gap-3 pl-5">
                      <div className="flex items-center justify-between">
                        <p className="font-medium text-zinc-800">
                          Earliest Notice Date
                        </p>
                        <button
                          aria-label="Clear notice date filter"
                          onClick={() => onNoticeDateFilterChange(null)}
                          className="text-zinc-400 hover:text-zinc-700"
                        >
                          ×
                        </button>
                      </div>
                      <input
                        type="date"
                        value={noticeDateFilter ?? ""}
                        onChange={(e) =>
                          onNoticeDateFilterChange(e.target.value || null)
                        }
                        className="h-8 rounded-lg border border-zinc-200 bg-white px-2 text-sm text-zinc-600 outline-none"
                      />
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          {viewMode && (
            <div
              role="radiogroup"
              aria-label="Mode"
              className="flex h-[36px] items-center gap-[2px] rounded-full bg-black/[0.04] p-[3px]"
            >
              {(
                [
                  { value: true, label: "View only", Icon: Eye },
                  { value: false, label: "Editing", Icon: Pencil },
                ] as const
              ).map(({ value, label, Icon }) => {
                const selected = viewMode.viewOnly === value;
                return (
                  <button
                    key={label}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={label}
                    title={label}
                    onClick={() => viewMode.onChange(value)}
                    className={`flex h-[30px] w-[36px] items-center justify-center rounded-full transition-colors ${selected
                      ? "bg-white text-[#262626] shadow-[0_1px_3px_rgba(0,0,0,0.1)]"
                      : "text-[#A5A5A5] hover:text-[#262626]"
                      }`}
                  >
                    <Icon size={18} strokeWidth={1.5} />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}