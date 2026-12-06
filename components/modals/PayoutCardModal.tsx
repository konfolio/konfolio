"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ChevronDown, X } from "lucide-react";
import { loadStripe } from "@stripe/stripe-js";
import {
  CardCvcElement,
  CardExpiryElement,
  CardNumberElement,
  Elements,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";

export type PayoutAccountType = "checking" | "debit";
export type SavedPayoutCard = { label: string; last4: string };

type Props = {
  /** Card on file, if any (saving replaces it) */
  current: SavedPayoutCard | null;
  onClose: () => void;
  onSaved: (card: SavedPayoutCard) => void;
};

type CardPart = "number" | "expiry" | "cvc";

const TYPE_OPTIONS: { value: PayoutAccountType; label: string }[] = [
  { value: "checking", label: "Checking" },
  { value: "debit", label: "Debit" },
];

const INPUT =
  "h-[40px] w-full rounded-[8px] border border-[#A5A5A5]/50 bg-white px-[14px] font-inter text-[15px] text-[#262626] outline-none transition-colors placeholder:text-[#D3D3D3] focus:border-[#262626]/60";

/** Stripe fields live in iframes; Stripe adds --focus / --invalid classes to this box */
const STRIPE_INPUT =
  "h-[40px] w-full rounded-[8px] border border-[#A5A5A5]/50 bg-white px-[14px] py-[10px] transition-colors [&.StripeElement--focus]:border-[#262626]/60 [&.StripeElement--invalid]:border-[#FF4603]";

/** Text style inside the Stripe iframes (matches INPUT) */
const STRIPE_OPTIONS = {
  style: {
    base: {
      fontFamily: "Inter, system-ui, sans-serif",
      fontSize: "15px",
      color: "#262626",
      "::placeholder": { color: "#D3D3D3" },
    },
    invalid: { color: "#FF4603" },
  },
};

const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
/** Loaded once per page */
const stripePromise = publishableKey ? loadStripe(publishableKey) : null;

function Field({ label, htmlFor, children }: { label: string; htmlFor?: string; children: ReactNode }) {
  const text = (
    <>
      {label}
      <span aria-hidden="true" className="ml-[5px] text-[#E5484D]">
        *
      </span>
    </>
  );
  const labelClass = "m-0 font-inter text-[17px] leading-[140%] text-[#262626]";

  return (
    <div className="flex flex-col gap-[12px]">
      {/* Stripe fields are iframes, so they can't be targeted by htmlFor */}
      {htmlFor ? (
        <label htmlFor={htmlFor} className={labelClass}>
          {text}
        </label>
      ) : (
        <p className={labelClass}>{text}</p>
      )}
      {children}
    </div>
  );
}

export default function PayoutCardModal(props: Props) {
  return (
    <Elements
      stripe={stripePromise}
      options={{ fonts: [{ cssSrc: "https://fonts.googleapis.com/css2?family=Inter:wght@400&display=swap" }] }}
    >
      <PayoutCardForm {...props} />
    </Elements>
  );
}

function PayoutCardForm({ current, onClose, onSaved }: Props) {
  const id = useId();
  const typeRef = useRef<HTMLSelectElement>(null);
  const stripe = useStripe();
  const elements = useElements();

  const [type, setType] = useState<PayoutAccountType | "">("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [complete, setComplete] = useState<Record<CardPart, boolean>>({ number: false, expiry: false, cvc: false });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<CardPart, string>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(
    stripePromise ? null : "Card processor isn't connected yet.",
  );

  useEffect(() => {
    typeRef.current?.focus();
  }, []);

  // Escape closes (not mid-save)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  /** Tracks each Stripe field's completeness and its own error message */
  const onCardChange = (part: CardPart) => (e: { complete: boolean; error?: { message?: string } }) => {
    setComplete((c) => ({ ...c, [part]: e.complete }));
    setFieldErrors((f) => ({ ...f, [part]: e.error?.message }));
  };

  const cardError = fieldErrors.number ?? fieldErrors.expiry ?? fieldErrors.cvc ?? null;

  const valid =
    type !== "" &&
    name.trim() !== "" &&
    complete.number &&
    complete.expiry &&
    complete.cvc &&
    address.trim() !== "";

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid || saving) return;
    const numberEl = elements?.getElement(CardNumberElement);
    if (!stripe || !numberEl) {
      setError("Card processor isn't connected yet.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      // Card data goes straight to Stripe; we only get a token back
      const { token, error: tokenError } = await stripe.createToken(numberEl, {
        currency: "usd",
        name: name.trim(),
        address_line1: address.trim(),
      });
      if (tokenError || !token) throw new Error(tokenError?.message ?? "Couldn't verify the card.");

      const res = await fetch("/api/payout-card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.id, type }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.payoutCard) throw new Error(json.error || "Couldn't save the card.");
      onSaved(json.payoutCard);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the card.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/20 p-[20px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        noValidate
        onSubmit={handleSave}
        className="relative max-h-full w-full max-w-[900px] overflow-y-auto rounded-[15px] bg-white px-[24px] pb-[45px] pt-[40px] font-inter shadow-[2px_4px_25px_rgba(0,0,0,0.12)] sm:px-[80px]"
      >
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          disabled={saving}
          className="absolute right-[25px] top-[25px] cursor-pointer text-[#262626] hover:opacity-70 disabled:cursor-default disabled:opacity-40"
        >
          <X className="h-[20px] w-[20px]" strokeWidth={1.3} />
        </button>

        <h2 id={`${id}-title`} className="m-0 text-[20px] font-normal leading-[140%] text-[#262626]">
          Pay to Card
        </h2>
        <p className="m-0 text-[13px] text-[#A5A5A5]">
          Payment transactions will be made with this card.
          {current && ` Saving replaces ${current.label} **${current.last4}.`}
        </p>

        <div className="mt-[45px] grid grid-cols-1 gap-x-[58px] gap-y-[36px] sm:grid-cols-2">
          <Field label="Checking or Debit" htmlFor={`${id}-type`}>
            <div className="relative">
              <select
                ref={typeRef}
                id={`${id}-type`}
                value={type}
                onChange={(e) => setType(e.target.value as PayoutAccountType)}
                className={`${INPUT} cursor-pointer appearance-none pr-[40px] ${type ? "" : "text-[#D3D3D3]"}`}
              >
                <option value="" disabled>
                  Select
                </option>
                {TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value} className="text-[#262626]">
                    {o.label}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-[14px] top-1/2 h-[16px] w-[16px] -translate-y-1/2 text-[#A5A5A5]"
                strokeWidth={1.5}
              />
            </div>
          </Field>
          {/* Keeps the type picker on its own row */}
          <div aria-hidden="true" className="hidden sm:block" />

          <Field label="Name on Card" htmlFor={`${id}-name`}>
            <input
              id={`${id}-name`}
              type="text"
              autoComplete="cc-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={INPUT}
            />
          </Field>
          <Field label="Card Number">
            <CardNumberElement
              className={STRIPE_INPUT}
              options={{ ...STRIPE_OPTIONS, placeholder: "" }}
              onChange={onCardChange("number")}
            />
          </Field>

          <Field label="CVV">
            <CardCvcElement
              className={STRIPE_INPUT}
              options={{ ...STRIPE_OPTIONS, placeholder: "" }}
              onChange={onCardChange("cvc")}
            />
          </Field>
          <Field label="Expiration Date">
            <CardExpiryElement className={STRIPE_INPUT} options={STRIPE_OPTIONS} onChange={onCardChange("expiry")} />
          </Field>

          <Field label="Billing Address" htmlFor={`${id}-address`}>
            <input
              id={`${id}-address`}
              type="text"
              autoComplete="street-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className={INPUT}
            />
          </Field>
        </div>

        {(error || cardError) && (
          <p role="alert" className="m-0 mt-[20px] text-[13px] text-[#FF4603]">
            {error ?? cardError}
          </p>
        )}

        <button
          type="submit"
          disabled={!valid || saving || !stripe}
          className="mt-[40px] h-[32px] w-[150px] cursor-pointer rounded-full bg-[#262626] text-[15px] text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </form>
    </div>
  );
}