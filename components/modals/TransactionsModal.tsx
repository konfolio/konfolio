"use client";

import { useEffect, useId, useState } from "react";
import { X } from "lucide-react";
import RefundModal from "@/components/modals/RefundModal";
import { formatMoney, type Transaction } from "@/lib/transactions";

const DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
const TIME = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", hour12: true });

/** "Sep 7 2025 - 12:31PM" */
const formatWhen = (iso: string) => {
  const d = new Date(iso);
  return `${DATE.format(d).replace(",", "")} - ${TIME.format(d).replace(/\s/g, "")}`;
};

const CELL = "px-[15px] align-middle";

export default function TransactionsModal({ onClose }: { onClose: () => void }) {
  const id = useId();
  const [rows, setRows] = useState<Transaction[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refundTx, setRefundTx] = useState<Transaction | null>(null);

  // Load on open
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await fetch("/api/transactions", { cache: "no-store" }).catch(() => null);
      const json = await res?.json().catch(() => null);
      if (cancelled) return;
      if (!res?.ok || !Array.isArray(json?.transactions)) {
        setError(json?.error ?? "Couldn't load transactions.");
        setRows([]);
        return;
      }
      setRows(json.transactions);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Escape closes; the refund modal handles its own Escape while open
  useEffect(() => {
    if (refundTx) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, refundTx]);

  const refundCell = (tx: Transaction) => {
    if (tx.status === "refund_pending") return <span className="text-[#A5A5A5]">Refunding…</span>;
    if (tx.status === "refunded" || tx.refundableCents === 0) return <span className="text-[#A5A5A5]">Refunded</span>;
    return (
      <span className="flex flex-col items-start">
        <button
          type="button"
          onClick={() => setRefundTx(tx)}
          aria-label={`Refund ${tx.fromName}`}
          className="cursor-pointer text-[#262626] underline underline-offset-2 hover:opacity-70"
        >
          Refund
        </button>
        {tx.refundedCents > 0 && (
          <span className="text-[12px] text-[#A5A5A5]">{formatMoney(tx.refundedCents)} refunded</span>
        )}
      </span>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-[20px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        className="relative flex max-h-full w-full max-w-[1060px] flex-col rounded-[15px] bg-white px-[16px] pb-[35px] pt-[28px] font-inter shadow-[2px_4px_25px_rgba(0,0,0,0.12)] sm:px-[30px]"
      >
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute right-[25px] top-[25px] cursor-pointer text-[#262626] hover:opacity-70"
        >
          <X className="h-[20px] w-[20px]" strokeWidth={1.3} />
        </button>

        <h2 id={`${id}-title`} className="m-0 text-center text-[17px] font-normal leading-[140%] text-[#262626]">
          Transaction History
        </h2>

        {error && (
          <p role="alert" className="m-0 mt-[12px] text-center text-[13px] text-[#FF4603]">
            {error}
          </p>
        )}

        {/* Grey frame: header row + rounded bottom strip */}
        <div className="mt-[20px] flex min-h-0 flex-col overflow-hidden rounded-[15px] bg-[#F7F7F7] pb-[20px]">
          <div className="min-h-0 overflow-auto">
            <table className="w-full min-w-[900px] table-fixed border-collapse text-left text-[14px] text-[#262626]">
              <colgroup>
                <col className="w-[200px]" />
                <col className="w-[175px]" />
                <col className="w-[175px]" />
                <col className="w-[225px]" />
                <col className="w-[125px]" />
                <col />
              </colgroup>
              <thead>
                <tr className="h-[36px]">
                  {["Time", "From", "To", "Form", "Amount", "Refund"].map((h) => (
                    <th key={h} scope="col" className={`${CELL} sticky top-0 z-10 bg-[#F7F7F7] font-normal`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows === null ? (
                  <tr className="h-[70px] bg-white">
                    <td colSpan={6} className={`${CELL} text-center text-[#A5A5A5]`}>
                      Loading…
                    </td>
                  </tr>
                ) : rows.length === 0 ? (
                  <tr className="h-[70px] bg-white">
                    <td colSpan={6} className={`${CELL} text-center text-[#A5A5A5]`}>
                      No transactions yet.
                    </td>
                  </tr>
                ) : (
                  rows.map((tx) => (
                    <tr key={tx.id} className="h-[70px] odd:bg-white even:bg-[#F7F7F7]">
                      <td className={`${CELL} text-[#A5A5A5]`}>{formatWhen(tx.createdAt)}</td>
                      <td className={`${CELL} truncate`}>{tx.fromName}</td>
                      <td className={`${CELL} truncate`}>{tx.toName}</td>
                      <td className={`${CELL} truncate`}>{tx.formTitle}</td>
                      <td className={CELL}>{formatMoney(tx.amountCents)}</td>
                      <td className={CELL}>{refundCell(tx)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {refundTx && (
        <RefundModal
          tx={refundTx}
          onClose={() => setRefundTx(null)}
          onRefunded={(result) => {
            setRows((list) => list?.map((t) => (t.id === refundTx.id ? { ...t, ...result } : t)) ?? list);
            setRefundTx(null);
          }}
        />
      )}
    </div>
  );
}