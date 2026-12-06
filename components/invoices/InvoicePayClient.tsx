"use client";

import { Fragment, useEffect, useState } from "react";
import Image from "next/image";

import Navbar from "@/components/Navbar";
import FieldRenderer, { type Field, isFullWidth } from "@/components/FieldRenderer";
import { CartSummary, type CartFee, type CartLine } from "@/components/checkout/CartSummary";
import { Checkbox, ProductCard, QuantityStepper } from "@/components/checkout/ui";
import { supabase } from "@/lib/supabaseClient";
import { formatEventDate } from "@/lib/eventDates";
import { runsBy } from "@/lib/formFieldPresets";
import { getHiddenFieldIds, withoutHiddenAnswers } from "@/lib/formVisibility";
import { cartTotals, withInvoiceBackfills, type Invoice, type InvoiceItem } from "@/lib/invoiceFieldPresets";

const conditionKey = (f: Field) => (f.conditional ? `if:${f.conditional.fieldKey}=${f.conditional.value}` : "always");
const groupKey = (f: Field) => (f.group ? `group:${f.group}` : `field:${f.id}`);
const pageOf = (f: Field) => (f as { page?: number }).page ?? 1;

/** Upper bound for add-ons without a stock limit (matches QuantityStepper's default) */
const MAX_QTY = 99;
const EVENT_COVERS = "Event will cover this fee for you.";

/** ui.tsx prices take dollars; invoice items store cents */
const dollars = (cents: number | null) => (cents ?? 0) / 100;

// TODO: add a "public" mode (slug + public endpoint + checkout) like ApplyFormClient
type InvoicePayClientProps = { mode: "preview"; previewInvoiceId: string };

type SelectedUnit = { key: string; item: InvoiceItem; kind: "Item" | "Add on" };

/* ---------- Pieces ---------- */
/** Stock + description, shown under the title in ProductCard */
function itemDescription(item: InvoiceItem) {
  return (
    <>
      {/* TODO: subtract units already sold once payments are recorded */}
      {item.stock_limit != null && (
        <p className="mb-[5px] text-[12px]">{item.stock_limit === 0 ? "Sold out" : `${item.stock_limit} left`}</p>
      )}
      {item.description && <p className="whitespace-pre-line">{item.description}</p>}
    </>
  );
}

function InvoiceHeader({ invoice }: { invoice: Invoice }) {
  const showCover = Boolean(invoice.cover_image_url && (invoice.show_cover ?? true));

  return (
    <div className="flex flex-col gap-[25px]">
      {showCover && (
        <div className="mb-[8px] h-[200px] w-full overflow-hidden rounded-[12px]">
          <Image
            src={invoice.cover_image_url!}
            alt="Cover"
            width={960}
            height={200}
            className="h-full w-full object-cover"
          />
        </div>
      )}

      <div className="flex flex-col gap-[10px]">
        <h1 className="m-0 text-[28px] font-medium text-[#262626]">{invoice.title || "Untitled Invoice Form"}</h1>

        {invoice.due_date && (
          <div className="flex items-center gap-[8px] text-[14px] text-[#A5A5A5]">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <rect x="2" y="3" width="12" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
              <path d="M5 2v2M11 2v2M2 7h12" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
            </svg>
            <span>Due on {formatEventDate(invoice.due_date)}</span>
          </div>
        )}

        {invoice.event_address && (
          <div className="flex items-center gap-[8px] text-[14px] text-[#A5A5A5]">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path
                d="M8 1.5a5 5 0 0 1 5 5c0 3.5-5 8.5-5 8.5S3 10 3 6.5a5 5 0 0 1 5-5Z"
                stroke="currentColor"
                strokeWidth="1.2"
              />
              <circle cx="8" cy="6.5" r="1.5" stroke="currentColor" strokeWidth="1.2" />
            </svg>
            <span>{invoice.event_address}</span>
          </div>
        )}
      </div>

      {Array.isArray(invoice.tags) && invoice.tags.length > 0 && (
        <div className="flex flex-wrap gap-[10px]">
          {invoice.tags.map((tag) => (
            <span
              key={tag}
              className="inline-flex h-[30px] items-center rounded-full bg-white px-[15px] font-inter text-[15px] text-[#262626]"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      {invoice.description && (
        <p className="mt-[4px] whitespace-pre-line font-inter text-[15px] leading-[140%] text-[#262626]">
          {invoice.description}
        </p>
      )}
    </div>
  );
}

/* ---------- Main ---------- */
export default function InvoicePayClient({ mode, previewInvoiceId }: InvoicePayClientProps) {
  const isPreview = mode === "preview";

  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [fields, setFields] = useState<Field[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [responses, setResponses] = useState<Record<string, any>>({});
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [addOnQty, setAddOnQty] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setNotFound(false);

    const load = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (controller.signal.aborted) return;

        const res = await fetch(`/api/invoices/${encodeURIComponent(previewInvoiceId)}`, {
          signal: controller.signal,
          cache: "no-store",
          headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
        });

        if (!res.ok) {
          setNotFound(true);
          return;
        }

        const json = await res.json();
        if (controller.signal.aborted) return;
        if (!json?.invoice) {
          setNotFound(true);
          return;
        }

        const inv: Invoice = json.invoice;
        setInvoice(inv);
        // Same questions the editor shows (defaults + backfills)
        setFields(withInvoiceBackfills(inv.fields) as unknown as Field[]);
      } catch (err) {
        if (controller.signal.aborted) return;
        console.error("Error loading invoice:", err);
        setNotFound(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    load();
    return () => controller.abort();
  }, [previewInvoiceId]);

  const goToPage = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const updateResponse = (fieldId: string, val: any) => {
    setResponses((prev) => withoutHiddenAnswers(fields, { ...prev, [fieldId]: val }));
  };

  // One 2-column grid per group; half-width fields pair up on desktop
  const renderGroups = (list: Field[]) =>
    runsBy(list, groupKey).map((run, i) => (
      <div key={`${run.key}-${i}`} className="grid grid-cols-1 gap-x-[60px] gap-y-[20px] md:grid-cols-2">
        {run.items.map((field) => (
          <div key={field.id} className={isFullWidth(field) ? "md:col-span-2" : undefined}>
            <FieldRenderer
              field={field}
              value={responses[field.id]}
              onChange={(val) => updateResponse(field.id, val)}
            />
          </div>
        ))}
      </div>
    ));

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F7F7F7]">
        <p className="text-[14px] text-[#A5A5A5]">Loading...</p>
      </main>
    );
  }

  if (notFound || !invoice) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#F7F7F7]">
        <p className="text-[14px] text-[#A5A5A5]">Invoice not found.</p>
      </main>
    );
  }

  /* ---------- Pages: question pages first, cart last ---------- */
  const questionPages = Math.max(1, ...fields.map(pageOf));
  const totalPages = questionPages + 1;
  const isCart = currentPage === totalPages;

  const hidden = getHiddenFieldIds(fields, responses);
  const pageFields = fields.filter((f) => !hidden.has(f.id) && pageOf(f) === currentPage);

  /* ---------- Cart ---------- */
  const items = invoice.items ?? [];
  const addOns = invoice.add_ons ?? [];
  const selectedItem = items.find((i) => i.id === selectedItemId) ?? null;

  // One line per unit, like the design
  const units: SelectedUnit[] = [
    ...(selectedItem ? [{ key: selectedItem.id, item: selectedItem, kind: "Item" as const }] : []),
    ...addOns.flatMap((a) =>
      Array.from({ length: addOnQty[a.id] ?? 0 }, (_, n) => ({ key: `${a.id}-${n}`, item: a, kind: "Add on" as const })),
    ),
  ];
  const subtotal = units.reduce((sum, u) => sum + (u.item.price_cents ?? 0), 0);
  const totals = cartTotals(subtotal, invoice);
  const itemChosen = items.length === 0 || selectedItem !== null;
  const canContinue = !isPreview && units.length > 0 && itemChosen;

  const cartLines: CartLine[] = units.map((u) => ({
    key: u.key,
    name: u.item.name || "Item",
    price: dollars(u.item.price_cents),
    detail: u.kind,
    image: u.item.show_image ? u.item.image_url : null,
  }));

  const cartFees: CartFee[] = units.length
    ? [
        {
          id: "processor",
          label: "Processor Fee",
          amount: dollars(totals.processorFee),
          covered: invoice.processor_fee_payer !== "applicant",
          coveredNote: EVENT_COVERS,
        },
        {
          id: "service",
          label: "Transaction Fee",
          amount: dollars(totals.serviceFee),
          covered: invoice.service_fee_payer !== "applicant",
          coveredNote: EVENT_COVERS,
        },
      ]
    : [];

  const previewBanner = isPreview && (
    <div
      role="status"
      className="rounded-[12px] border border-[#E9E9E9] bg-white px-[20px] py-[14px] font-inter text-[14px] text-[#262626]"
    >
      Preview only — nothing entered here will be submitted or charged.
    </div>
  );

  const backButton = (
    <button
      type="button"
      onClick={() => goToPage(currentPage - 1)}
      className="h-[33px] w-[150px] cursor-pointer rounded-full border border-[#262626] bg-transparent font-inter text-[15px] text-[#262626] transition-colors hover:bg-black/5"
    >
      Back
    </button>
  );

  return (
    <main className="flex min-h-screen flex-col bg-[#F7F7F7]">
      <Navbar />

      {isCart ? (
        /* ---------- Cart (same layout as components/checkout) ---------- */
        <div className="mx-auto flex w-full max-w-[1212px] flex-1 flex-col gap-[15px] px-6 py-[50px] lg:flex-row lg:items-start xl:px-0">
          <section className="flex min-w-0 flex-1 flex-col gap-5 pt-2.5">
            {previewBanner}
            <h1 className="text-sub text-black">{invoice.title || "Untitled Invoice Form"}</h1>

            {/* Items: pick one */}
            <div className="flex flex-col gap-[15px]">
              <h2 className="text-body-plus text-black">
                Select An Item
                <span aria-hidden="true" className="ml-[5px] text-[#999999]">
                  *
                </span>
              </h2>
              {items.length ? (
                items.map((item) => {
                  const checked = selectedItemId === item.id;
                  return (
                    <ProductCard
                      key={item.id}
                      title={item.name || "Item"}
                      description={itemDescription(item)}
                      price={dollars(item.price_cents)}
                      selected={checked}
                      image={item.image_url}
                      showImage={item.show_image}
                      action={
                        item.stock_limit === 0 ? (
                          <span className="text-body text-[#999999]">Sold out</span>
                        ) : (
                          <Checkbox
                            checked={checked}
                            onChange={(on) => setSelectedItemId(on ? item.id : null)}
                            label={`Select ${item.name || "item"}`}
                          />
                        )
                      }
                    />
                  );
                })
              ) : (
                <p className="text-body text-[#999999]">No items yet.</p>
              )}
            </div>

            {/* Add ons: any quantity */}
            {addOns.length > 0 && (
              <div className="mt-[35px] flex flex-col gap-[15px]">
                <h2 className="text-body-plus text-black">Add Ons</h2>
                {addOns.map((addOn) => {
                  const qty = addOnQty[addOn.id] ?? 0;
                  return (
                    <ProductCard
                      key={addOn.id}
                      title={addOn.name || "Add on"}
                      description={itemDescription(addOn)}
                      price={dollars(addOn.price_cents)}
                      selected={qty > 0}
                      image={addOn.image_url}
                      showImage={addOn.show_image}
                      action={
                        <QuantityStepper
                          value={qty}
                          max={addOn.stock_limit ?? MAX_QTY}
                          label={addOn.name || "add on"}
                          onChange={(n) => setAddOnQty((q) => ({ ...q, [addOn.id]: n }))}
                        />
                      }
                    />
                  );
                })}
              </div>
            )}

            <div className="mt-[60px]">{backButton}</div>
          </section>

          {/* Your Cart */}
          <CartSummary
            lines={cartLines}
            fees={cartFees}
            total={dollars(totals.total)}
            canContinue={canContinue}
            // TODO: public mode → save cart (item, add-on quantities, note) and go to payment
            onContinue={() => {}}
            buttonLabel={isPreview ? "Payments off in preview" : "Continue to Payment"}
          >
            {(invoice.allow_note ?? true) && (
              <textarea
                aria-label="Note to organizer"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Need to mention something important?"
                className="h-[90px] w-full shrink-0 resize-none rounded-[10px] bg-[#F7F7F7] px-4 py-3 text-body text-black outline-none placeholder:text-[#999999] focus:ring-1 focus:ring-black/20"
              />
            )}
            {!itemChosen && units.length > 0 && (
              <p className="text-center text-[13px] text-[#999999]">Select an item to continue.</p>
            )}
          </CartSummary>
        </div>
      ) : (
        /* ---------- Question pages ---------- */
        <div className="flex w-full flex-1 justify-center px-[16px] py-[40px] sm:px-[40px]">
          <div className="flex w-full max-w-[960px] flex-col gap-[100px]">
            {previewBanner}

            {currentPage === 1 && <InvoiceHeader invoice={invoice} />}

            {/* Page dots */}
            <div className="flex items-center gap-[8px]">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <div
                  key={p}
                  className={`h-[8px] w-[8px] rounded-full ${p === currentPage ? "bg-[#262626]" : "bg-[#E9E9E9]"}`}
                />
              ))}
              <span className="ml-[4px] text-[12px] text-[#A5A5A5]">
                Page {currentPage} of {totalPages}
              </span>
            </div>

            {pageFields.length > 0 ? (
              <div className="flex flex-col gap-[50px] md:gap-[150px]">
                {runsBy(pageFields, conditionKey).map((run, i) =>
                  run.key === "always" ? (
                    <Fragment key={`always-${i}`}>{renderGroups(run.items)}</Fragment>
                  ) : (
                    // Conditional ("If yes") fields sit together in a white card
                    <div
                      key={`${run.key}-${i}`}
                      className="flex flex-col gap-[40px] rounded-[15px] bg-white px-5 py-6 md:gap-[50px] md:px-[25px] md:py-[30px]"
                    >
                      {renderGroups(run.items)}
                    </div>
                  ),
                )}
              </div>
            ) : (
              <p className="text-[14px] text-[#A5A5A5]">No questions on this page.</p>
            )}

            <div className={`flex items-center gap-[12px] ${currentPage > 1 ? "justify-between" : ""}`}>
              {currentPage > 1 && backButton}
              <button
                type="button"
                onClick={() => goToPage(currentPage + 1)}
                className="h-[33px] w-[150px] cursor-pointer rounded-full bg-[#262626] font-inter text-[15px] text-white transition-colors hover:bg-black"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      )}

    </main>
  );
}