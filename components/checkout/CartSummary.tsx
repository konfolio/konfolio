import type { ReactNode } from "react";
import { ImageIcon } from "lucide-react";
import { calculateCheckout } from "@/lib/checkout";
import { Price } from "./ui";
import { FeeInfoPopover } from "@/components/popover/FeeInfoPopover";

export type CartLine = {
  key: string;
  name: string;
  price: number;
  detail?: string;
  /** Thumbnail; falls back to the default cart image */
  image?: string | null;
};

export type CartFee = {
  id: string;
  label: string;
  /** Full fee amount in dollars */
  amount: number;
  /** Someone else pays it: shows $0.00 with the amount struck through */
  covered: boolean;
  /** Line under a covered fee */
  coveredNote?: string;
};

type CartSummaryProps = {
  lines: CartLine[];
  canContinue: boolean;
  onContinue: () => void;
  /** Heading above the items, e.g. "Your Cart" */
  title?: string;
  buttonLabel?: string;
  /** Fees to show instead of Konfolio's checkout fees (e.g. invoice fees) */
  fees?: CartFee[];
  /** Total to show instead of the calculated checkout total (dollars) */
  total?: number;
  /** Extra content under the total (e.g. a note field) */
  children?: ReactNode;
};


export function CartSummary({
  lines,
  canContinue,
  onContinue,
  title = "Your Cart",
  buttonLabel = "Continue to Payment",
  fees,
  total,
  children,
}: CartSummaryProps) {
  // Konfolio checkout pricing unless the caller brings its own
  const checkout = calculateCheckout(lines);
  const shownFees: CartFee[] =
    fees ??
    checkout.fees.map((f) => ({
      id: f.id,
      label: f.label,
      amount: f.amount,
      covered: f.coveredByKonfolio,
      coveredNote: "Konfolio will cover this fee for you.",
    }));
  const shownTotal = total ?? checkout.total;

  return (
    <aside className="flex w-full flex-col justify-between gap-5 rounded-[15px] bg-white p-5 shadow-card lg:sticky lg:top-[50px] lg:h-[min(800px,calc(100vh-100px))] lg:w-[430px] lg:shrink-0">
      <div className="flex min-h-0 flex-1 flex-col gap-2.5">
        {title && <h2 className="text-body-plus text-black">{title}</h2>}

        <div className="flex min-h-0 flex-1 flex-col gap-[50px] overflow-y-auto py-2.5">
          <ul className="flex flex-col gap-[15px]">
            {lines.length === 0 && (
              <li className="text-body-plus text-[#999999]">Your cart is empty.</li>
            )}
            {lines.map((line) => (
              <li key={line.key} className="flex items-center gap-[15px]">
                {line.image ? (
                  <img src={line.image} alt="" width={50} height={50} className="size-[50px] shrink-0 rounded-[10px] object-cover" />
                ) : (
                  <span className="flex size-[50px] shrink-0 items-center justify-center rounded-[10px] bg-[#E9E9E9]">
                    <ImageIcon aria-hidden size={24} className="text-black/40" />
                  </span>
                )}
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="truncate text-body-plus text-black">{line.name}</p>
                  {line.detail && <p className="text-body-plus text-[#999999]">{line.detail}</p>}
                </div>
                <Price amount={line.price} size="body-plus" />
              </li>
            ))}
          </ul>

          {shownFees.length > 0 && (
            <ul className="flex flex-col gap-[15px]">
              {shownFees.map((fee) => (
                <li key={fee.id} className="flex flex-col">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-[5px]">
                      <FeeInfoPopover />
                      <p className="text-body-plus text-black">{fee.label}</p>
                    </div>
                    <div className="flex items-center gap-[10px]">
                      <Price amount={fee.covered ? 0 : fee.amount} size="body-plus" />
                      {fee.covered && (
                        <p className="text-body-plus text-[#D3D3D3] line-through">
                          <span className="sr-only">was $</span>
                          {fee.amount.toFixed(2)}
                        </p>
                      )}
                    </div>
                  </div>
                  {fee.covered && fee.coveredNote && (
                    <p className="text-body text-[#D3D3D3]">{fee.coveredNote}</p>
                  )}
                </li>
              ))}
            </ul>
          )}

          <div className="flex items-center justify-between">
            <p className="text-body-plus text-black">Total</p>
            <Price amount={shownTotal} size="body-plus" />
          </div>

          {children}
        </div>
      </div>

      <button
        type="button"
        onClick={onContinue}
        disabled={!canContinue}
        className="h-[55px] w-full rounded-[10px] bg-black text-header text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
      >
        {buttonLabel}
      </button>
    </aside>
  );
}