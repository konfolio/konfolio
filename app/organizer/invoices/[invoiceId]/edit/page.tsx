"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Info,
  MapPin,
  Pencil,
  Plus,
  ShoppingCart,
  X,
} from "lucide-react";

import Navbar from "@/components/Navbar";
import TagPicker from "@/components/TagPicker";
import PublishFormModal from "@/components/modals/PublishFormModal";
import SetLimitModal from "@/components/modals/SetLimitModal";
import EventCalendar from "@/components/forms/EventCalendar";
import { formatEventDate } from "@/lib/eventDates";

/* ---------- Types ---------- */
type Invoice = {
  id: string;
  title: string;
  status: string;
  due_date: string | null;
  event_address: string | null;
  tags: string[] | null;
  description: string | null;
  cover_image_url: string | null;
  show_cover: boolean | null;
  form_id: string | null;
  form_title: string | null;
  tab: string | null;
  allow_unlisted: boolean | null;
};

type FormOption = { id: string; title: string; tabs?: string[] };

type Tracking = { formId: string; tab: string; allowUnlisted: boolean };

/** Every invoice collects these; payment tracking matches applicants on them */
const IDENTITY_FIELDS = [
  ["First Name", "Last Name"],
  ["Business Name", "Email"],
] as const;

const DEFAULT_TABS = ["All Submissions"];

const SELECT =
  "h-[40px] w-full cursor-pointer appearance-none rounded-[8px] border border-[#A5A5A5]/50 bg-white px-[14px] font-inter text-[15px] text-[#262626] outline-none focus:border-[#262626]/60 disabled:cursor-not-allowed disabled:opacity-50";

/** Closes a popover on outside click or Escape */
function useDismiss(open: boolean, ref: RefObject<HTMLElement | null>, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, ref, onClose]);
}

/* ---------- Pieces ---------- */
function InvoicePageNavigator({
  view,
  onSelect,
}: {
  view: "details" | "cart";
  onSelect: (view: "details" | "cart") => void;
}) {
  const tab = (active: boolean) =>
    `flex min-w-[28px] cursor-pointer justify-center border-b pb-[2px] ${
      active ? "border-[#262626]" : "border-transparent hover:border-[#D3D3D3]"
    }`;

  return (
    <nav
      aria-label="Invoice pages"
      className="flex items-center justify-center gap-[30px] py-[16px] font-inter text-[15px] text-[#262626]"
    >
      <button
        type="button"
        aria-label="Previous page"
        disabled={view === "details"}
        onClick={() => onSelect("details")}
        className="mr-[30px] cursor-pointer disabled:cursor-default disabled:text-[#D3D3D3]"
      >
        <ChevronLeft className="h-5 w-5" strokeWidth={1.5} />
      </button>
      <span>Pages</span>
      <button
        type="button"
        aria-current={view === "details" ? "page" : undefined}
        onClick={() => onSelect("details")}
        className={tab(view === "details")}
      >
        1
      </button>
      <button
        type="button"
        aria-label="Cart"
        aria-current={view === "cart" ? "page" : undefined}
        onClick={() => onSelect("cart")}
        className={tab(view === "cart")}
      >
        <ShoppingCart className="h-[18px] w-[18px]" strokeWidth={1.5} />
      </button>
      {/* TODO: extra pages for invoices */}
      <button
        type="button"
        aria-label="Add page"
        disabled
        title="More pages coming soon"
        className="cursor-not-allowed text-[#D3D3D3]"
      >
        <Plus className="h-5 w-5" strokeWidth={1.5} />
      </button>
      <button
        type="button"
        aria-label="Next page"
        disabled={view === "cart"}
        onClick={() => onSelect("cart")}
        className="ml-[30px] cursor-pointer disabled:cursor-default disabled:text-[#D3D3D3]"
      >
        <ChevronRight className="h-5 w-5" strokeWidth={1.5} />
      </button>
    </nav>
  );
}

/** Read-only preview of a fixed applicant field */
function LockedField({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-[8px] md:w-[450px] md:max-w-full">
      <span className="font-inter text-[17px] leading-[140%] text-[#262626]">
        {label}
        <span className="ml-[5px] text-[#DC2626]">*</span>
      </span>
      <div aria-hidden="true" className="h-[40px] w-full rounded-[8px] border border-[#A5A5A5]/50 bg-white" />
    </div>
  );
}

/** Popover to change which form + tab payments are tracked against */
function TrackingEditor({
  forms,
  initial,
  onSave,
  onCancel,
}: {
  forms: FormOption[];
  initial: Tracking;
  onSave: (next: Tracking) => void;
  onCancel: () => void;
}) {
  const [formId, setFormId] = useState(initial.formId);
  const [tab, setTab] = useState(initial.tab);
  const [allowUnlisted, setAllowUnlisted] = useState(initial.allowUnlisted);

  const selected = forms.find((f) => f.id === formId);
  const tabs = selected?.tabs?.length ? selected.tabs : DEFAULT_TABS;
  const canSave = !formId || Boolean(tab);

  return (
    <div
      role="dialog"
      aria-label="Payment tracking"
      className="absolute left-0 top-full z-40 mt-[8px] flex w-[320px] flex-col gap-[14px] rounded-[15px] bg-white p-[16px] shadow-[2px_4px_25px_rgba(0,0,0,0.12)]"
    >
      <label className="flex flex-col gap-[6px] font-inter text-[13px] text-[#A5A5A5]">
        Form
        <select
          value={formId}
          onChange={(e) => {
            setFormId(e.target.value);
            setTab(e.target.value ? DEFAULT_TABS[0] : "");
          }}
          className={SELECT}
        >
          <option value="">Not linked</option>
          {forms.map((f) => (
            <option key={f.id} value={f.id}>
              {f.title}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-[6px] font-inter text-[13px] text-[#A5A5A5]">
        Tab
        <select value={tab} onChange={(e) => setTab(e.target.value)} disabled={!formId} className={SELECT}>
          {!formId && <option value="">Select a form first</option>}
          {formId &&
            tabs.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
        </select>
      </label>

      <label className="flex cursor-pointer items-center gap-[8px] font-inter text-[12px] text-[#A5A5A5]">
        <input
          type="checkbox"
          checked={allowUnlisted}
          disabled={!formId}
          onChange={(e) => setAllowUnlisted(e.target.checked)}
          className="size-[13px] accent-[#262626]"
        />
        Allow applicants not listed in this tab to pay
      </label>

      <div className="flex justify-end gap-[10px]">
        <button
          type="button"
          onClick={onCancel}
          className="h-[30px] cursor-pointer rounded-full border border-[#262626] px-[16px] font-inter text-[13px] text-[#262626] hover:bg-black/5"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={!canSave}
          onClick={() => onSave({ formId, tab: formId ? tab : "", allowUnlisted: formId ? allowUnlisted : false })}
          className="h-[30px] cursor-pointer rounded-full bg-[#262626] px-[16px] font-inter text-[13px] text-white hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
        >
          Save
        </button>
      </div>
    </div>
  );
}

/** Grows a textarea to fit its content */
const autoGrow = (el: HTMLTextAreaElement | null) => {
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
};

/* ---------- Page ---------- */
export default function EditInvoicePage() {
  const params = useParams();
  const invoiceId = params.invoiceId as string;

  const saveQueue = useRef<Promise<Response | null>>(Promise.resolve(null));
  const dateRef = useRef<HTMLDivElement>(null);
  const trackingRef = useRef<HTMLDivElement>(null);

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [appCount, setAppCount] = useState(0);
  const [forms, setForms] = useState<FormOption[]>([]);
  const [view, setView] = useState<"details" | "cart">("details");
  const [saving, setSaving] = useState(false);

  const [address, setAddress] = useState("");
  const [editingAddress, setEditingAddress] = useState(false);
  const [description, setDescription] = useState("");
  const [editingDescription, setEditingDescription] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);

  const [setLimitOpen, setSetLimitOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publicUrl, setPublicUrl] = useState<string | null>(null);

  useDismiss(dateOpen, dateRef, () => setDateOpen(false));
  useDismiss(trackingOpen, trackingRef, () => setTrackingOpen(false));

  /* ---------- Loading ---------- */
  useEffect(() => {
    if (!invoiceId) return;
    let cancelled = false;

    const load = async () => {
      const [invoiceRes, formsRes] = await Promise.all([
        fetch(`/api/invoices/${invoiceId}`, { cache: "no-store" }),
        fetch("/api/invoices/forms", { cache: "no-store" }),
      ]);
      const invoiceJson = await invoiceRes.json().catch(() => null);
      if (cancelled) return;

      if (!invoiceRes.ok || !invoiceJson?.invoice) {
        setNotFound(true);
        return;
      }

      const inv: Invoice = invoiceJson.invoice;
      setInvoice(inv);
      setAppCount(invoiceJson.applicationCount ?? 0);
      setAddress(inv.event_address ?? "");
      setDescription(inv.description ?? "");

      if (formsRes.ok) {
        const formsJson = await formsRes.json().catch(() => null);
        if (!cancelled) setForms(Array.isArray(formsJson?.forms) ? formsJson.forms : []);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [invoiceId]);

  /* ---------- Saving ---------- */
  const enqueueSave = (updates: Partial<Invoice>) => {
    const request = saveQueue.current
      .catch(() => null)
      .then(() =>
        fetch(`/api/invoices/${invoiceId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updates),
        }),
      );
    saveQueue.current = request;
    setSaving(true);
    request.finally(() => setSaving(false));
    return request;
  };

  /** Updates local state and saves */
  const patch = (updates: Partial<Invoice>) => {
    setInvoice((prev) => (prev ? { ...prev, ...updates } : prev));
    enqueueSave(updates);
  };

  /* ---------- Actions ---------- */
  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingCover(true);
    try {
      const { supabase } = await import("@/lib/supabase/browser");
      const ext = (file.name.split(".").pop() ?? "").toLowerCase().replace(/[^a-z0-9]/g, "") || "bin";
      const path = `invoice-covers/${invoiceId}.${ext}`;
      const { error } = await supabase.storage.from("konfolio-images").upload(path, file, { upsert: true });
      if (error) throw error;
      const { data } = supabase.storage.from("konfolio-images").getPublicUrl(path);
      patch({ cover_image_url: data.publicUrl });
    } catch (err) {
      console.error("Cover upload failed:", err);
      alert("Cover upload failed. Try again.");
    } finally {
      setUploadingCover(false);
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const res = await fetch(`/api/invoices/${invoiceId}/publish`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        setPublicUrl(json.publicUrl);
        setPublishOpen(true);
        setInvoice((prev) => (prev ? { ...prev, status: json.status ?? "receiving" } : prev));
      } else {
        alert(json.error || "Couldn't publish the invoice.");
      }
    } finally {
      setPublishing(false);
    }
  };

  const saveTracking = (next: Tracking) => {
    const linked = forms.find((f) => f.id === next.formId);
    patch({
      form_id: next.formId || null,
      form_title: linked?.title ?? null,
      tab: next.tab || null,
      allow_unlisted: next.allowUnlisted,
    });
    setTrackingOpen(false);
  };

  /* ---------- Render ---------- */
  if (notFound) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F7F7F7]">
        <p className="font-inter text-[14px] text-[#A5A5A5]">Invoice not found.</p>
      </main>
    );
  }

  if (!invoice) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F7F7F7]">
        <p className="font-inter text-[14px] text-[#A5A5A5]">Loading…</p>
      </main>
    );
  }

  const title = invoice.title || "Untitled Invoice Form";
  const coverVisible = invoice.show_cover ?? true;
  const trackedTitle = forms.find((f) => f.id === invoice.form_id)?.title ?? invoice.form_title ?? "Untitled Form";
  const navigator = <InvoicePageNavigator view={view} onSelect={setView} />;

  return (
    <main className={`min-h-screen bg-[#F7F7F7] ${setLimitOpen || publishOpen ? "h-screen overflow-hidden" : ""}`}>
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
              <span>Edit Form</span>
            </div>
            <div className="flex items-center gap-[15px] pl-[36px] font-inter text-[13px] text-[#A5A5A5]">
              <span className="flex items-center gap-[5px] text-[#262626]">
                <span
                  className={`h-[7px] w-[7px] rounded-full ${
                    invoice.status === "receiving" ? "bg-[#14B814]" : "bg-[#A5A5A5]"
                  }`}
                />
                <span className="capitalize">{invoice.status || "draft"}</span>
              </span>
              <span>
                {appCount} application{appCount === 1 ? "" : "s"}
              </span>
              <span aria-current="page" className="underline">
                Edit Form
              </span>
              {saving && <span>Saving…</span>}
            </div>
          </div>

          <div className="flex items-center gap-[10px]">
            <button
              type="button"
              onClick={() => setSetLimitOpen(true)}
              className="h-[34px] w-[150px] cursor-pointer rounded-full border border-[#262626] font-inter text-[15px] text-[#262626] transition-colors hover:bg-black/5"
            >
              Set Limit
            </button>
            <button
              type="button"
              onClick={handlePublish}
              disabled={publishing}
              className="h-[34px] w-[150px] cursor-pointer rounded-full bg-[#262626] font-inter text-[15px] text-white transition-colors hover:bg-black disabled:opacity-50"
            >
              {publishing ? "Publishing…" : "Publish"}
            </button>
            <a
              href={`/organizer/invoices/${invoiceId}/preview`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Preview invoice in a new tab"
              title="Preview invoice"
              className="flex h-[34px] w-[34px] items-center justify-center rounded-full border border-[#262626] hover:bg-black/5"
            >
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                <path
                  d="M6 3H3.5A1.5 1.5 0 0 0 2 4.5v8A1.5 1.5 0 0 0 3.5 14h8A1.5 1.5 0 0 0 13 12.5V10M10 2h4m0 0v4m0-4L6.5 9.5"
                  stroke="#262626"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </a>
          </div>
        </div>
      </div>

      {navigator}

      {/* Content */}
      <div className="px-5 pb-[40px]">
        <div className="mx-auto flex w-full max-w-[960px] flex-col gap-[30px]">
          {/* Cover */}
          <div className="relative h-[200px] w-full overflow-hidden rounded-[15px] bg-white">
            {invoice.cover_image_url && (
              <Image
                src={invoice.cover_image_url}
                alt="Cover"
                width={960}
                height={200}
                className={`h-full w-full object-cover transition-opacity ${coverVisible ? "" : "opacity-40"}`}
              />
            )}

            <div className="absolute right-[12px] top-[12px] flex items-center gap-[10px]">
              {invoice.cover_image_url && (
                <button
                  type="button"
                  aria-label="Remove cover image"
                  onClick={() => patch({ cover_image_url: null })}
                  className="cursor-pointer text-[#A5A5A5] hover:text-[#FF4603]"
                >
                  <X className="h-4 w-4" strokeWidth={1.5} />
                </button>
              )}
              <button
                type="button"
                aria-label={coverVisible ? "Hide cover from applicants" : "Show cover to applicants"}
                aria-pressed={!coverVisible}
                onClick={() => patch({ show_cover: !coverVisible })}
                className="cursor-pointer text-[#A5A5A5] hover:text-[#262626]"
              >
                {coverVisible ? (
                  <Eye className="h-[18px] w-[18px]" strokeWidth={1.5} />
                ) : (
                  <EyeOff className="h-[18px] w-[18px]" strokeWidth={1.5} />
                )}
              </button>
            </div>

            <label className="absolute bottom-[12px] right-[12px] cursor-pointer text-[#A5A5A5] hover:text-[#262626]">
              {uploadingCover ? (
                <span className="font-inter text-[12px]">Uploading…</span>
              ) : (
                <ImageIcon aria-label="Upload cover image" className="h-[18px] w-[18px]" strokeWidth={1.5} />
              )}
              <input type="file" accept="image/*" className="hidden" onChange={handleCoverUpload} />
            </label>
          </div>

          {view === "details" ? (
            <>
              {/* Details */}
              <div className="mb-[40px] flex flex-col gap-[25px]">
                <div className="flex flex-col gap-[10px]">
                  <h1 className="m-0 font-inter text-[28px] font-medium text-[#262626]">{title}</h1>

                  {/* Due date */}
                  <div ref={dateRef} className="relative flex items-center gap-[8px] text-[14px] text-[#262626]">
                    <button
                      type="button"
                      aria-expanded={dateOpen}
                      onClick={() => setDateOpen((v) => !v)}
                      className="flex cursor-pointer items-center gap-[8px] text-left hover:text-[#A5A5A5]"
                    >
                      <Calendar aria-hidden="true" className="h-4 w-4 text-[#A5A5A5]" strokeWidth={1.2} />
                      {invoice.due_date ? `Due on ${formatEventDate(invoice.due_date)}` : "No due date"}
                    </button>

                    {dateOpen && (
                      <div className="absolute left-0 top-full z-40 mt-[8px] flex flex-col items-start gap-[6px]">
                        <EventCalendar
                          start={invoice.due_date ?? ""}
                          end={invoice.due_date ?? ""}
                          onChange={(start) => {
                            patch({ due_date: start });
                            setDateOpen(false);
                          }}
                        />
                        {invoice.due_date && (
                          <button
                            type="button"
                            onClick={() => {
                              patch({ due_date: null });
                              setDateOpen(false);
                            }}
                            className="cursor-pointer rounded-full bg-white px-[12px] py-[4px] font-inter text-[13px] text-[#262626] shadow-[2px_4px_25px_rgba(0,0,0,0.12)] hover:bg-[#F7F7F7]"
                          >
                            No due date
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Address */}
                  <div className="flex items-center gap-[8px] text-[14px] text-[#262626]">
                    <MapPin aria-hidden="true" className="h-4 w-4 text-[#A5A5A5]" strokeWidth={1.2} />
                    {editingAddress ? (
                      <input
                        type="text"
                        autoFocus
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") e.currentTarget.blur();
                        }}
                        onBlur={() => {
                          setEditingAddress(false);
                          patch({ event_address: address.trim() || null });
                        }}
                        placeholder="Event Address"
                        className="rounded-[8px] border border-[#E9E9E9] bg-white px-[8px] py-[2px] text-[14px] text-[#262626] outline-none focus:border-[#C0BDB4]"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingAddress(true)}
                        className="text-left hover:text-[#A5A5A5]"
                      >
                        {invoice.event_address || "Event Address"}
                      </button>
                    )}
                  </div>
                </div>

                {/* Tags */}
                <div className="flex flex-wrap items-center gap-[10px]">
                  <TagPicker selected={invoice.tags ?? []} onChange={(next) => patch({ tags: next })} />
                  {(invoice.tags ?? []).map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex h-[30px] items-center gap-[8px] rounded-full bg-white px-[15px] font-inter text-[15px] text-[#262626]"
                    >
                      {tag}
                      <button
                        type="button"
                        aria-label={`Remove ${tag}`}
                        onClick={() => patch({ tags: (invoice.tags ?? []).filter((t) => t !== tag) })}
                        className="cursor-pointer text-[17px] leading-none text-[#A5A5A5] hover:text-[#262626]"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>

                {/* Description */}
                {editingDescription ? (
                  <textarea
                    ref={autoGrow}
                    autoFocus
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      autoGrow(e.currentTarget);
                    }}
                    onBlur={() => {
                      setEditingDescription(false);
                      patch({ description });
                    }}
                    rows={3}
                    placeholder="Tell applicants about this invoice."
                    className="resize-none overflow-hidden rounded-[10px] border border-[#E9E9E9] bg-white px-[14px] py-[10px] font-inter text-[15px] leading-[140%] text-[#262626] outline-none focus:border-[#C0BDB4]"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditingDescription(true)}
                    className={`whitespace-pre-line text-left font-inter text-[15px] leading-[140%] hover:opacity-70 ${
                      description ? "text-[#262626]" : "text-[#A5A5A5]"
                    }`}
                  >
                    {description || "Tell applicants about this invoice."}
                  </button>
                )}
              </div>

              {/* Applicant fields (locked) */}
              <div className="flex flex-col gap-[60px] md:gap-[100px]">
                {IDENTITY_FIELDS.map((row) => (
                  <div key={row.join("-")} className="grid grid-cols-1 gap-x-[60px] gap-y-[20px] md:grid-cols-2">
                    {row.map((label) => (
                      <LockedField key={label} label={label} />
                    ))}
                  </div>
                ))}
              </div>

              {/* Payment tracking */}
              <div
                ref={trackingRef}
                className="relative mt-[60px] flex flex-wrap items-center gap-[8px] font-inter text-[15px] text-[#262626]"
              >
                <Info aria-hidden="true" className="h-4 w-4 text-[#A5A5A5]" strokeWidth={1.5} />
                {invoice.form_id ? (
                  <>
                    <span>Payment tracking referencing to</span>
                    <Link href={`/organizer/forms/${invoice.form_id}`} className="italic underline hover:opacity-70">
                      {trackedTitle} - {invoice.tab || DEFAULT_TABS[0]}
                    </Link>
                  </>
                ) : (
                  <span>Payment tracking isn&apos;t linked to a form</span>
                )}
                <button
                  type="button"
                  aria-label="Edit payment tracking"
                  aria-expanded={trackingOpen}
                  onClick={() => setTrackingOpen((v) => !v)}
                  className="cursor-pointer text-[#262626] hover:opacity-70"
                >
                  <Pencil className="h-4 w-4" strokeWidth={1.5} />
                </button>

                {trackingOpen && (
                  <TrackingEditor
                    forms={forms}
                    initial={{
                      formId: invoice.form_id ?? "",
                      tab: invoice.tab ?? "",
                      allowUnlisted: Boolean(invoice.allow_unlisted),
                    }}
                    onSave={saveTracking}
                    onCancel={() => setTrackingOpen(false)}
                  />
                )}
              </div>
            </>
          ) : (
            /* Cart page (TODO: items and prices) */
            <div className="flex flex-col items-center gap-[10px] rounded-[15px] bg-white px-[25px] py-[60px] text-center">
              <ShoppingCart aria-hidden="true" className="h-8 w-8 text-[#A5A5A5]" strokeWidth={1.25} />
              <p className="m-0 font-inter text-[17px] text-[#262626]">Cart</p>
              <p className="m-0 font-inter text-[14px] text-[#A5A5A5]">Items applicants pay for will go here.</p>
            </div>
          )}

          {navigator}
        </div>
      </div>

      {setLimitOpen && (
        <SetLimitModal
          formTitle={title}
          formId={invoiceId}
          applicationsCount={appCount}
          onClose={() => setSetLimitOpen(false)}
        />
      )}
      {publishOpen && publicUrl && (
        <PublishFormModal
          formTitle={title}
          publicUrl={publicUrl}
          formId={invoiceId}
          onClose={() => setPublishOpen(false)}
        />
      )}
    </main>
  );
}