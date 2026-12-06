"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ChevronDown, Download, Info, Search } from "lucide-react";

import Navbar from "@/components/Navbar";
import { formatEventDate } from "@/lib/eventDates";
import { DEFAULT_TRACKING_TAB, type Invoice } from "@/lib/invoiceFieldPresets";

/* ---------- Types ---------- */
type PaymentStatus = "paid" | "pending" | "unpaid" | "refunded" | "failed";

type PaymentLine = {
  item_id: string;
  name: string;
  quantity: number;
  price_cents: number;
  kind: "item" | "add_on";
};

/** One row per applicant; unpaid applicants from the tracked tab come back with no lines */
type PaymentRow = {
  id: string;
  applicationId: string | null;
  applicant: {
    firstName?: string | null;
    lastName?: string | null;
    displayName?: string | null;
    businessName?: string | null;
    email?: string | null;
  };
  status: PaymentStatus;
  lines: PaymentLine[];
  subtotal_cents: number;
  /** Fees the applicant paid on top */
  fees_cents: number;
  /** What the applicant was charged */
  total_cents: number;
  /** What the organizer receives */
  net_cents: number;
  note: string | null;
  paidAt: string | null;
  createdAt: string;
  /** In the tracked form tab (false = paid without being listed) */
  listed: boolean;
};

type Filter = "all" | "paid" | "outstanding" | "refunded";
type Order = "newest" | "alphabetical" | "amount";

/* ---------- Constants / helpers ---------- */
const STATUS: Record<PaymentStatus, { label: string; dot: string }> = {
  paid: { label: "Paid", dot: "bg-[#14B814]" },
  pending: { label: "Pending", dot: "bg-[#F5B400]" },
  unpaid: { label: "Unpaid", dot: "bg-[#A5A5A5]" },
  refunded: { label: "Refunded", dot: "bg-[#262626]" },
  failed: { label: "Failed", dot: "bg-[#FF4603]" },
};

const FILTERS: { value: Filter; label: string; match: (s: PaymentStatus) => boolean }[] = [
  { value: "all", label: "All", match: () => true },
  { value: "paid", label: "Paid", match: (s) => s === "paid" },
  { value: "outstanding", label: "Outstanding", match: (s) => s === "unpaid" || s === "pending" || s === "failed" },
  { value: "refunded", label: "Refunded", match: (s) => s === "refunded" },
];

const SELECT =
  "h-[34px] cursor-pointer appearance-none rounded-full border border-[#A5A5A5]/50 bg-white pl-[14px] pr-[34px] font-inter text-[13px] text-[#262626] outline-none focus:border-[#262626]/60";

const money = (cents: number | null | undefined) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format((cents ?? 0) / 100);

const shortDate = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).format(new Date(iso))
    : "—";

const applicantName = (a: PaymentRow["applicant"]) =>
  a.displayName?.trim() ||
  [a.firstName, a.lastName].filter(Boolean).join(" ").trim() ||
  a.businessName?.trim() ||
  a.email?.trim() ||
  "Unknown applicant";

const itemSummary = (lines: PaymentLine[]) =>
  lines.map((l) => (l.quantity > 1 ? `${l.name} ×${l.quantity}` : l.name)).join(", ");

/* ---------- CSV ---------- */
function toCsv(rows: PaymentRow[]) {
  const esc = (v: unknown) => {
    let s = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // block spreadsheet formula injection
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const header = ["Name", "Business", "Email", "Status", "Items", "Subtotal", "Fees", "Total", "Net", "Paid on", "Note"];
  const body = rows.map((r) => [
    applicantName(r.applicant),
    r.applicant.businessName,
    r.applicant.email,
    STATUS[r.status].label,
    itemSummary(r.lines),
    money(r.subtotal_cents),
    money(r.fees_cents),
    money(r.total_cents),
    money(r.net_cents),
    r.paidAt ? new Date(r.paidAt).toISOString().slice(0, 10) : "",
    r.note,
  ]);
  return [header, ...body].map((row) => row.map(esc).join(",")).join("\n");
}

function downloadCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/* ---------- Pieces ---------- */
function StatusPill({ status }: { status: PaymentStatus }) {
  return (
    <span className="inline-flex items-center gap-[6px] text-[13px] text-[#262626]">
      <span className={`h-[7px] w-[7px] rounded-full ${STATUS[status].dot}`} />
      {STATUS[status].label}
    </span>
  );
}

function SummaryCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex flex-col gap-[4px] rounded-[15px] bg-white px-[16px] py-[14px] font-inter">
      <span className="text-[12px] text-[#A5A5A5]">{label}</span>
      <span className="text-[20px] leading-[140%] text-[#262626]">{value}</span>
      {sub && <span className="text-[12px] text-[#A5A5A5]">{sub}</span>}
    </div>
  );
}

function PaymentDetail({ row }: { row: PaymentRow }) {
  if (!row.lines.length) {
    return <p className="m-0 text-[13px] text-[#A5A5A5]">Hasn&apos;t paid yet.</p>;
  }
  const line = "flex justify-between gap-[12px]";
  return (
    <div className="grid grid-cols-1 gap-[24px] md:grid-cols-[minmax(0,1fr)_260px]">
      <div className="flex flex-col gap-[8px] text-[13px] text-[#262626]">
        {row.lines.map((l, i) => (
          <div key={`${l.item_id}-${i}`} className={line}>
            <span>
              {l.name}
              {l.quantity > 1 && <span className="text-[#A5A5A5]"> ×{l.quantity}</span>}
              {l.kind === "add_on" && <span className="ml-[6px] text-[#A5A5A5]">(Add on)</span>}
            </span>
            <span>{money(l.price_cents * l.quantity)}</span>
          </div>
        ))}
        {row.note && (
          <p className="m-0 mt-[8px] rounded-[10px] bg-[#F7F7F7] px-[12px] py-[8px] text-[#262626]">
            <span className="text-[#A5A5A5]">Note: </span>
            {row.note}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-[6px] text-[13px] text-[#262626]">
        <div className={line}>
          <span className="text-[#A5A5A5]">Subtotal</span>
          <span>{money(row.subtotal_cents)}</span>
        </div>
        <div className={line}>
          <span className="text-[#A5A5A5]">Fees paid by applicant</span>
          <span>{money(row.fees_cents)}</span>
        </div>
        <div className={`${line} border-t border-[#E9E9E9] pt-[6px]`}>
          <span>Charged</span>
          <span>{money(row.total_cents)}</span>
        </div>
        <div className={line}>
          <span>You receive</span>
          <span>{money(row.net_cents)}</span>
        </div>
      </div>
    </div>
  );
}

/* ---------- Page ---------- */
export default function OrganizerInvoicePage() {
  const params = useParams();
  const invoiceId = params.invoiceId as string;

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [filter, setFilter] = useState<Filter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [order, setOrder] = useState<Order>("newest");
  const [expanded, setExpanded] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setErrorMsg(null);

    const [invoiceRes, paymentsRes] = await Promise.all([
      fetch(`/api/invoices/${invoiceId}`, { cache: "no-store" }),
      fetch(`/api/invoices/${invoiceId}/payments`, { cache: "no-store" }),
    ]);

    const invoiceJson = await invoiceRes.json().catch(() => null);
    if (!invoiceRes.ok || !invoiceJson?.invoice) {
      setNotFound(true);
      setLoading(false);
      return;
    }
    setInvoice(invoiceJson.invoice);

    const paymentsJson = await paymentsRes.json().catch(() => ({}));
    if (!paymentsRes.ok) {
      setPayments([]);
      setErrorMsg(paymentsJson?.error ?? `Request failed (${paymentsRes.status})`);
    } else {
      setPayments(Array.isArray(paymentsJson.payments) ? paymentsJson.payments : []);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (invoiceId) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceId]);

  const stats = useMemo(() => {
    const paid = payments.filter((p) => p.status === "paid");
    return {
      collected: paid.reduce((sum, p) => sum + (p.net_cents ?? 0), 0),
      paid: paid.length,
      outstanding: payments.filter((p) => FILTERS[2].match(p.status)).length,
      counts: Object.fromEntries(
        FILTERS.map((f) => [f.value, payments.filter((p) => f.match(p.status)).length]),
      ) as Record<Filter, number>,
    };
  }, [payments]);

  const visible = useMemo(() => {
    const match = FILTERS.find((f) => f.value === filter)!.match;
    let result = payments.filter((p) => match(p.status));

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      result = result.filter((p) =>
        [p.applicant.firstName, p.applicant.lastName, p.applicant.displayName, p.applicant.businessName, p.applicant.email]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(q),
      );
    }

    const sorted = [...result];
    if (order === "alphabetical") {
      sorted.sort((a, b) => applicantName(a.applicant).localeCompare(applicantName(b.applicant)));
    } else if (order === "amount") {
      sorted.sort((a, b) => (b.total_cents ?? 0) - (a.total_cents ?? 0));
    } else {
      const t = (p: PaymentRow) => new Date(p.paidAt ?? p.createdAt).getTime();
      sorted.sort((a, b) => t(b) - t(a));
    }
    return sorted;
  }, [payments, filter, searchQuery, order]);

  /* ---------- Render ---------- */
  if (notFound) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F7F7F7]">
        <p className="font-inter text-[14px] text-[#A5A5A5]">Invoice not found.</p>
      </main>
    );
  }

  const title = invoice?.title || "Untitled Invoice Form";
  const editHref = `/organizer/invoices/${invoiceId}/edit`;

  return (
    <main className="min-h-screen bg-[#F7F7F7]">
      <Navbar />

      {/* Header */}
      <div className="px-[25px] pt-[30px] sm:px-10 lg:px-[150px]">
        <div className="mx-auto flex w-full max-w-[1212px] flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-[6px]">
            <div className="flex items-center gap-[12px] font-inter text-[20px] leading-[140%] text-[#262626]">
              <Link href="/my-forms" aria-label="Back to My Forms" className="hover:opacity-70">
                <ArrowLeft className="h-6 w-6" strokeWidth={1.5} />
              </Link>
              <span>{title}</span>
              <span aria-hidden="true">/</span>
              <span>Payments</span>
            </div>
            <div className="flex items-center gap-[15px] pl-[36px] font-inter text-[13px] text-[#A5A5A5]">
              <span className="flex items-center gap-[5px] text-[#262626]">
                <span
                  className={`h-[7px] w-[7px] rounded-full ${
                    invoice?.status === "receiving" ? "bg-[#14B814]" : "bg-[#A5A5A5]"
                  }`}
                />
                <span className="capitalize">{invoice?.status || "draft"}</span>
              </span>
              <span>
                {stats.paid} payment{stats.paid === 1 ? "" : "s"}
              </span>
              <Link href={editHref} className="hover:text-[#262626] hover:underline">
                Edit Form
              </Link>
            </div>
          </div>

          <div className="flex items-center gap-[10px]">
            <button
              type="button"
              disabled={!visible.length}
              onClick={() => downloadCsv(`${title.replace(/[^\w\- ]+/g, "").trim() || "invoice"} payments.csv`, toCsv(visible))}
              className="flex h-[34px] cursor-pointer items-center gap-[8px] rounded-full border border-[#262626] px-[18px] font-inter text-[15px] text-[#262626] transition-colors hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download aria-hidden="true" className="h-[16px] w-[16px]" strokeWidth={1.5} />
              Export CSV
            </button>
            <Link
              href={editHref}
              className="flex h-[34px] w-[150px] items-center justify-center rounded-full bg-[#262626] font-inter text-[15px] text-white transition-colors hover:bg-black"
            >
              Edit Form
            </Link>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="px-5 pb-[40px] pt-[30px]">
        <div className="mx-auto flex w-full max-w-[1212px] flex-col gap-[24px]">
          {/* Summary */}
          <div className="grid grid-cols-2 gap-[12px] md:grid-cols-4">
            <SummaryCard label="Collected" value={money(stats.collected)} sub="After fees" />
            <SummaryCard label="Paid" value={String(stats.paid)} />
            <SummaryCard label="Outstanding" value={String(stats.outstanding)} />
            <SummaryCard label="Due" value={invoice?.due_date ? formatEventDate(invoice.due_date) : "No due date"} />
          </div>

          {/* Tracking */}
          {invoice && (
            <div className="flex flex-wrap items-center gap-[8px] font-inter text-[13px] text-[#A5A5A5]">
              <Info aria-hidden="true" className="h-[14px] w-[14px]" strokeWidth={1.5} />
              {invoice.form_id ? (
                <>
                  <span>Tracking applicants from</span>
                  <Link href={`/organizer/forms/${invoice.form_id}`} className="italic text-[#262626] underline hover:opacity-70">
                    {invoice.form_title ?? "Untitled Form"} - {invoice.tab || DEFAULT_TRACKING_TAB}
                  </Link>
                  {invoice.allow_unlisted && <span>· unlisted applicants can pay</span>}
                </>
              ) : (
                <span>
                  Not linked to a form, so only people who&apos;ve paid show here.{" "}
                  <Link href={editHref} className="text-[#262626] underline hover:opacity-70">
                    Link one
                  </Link>
                </span>
              )}
            </div>
          )}

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-[12px]">
            <div role="tablist" aria-label="Payment status" className="flex items-center gap-[20px] font-inter text-[15px]">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.value}
                  onClick={() => setFilter(f.value)}
                  className={`cursor-pointer border-b pb-[2px] ${
                    filter === f.value
                      ? "border-[#262626] text-[#262626]"
                      : "border-transparent text-[#A5A5A5] hover:text-[#262626]"
                  }`}
                >
                  {f.label} <span className="text-[#A5A5A5]">{stats.counts[f.value]}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-[10px]">
              <label className="relative">
                <Search
                  aria-hidden="true"
                  className="pointer-events-none absolute left-[12px] top-1/2 h-[14px] w-[14px] -translate-y-1/2 text-[#A5A5A5]"
                  strokeWidth={1.5}
                />
                <input
                  type="search"
                  aria-label="Search applicants"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search"
                  className="h-[34px] w-[200px] rounded-full border border-[#A5A5A5]/50 bg-white pl-[32px] pr-[14px] font-inter text-[13px] text-[#262626] outline-none placeholder:text-[#A5A5A5] focus:border-[#262626]/60"
                />
              </label>
              <label className="relative">
                <span className="sr-only">Sort by</span>
                <select value={order} onChange={(e) => setOrder(e.target.value as Order)} className={SELECT}>
                  <option value="newest">Newest</option>
                  <option value="alphabetical">Alphabetical</option>
                  <option value="amount">Amount</option>
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-[12px] top-1/2 h-[14px] w-[14px] -translate-y-1/2 text-[#A5A5A5]"
                  strokeWidth={1.5}
                />
              </label>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-hidden rounded-[15px] bg-white font-inter">
            {errorMsg ? (
              <div className="flex flex-col items-center gap-[10px] py-[60px] text-[14px]">
                <p className="m-0 text-[#FF4603]">{errorMsg}</p>
                <button type="button" onClick={load} className="cursor-pointer text-[#262626] underline">
                  Try again
                </button>
              </div>
            ) : loading ? (
              <p className="m-0 py-[60px] text-center text-[14px] text-[#A5A5A5]">Loading…</p>
            ) : !visible.length ? (
              <p className="m-0 py-[60px] text-center text-[14px] text-[#A5A5A5]">
                {payments.length ? "No payments match these filters." : "No payments yet."}
              </p>
            ) : (
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E9E9E9] text-[12px] text-[#A5A5A5]">
                    <th className="px-[16px] py-[12px] font-normal">Applicant</th>
                    <th className="hidden px-[16px] py-[12px] font-normal md:table-cell">Items</th>
                    <th className="px-[16px] py-[12px] text-right font-normal">Total</th>
                    <th className="px-[16px] py-[12px] font-normal">Status</th>
                    <th className="hidden px-[16px] py-[12px] font-normal md:table-cell">Paid on</th>
                    <th className="w-[44px]" />
                  </tr>
                </thead>
                <tbody>
                  {visible.map((row) => {
                    const open = expanded === row.id;
                    return (
                      <Fragment key={row.id}>
                        <tr
                          onClick={() => setExpanded(open ? null : row.id)}
                          className="cursor-pointer border-b border-[#F2F2F2] text-[14px] text-[#262626] last:border-0 hover:bg-[#FAFAFA]"
                        >
                          <td className="px-[16px] py-[12px]">
                            <div className="flex flex-col">
                              <span>{applicantName(row.applicant)}</span>
                              <span className="text-[12px] text-[#A5A5A5]">
                                {[row.applicant.businessName, row.applicant.email].filter(Boolean).join(" · ")}
                                {!row.listed && " · Not in tracked tab"}
                              </span>
                            </div>
                          </td>
                          <td className="hidden max-w-[320px] truncate px-[16px] py-[12px] text-[13px] text-[#A5A5A5] md:table-cell">
                            {itemSummary(row.lines) || "—"}
                          </td>
                          <td className="px-[16px] py-[12px] text-right">{row.lines.length ? money(row.total_cents) : "—"}</td>
                          <td className="px-[16px] py-[12px]">
                            <StatusPill status={row.status} />
                          </td>
                          <td className="hidden px-[16px] py-[12px] text-[13px] md:table-cell">{shortDate(row.paidAt)}</td>
                          <td className="px-[12px] py-[12px]">
                            <button
                              type="button"
                              aria-expanded={open}
                              aria-label={open ? "Hide payment details" : "Show payment details"}
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpanded(open ? null : row.id);
                              }}
                              className="cursor-pointer text-[#A5A5A5] hover:text-[#262626]"
                            >
                              <ChevronDown
                                className={`h-[16px] w-[16px] transition-transform ${open ? "rotate-180" : ""}`}
                                strokeWidth={1.5}
                              />
                            </button>
                          </td>
                        </tr>
                        {open && (
                          <tr className="border-b border-[#F2F2F2] bg-[#FCFCFC]">
                            <td colSpan={6} className="px-[16px] py-[16px]">
                              <PaymentDetail row={row} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}