"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { Copy, Link as LinkIcon, MoreVertical, Pencil, Trash2, UserPlus } from "lucide-react";
import ShareFormModal from "@/components/modals/ShareFormModal";
import TimeIcon from "@/components/icons/TimeIcon";
import EyeIcon from "@/components/icons/EyeIcon";
import UserIcon from "@/components/icons/UserIcon";
import PortfolioDeleteConfirm from "@/components/my-portfolios/dashboard/PortfolioDeleteConfirm";
import useClickOutside from "@/components/hooks/useClickOutside";
import { MenuItem, Metric } from "@/components/OrganizerFormCard";

export type InvoiceRow = {
  id: string;
  title: string;
  status: string;
  created_at: string;
  updated_at?: string | null;
  due_date?: string | null;
  public_url?: string | null;
  slug?: string | null;
  views: number;
  applications_count: number;
  /** Form whose applicants payments are verified against */
  form_id?: string | null;
  form_title?: string | null;
  tab?: string | null;
};

type Props = {
  invoice: InvoiceRow;
  onChanged?: () => void | Promise<void>;
};

const DEFAULT_TAB = "All Submissions";
// TODO: match the real public invoice route
const publicPath = (invoice: InvoiceRow) => invoice.public_url || (invoice.slug ? `/pay/${invoice.slug}` : null);

/** Small "$ + lines" badge that marks a card as an invoice */
function InvoiceBadge() {
  return (
    <span
      aria-hidden="true"
      className="absolute bottom-[6px] right-[6px] flex h-[26px] w-[26px] items-center justify-center rounded-[8px] bg-white text-[#262626]"
    >
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M8 4.5h8v10.5H2.5V10" />
        <path d="M8 8h8M2.5 11.5H16M10.5 8v7" />
        <path d="M4.5 2.5v6M6 3.7H4a1 1 0 0 0 0 2h1a1 1 0 0 1 0 2H3" />
      </svg>
    </span>
  );
}

export default function OrganizerInvoiceCard({ invoice, onChanged }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(invoice.title);
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  useClickOutside(menuRef, () => setMenuOpen(false), { enabled: menuOpen });

  const displayTitle = invoice.title || "Untitled Invoice Form";
  const status =
    invoice.status === "receiving"
      ? "Receiving"
      : invoice.status === "draft"
        ? "Draft"
        : invoice.status === "closed"
          ? "Closed"
          : invoice.status === "inactive"
            ? "Inactive · Limit Reached"
            : "Inactive";
  const editedDate = new Date(invoice.updated_at || invoice.created_at)
    .toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
    .replace(/^([A-Za-z]{3}) /, "$1. ");
  const year = new Date(invoice.due_date || invoice.created_at).getFullYear();

  async function mutate(method: "PATCH" | "POST" | "DELETE", body?: object) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(`/api/invoices/${invoice.id}`, {
        method,
        headers: { "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Unable to update invoice");
      setEditing(false);
      setDeleteOpen(false);
      setMenuOpen(false);
      await onChanged?.();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update invoice");
    } finally {
      setBusy(false);
    }
  }

  async function copyUrl() {
    setMenuOpen(false);
    const path = publicPath(invoice);
    if (!path) {
      setMessage("Publish this invoice first to get its public URL.");
      return;
    }
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setMessage("Invoice URL copied.");
    } catch {
      setMessage("Unable to copy the invoice URL. Please try again.");
    }
  }

  return (
    <article className="relative flex w-full min-w-0 gap-[12px] rounded-[20px] bg-white p-[14px] text-[#262626] shadow-[0_3px_12px_rgba(0,0,0,0.06)] sm:gap-[16px]">
      <Link
        href={`/organizer/invoices/${invoice.id}`}
        aria-label={`View payments for ${displayTitle}`}
        className="relative flex min-h-[116px] w-[72px] shrink-0 items-center justify-center rounded-[14px] bg-[#F7F7F7] text-[28px] font-semibold text-[#999999] sm:w-[100px] sm:text-[32px]"
      >
        {year}
        <InvoiceBadge />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col gap-[14px] py-[3px]">
        <div className="flex min-h-[20px] items-center justify-between gap-3">
          <span className="inline-flex items-center gap-[9px] text-[15px] leading-[140%]">
            <span className={`h-[12px] w-[12px] shrink-0 rounded-full ${invoice.status === "receiving" ? "bg-[#00CC00]" : "bg-[#A5A5A5]"}`} />
            {status}
          </span>
          <div ref={menuRef} className="relative shrink-0">
            <button
              ref={menuButtonRef}
              type="button"
              aria-label={`More options for ${displayTitle}`}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-controls={menuId}
              onClick={() => setMenuOpen(!menuOpen)}
              className="flex h-[24px] w-[24px] items-center justify-center rounded-full hover:bg-[#F7F7F7] focus-visible:outline-2"
              disabled={busy}
            >
              <MoreVertical size={20} strokeWidth={1.5} />
            </button>
            {menuOpen && (
              <div
                id={menuId}
                role="menu"
                aria-label="Invoice options"
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setMenuOpen(false);
                    menuButtonRef.current?.focus();
                  }
                }}
                className="absolute right-0 top-[32px] z-30 flex w-[224px] flex-col gap-[5px] rounded-[15px] bg-white p-[10px] drop-shadow-[2px_2px_5px_rgba(0,0,0,0.1)]"
              >
                <MenuItem
                  icon={UserPlus}
                  label="Share Access"
                  autoFocus
                  onClick={() => {
                    setMenuOpen(false);
                    setShareOpen(true);
                  }}
                />
                <MenuItem icon={LinkIcon} label="Copy Invoice URL" onClick={() => void copyUrl()} />
                <MenuItem
                  icon={Pencil}
                  label="Edit Name"
                  onClick={() => {
                    setTitle(invoice.title);
                    setEditing(true);
                    setMenuOpen(false);
                  }}
                />
                <div role="separator" className="flex h-[20px] shrink-0 items-center">
                  <span className="h-px w-full bg-[#D3D3D3]" />
                </div>
                <MenuItem icon={Copy} label="Duplicate" onClick={() => void mutate("POST")} />
                <MenuItem
                  icon={Trash2}
                  label="Delete"
                  danger
                  onClick={() => {
                    setMenuOpen(false);
                    setDeleteOpen(true);
                  }}
                />
              </div>
            )}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-[2px]">
          {editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (title.trim()) void mutate("PATCH", { title: title.trim() });
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                autoFocus
                aria-label="Invoice name"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setEditing(false);
                }}
                required
                disabled={busy}
                className="w-full min-w-0 border-b border-[#A5A5A5] bg-transparent text-[20px] outline-none"
              />
              <button type="submit" disabled={busy || !title.trim()} className="text-sm underline disabled:opacity-40">
                {busy ? "Saving..." : "Save"}
              </button>
              <button type="button" onClick={() => setEditing(false)} disabled={busy} className="text-sm text-[#999999]">
                Cancel
              </button>
            </form>
          ) : (
            <Link href={`/organizer/invoices/${invoice.id}`} className="truncate text-[20px] leading-[140%]">
              {displayTitle}
            </Link>
          )}

          <p className="m-0 truncate text-[14px] leading-[140%] text-[#A5A5A5]">
            {invoice.form_id ? (
              <>
                Verify linked to{" "}
                <Link href={`/organizer/forms/${invoice.form_id}`} className="italic underline hover:text-[#262626]">
                  {invoice.form_title || "Untitled Form"} - {invoice.tab || DEFAULT_TAB}
                </Link>
              </>
            ) : (
              "Not linked to a form"
            )}
          </p>
        </div>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-[16px] gap-y-[10px] text-[13px] sm:text-[14px]">
          <div className="flex flex-wrap items-center gap-x-[14px] gap-y-[10px]">
            <Metric label="Last Edited"><TimeIcon size={20} /><span>{editedDate}</span></Metric>
            <Metric label="Visitors"><EyeIcon size={20} /><span>{invoice.views ?? 0}</span></Metric>
            <Metric label="Submissions"><UserIcon size={20} /><span>{invoice.applications_count ?? 0}</span></Metric>
          </div>
          <Link href={`/organizer/invoices/${invoice.id}/edit`} className="shrink-0 underline underline-offset-[4px] hover:opacity-70">
            Edit Form
          </Link>
        </div>

        {message && <p role="alert" className="absolute left-[16px] right-[16px] top-full mt-[4px] text-[13px] text-[#666666]">{message}</p>}
        {busy && !editing && <p role="status" className="sr-only">Updating invoice...</p>}
      </div>

      <PortfolioDeleteConfirm
        open={deleteOpen}
        onClose={() => {
          if (!busy) setDeleteOpen(false);
        }}
        onCancel={() => setDeleteOpen(false)}
        onConfirmDelete={() => void mutate("DELETE")}
        title="Delete this invoice?"
        subtitle="This invoice and its payment records cannot be recovered after deletion."
        isDeleting={busy}
      />
      <ShareFormModal
        open={shareOpen}
        formId={invoice.id}
        kind="invoice"
        onClose={() => {
          setShareOpen(false);
          menuButtonRef.current?.focus();
        }}
      />
    </article>
  );
}