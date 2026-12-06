"use client";

import { useEffect, useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { formatPrice, parsePrice } from "@/lib/invoiceFieldPresets";
import type { RefundResult, Transaction } from "@/lib/transactions";

export default function RefundModal({
  tx,
  onClose,
  onRefunded,
}: {
  tx: Transaction;
  onClose: () => void;
  onRefunded: (result: RefundResult) => void;
}) {
  const id = useId();
  const partialRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"full" | "partial">("full");
  const [partial, setPartial] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const full = tx.refundableCents;
  const amountCents = mode === "full" ? full : parsePrice(partial);
  const valid = amountCents != null && amountCents > 0 && amountCents <= full;
  const tooMuch = mode === "partial" && amountCents != null && amountCents > full;

  // Escape closes (not mid-refund)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, submitting]);

  const choosePartial = () => {
    setMode("partial");
    requestAnimationFrame(() => partialRef.current?.focus());
  };

  const submit = async () => {
    if (!valid || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/transactions/${tx.id}/refund`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amountCents }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Refund didn't go through.");
      onRefunded(json as RefundResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refund didn't go through.");
      setSubmitting(false);
    }
  };

  const radio = "size-[18px] cursor-pointer accent-[#262626]";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/20 p-[20px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-desc`}
        className="relative w-full max-w-[635px] rounded-[15px] bg-white px-[20px] pb-[50px] pt-[45px] font-inter shadow-[2px_4px_25px_rgba(0,0,0,0.12)] sm:px-[110px]"
      >
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          disabled={submitting}
          className="absolute right-[25px] top-[25px] cursor-pointer text-[#262626] hover:opacity-70 disabled:cursor-default disabled:opacity-40"
        >
          <X className="h-[20px] w-[20px]" strokeWidth={1.3} />
        </button>

        <h2 id={`${id}-title`} className="m-0 text-center text-[22px] font-normal leading-[140%] text-[#262626]">
          Are you sure to refund?
        </h2>

        {/* Amount */}
        <fieldset className="m-0 mt-[45px] flex flex-col gap-[20px] rounded-[10px] border-0 bg-[#F7F7F7] px-[40px] py-[30px]">
          <legend className="sr-only">Refund amount</legend>

          <label className="flex cursor-pointer items-center gap-[10px] text-[15px] text-[#262626]">
            <input
              type="radio"
              name={`${id}-mode`}
              checked={mode === "full"}
              onChange={() => setMode("full")}
              className={radio}
            />
            Full amount:
            <span>
              <sup className="text-[9px]">$</sup>
              {formatPrice(full)}
            </span>
          </label>

          <div
            className={`flex items-center gap-[10px] text-[15px] ${mode === "partial" ? "text-[#262626]" : "text-[#A5A5A5]"}`}
          >
            <input
              id={`${id}-partial-radio`}
              type="radio"
              name={`${id}-mode`}
              checked={mode === "partial"}
              onChange={choosePartial}
              className={radio}
            />
            <label htmlFor={`${id}-partial-radio`} className="cursor-pointer">
              Partial amount:
            </label>
            <span className="flex items-start">
              <sup className="mr-[4px] mt-[2px] text-[9px]">$</sup>
              <input
                ref={partialRef}
                type="text"
                inputMode="decimal"
                aria-label="Partial refund amount"
                value={partial}
                onFocus={() => setMode("partial")}
                onChange={(e) => setPartial(e.target.value.replace(/[^0-9.]/g, ""))}
                onBlur={() => {
                  const cents = parsePrice(partial);
                  setPartial(cents == null ? "" : formatPrice(cents));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") submit();
                }}
                placeholder="00.00"
                aria-invalid={tooMuch}
                className={`h-[24px] w-[73px] rounded-[6px] border bg-white px-[8px] text-[14px] outline-none placeholder:text-[#D3D3D3] ${
                  tooMuch ? "border-[#FF4603]" : mode === "partial" ? "border-[#A5A5A5]" : "border-[#D3D3D3]"
                } ${mode === "partial" ? "text-[#262626]" : "text-[#A5A5A5]"}`}
              />
            </span>
          </div>

          <p className="m-0 text-[12px] italic text-[#A5A5A5]">Fees are non-refundable.</p>
        </fieldset>

        {/* Recipient */}
        <p id={`${id}-desc`} className="m-0 mt-[50px] text-center text-[15px] leading-[140%] text-[#262626]">
          You are refunding to{" "}
          <strong className="font-semibold">
            {tx.fromName}
            {tx.fromBusiness && ` (${tx.fromBusiness})`}
          </strong>
          {tx.cardLast4 ? (
            <>
              {" "}
              to the card ending with <strong className="font-semibold">**{tx.cardLast4}</strong>.
            </>
          ) : (
            "."
          )}
        </p>

        {(error || tooMuch) && (
          <p role="alert" className="m-0 mt-[16px] text-center text-[13px] text-[#FF4603]">
            {error ?? `You can refund up to $${formatPrice(full)}.`}
          </p>
        )}

        <div className="mt-[45px] flex flex-wrap justify-center gap-x-[51px] gap-y-[12px]">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="h-[30px] w-[150px] cursor-pointer rounded-full border border-[#262626] text-[15px] text-[#262626] transition-colors hover:bg-black/5 disabled:cursor-default disabled:opacity-40"
          >
            No, return.
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={!valid || submitting}
            className="h-[30px] w-[158px] cursor-pointer rounded-full bg-[#262626] text-[15px] text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
          >
            {submitting ? "Refunding…" : "Yes, refund."}
          </button>
        </div>
      </div>
    </div>
  );
}