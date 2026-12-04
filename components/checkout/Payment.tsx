"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { loadCart } from "@/lib/cartStorage";
import { CartSummary, type CartLine } from "./CartSummary";
import { SelectField } from "./ui";
import { CalendarIcon, ImageDropZone, PaymentTabs, TextField } from "./paymentFields";

type Method = "direct" | "other";

// TODO: replace with the payment types you accept
const PAYMENT_TYPES = ["Venmo", "PayPal", "Zelle", "Cash App"];

const digits = (v: string) => v.replace(/\D/g, "");

const formatCardNumber = (v: string) =>
  digits(v).slice(0, 19).replace(/(\d{4})(?=\d)/g, "$1 ");

const formatCvv = (v: string) => digits(v).slice(0, 4);

const formatExpiry = (v: string) => {
  const d = digits(v).slice(0, 6);
  return d.length > 2 ? `${d.slice(0, 2)} / ${d.slice(2)}` : d;
};

function isValidExpiry(v: string) {
  const m = /^(\d{2}) \/ (\d{4})$/.exec(v);
  if (!m) return false;
  const month = Number(m[1]);
  const year = Number(m[2]);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
}

const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

const emptyCard = {
  name: "",
  number: "",
  cvv: "",
  expiry: "",
  address1: "",
  address2: "",
  city: "",
  country: "United States",
  state: "",
  zip: "",
};
type CardInfo = typeof emptyCard;

const cardClass = "flex flex-col gap-[30px] rounded-[15px] bg-white p-5 shadow-card";
const headingClass = "text-body-plus font-semibold text-black";
const gridClass = "grid grid-cols-1 gap-x-5 gap-y-[15px] sm:grid-cols-2";
const halfClass = "sm:w-1/2 sm:pr-2.5"; // matches one column of gridClass

type PaymentProps = {
  /** Instructions section on the Other Payments tab (off by default) */
  showInstructions?: boolean;
  instructions?: string;
};

/** TODO: match how custom portfolios appear in your cart lines */
const isCustomPortfolio = (line: CartLine) =>
  /custom portfolio/i.test(String((line as { name?: string; title?: string }).name ?? (line as { title?: string }).title ?? ""));

export function Payment({
  showInstructions = false,
  instructions = "Instructions from event organizer.",
}: PaymentProps) {
  const router = useRouter();

  const [lines, setLines] = useState<CartLine[]>([]);
  const [method, setMethod] = useState<Method>("direct");
  const [card, setCard] = useState<CardInfo>(emptyCard);
  const [saveInfo, setSaveInfo] = useState(true);
  const [paymentType, setPaymentType] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [paying, setPaying] = useState(false);

  // Cart is saved by the checkout page; read after mount to avoid hydration mismatch
  useEffect(() => {
    setLines(loadCart());
  }, []);

  const field = (key: keyof CardInfo, format?: (v: string) => string) => ({
    value: card[key],
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      const v = format ? format(e.target.value) : e.target.value;
      setCard((c) => ({ ...c, [key]: v }));
    },
  });

  const cardValid =
    card.name.trim() !== "" &&
    digits(card.number).length >= 13 &&
    /^\d{3,4}$/.test(card.cvv) &&
    isValidExpiry(card.expiry) &&
    [card.address1, card.city, card.country, card.state, card.zip].every((v) => v.trim() !== "");

  const otherValid = paymentType !== "" && proof !== null;

  const canPay =
    lines.length > 0 && isEmail(email) && (method === "direct" ? cardValid : otherValid);

  const handlePay = async () => {
    if (!canPay || paying) return;
    setPaying(true);
    try {
      // TODO: send to your backend / payment processor.
      // Re-price the cart on the server: never trust totals sent from the browser.
      // Use the order id your backend returns:
      const orderId = "123456";

      const params = new URLSearchParams({ order: orderId });
      if (lines.some(isCustomPortfolio)) params.set("custom", "1");
      router.push(`/payment/complete?${params}`);
    } catch (err) {
      console.error("Payment failed:", err);
      alert("Payment didn't go through. Try again.");
      setPaying(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[1212px] flex-col gap-[15px] px-6 py-[50px] lg:flex-row lg:items-start xl:px-0">
      <div className="flex min-w-0 flex-1 flex-col gap-[15px]">
        {/* Payment method */}
        <section className={cardClass}>
          <PaymentTabs
            label="Payment method"
            value={method}
            onChange={setMethod}
            options={[
              { value: "direct", label: "Direct Payment" },
              { value: "other", label: "Other Payments", disabled: true },
            ]}
          />

          {method === "direct" ? (
            <div role="tabpanel" className="flex flex-col gap-[30px]">
              <div className="flex flex-col gap-[15px]">
                <h2 className={headingClass}>Card Details</h2>
                <div className={gridClass}>
                  <TextField label="Name" required autoComplete="cc-name" {...field("name")} />
                  <TextField
                    label="Card Number"
                    required
                    inputMode="numeric"
                    autoComplete="cc-number"
                    {...field("number", formatCardNumber)}
                  />
                </div>
                <div className="grid grid-cols-1 gap-x-5 gap-y-[15px] sm:w-[70%] sm:grid-cols-2">
                  <TextField
                    label="CVV"
                    required
                    inputMode="numeric"
                    autoComplete="cc-csc"
                    {...field("cvv", formatCvv)}
                  />
                  <TextField
                    label="Expiration Date"
                    required
                    inputMode="numeric"
                    autoComplete="cc-exp"
                    placeholder="MM / YYYY"
                    trailing={<CalendarIcon />}
                    {...field("expiry", formatExpiry)}
                  />
                </div>
              </div>

              <div className={gridClass}>
                <TextField label="Billing Address" required autoComplete="address-line1" {...field("address1")} />
                <TextField label="Apt, unit, suite, etc." autoComplete="address-line2" {...field("address2")} />
                <TextField label="City" required autoComplete="address-level2" {...field("city")} />
                <TextField label="Country" required autoComplete="country-name" {...field("country")} />
                <TextField label="State" required autoComplete="address-level1" {...field("state")} />
                <TextField
                  label="Zip Code"
                  required
                  inputMode="numeric"
                  autoComplete="postal-code"
                  {...field("zip")}
                />
              </div>

              <label className="flex items-center gap-2.5 text-body-plus text-black">
                <input
                  type="checkbox"
                  checked={saveInfo}
                  onChange={(e) => setSaveInfo(e.target.checked)}
                  className="size-4 accent-black"
                />
                Save payment information for future payments.
              </label>
            </div>
          ) : (
            <div role="tabpanel" className="flex flex-col gap-[30px]">
              <div className="flex flex-col gap-2.5">
                <h2 className={headingClass}>
                  Proof of payment
                  <span aria-hidden className="ml-1.5 text-[#999999]">
                    *
                  </span>
                </h2>
                <p className="text-body text-black">
                  Attaching a proof of payment does not guarantee access or availability. Event
                  organizer will verify the payment with the respective payment platform.
                </p>
              </div>

              <div className={halfClass}>
                <SelectField
                  aria-label="Payment type"
                  value={paymentType}
                  onChange={(e) => setPaymentType(e.target.value)}
                >
                  <option value="" disabled>
                    Select payment type
                  </option>
                  {PAYMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </SelectField>
              </div>

              {showInstructions && (
                <div className="flex flex-col gap-2.5">
                  <p className="text-body text-[#999999]">Instructions</p>
                  <p className="text-body-plus text-black">{instructions}</p>
                </div>
              )}

              <div className="flex flex-col gap-2.5">
                <label htmlFor="proof-upload" className="text-body text-[#999999]">
                  Attach proof of payment
                </label>
                <ImageDropZone id="proof-upload" file={proof} onChange={setProof} />
              </div>
            </div>
          )}
        </section>

        {/* Email receipt */}
        <section className={cardClass}>
          <div className="flex flex-col gap-[15px]">
            <h2 className={headingClass}>Email Receipt</h2>
            <TextField
              label="Email"
              required
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={halfClass}
            />
          </div>
        </section>

        <button
          type="button"
          onClick={() => router.back()}
          className="h-[38px] w-[170px] self-start rounded-full border border-black text-body-plus text-black transition-colors hover:bg-black/5"
        >
          Back
        </button>
      </div>

      <CartSummary
        title="Your Cart"
        lines={lines}
        buttonLabel={paying ? "Processing…" : "Pay & Continue"}
        canContinue={canPay && !paying}
        onContinue={handlePay}
      >
        <textarea
          aria-label="Note"
          placeholder="Need to mention something important?"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="h-[90px] w-full shrink-0 resize-none rounded-[10px] bg-[#F7F7F7] px-4 py-3 text-body text-black outline-none placeholder:text-[#999999] focus:ring-1 focus:ring-black/20"
        />
      </CartSummary>
    </div>
  );
}