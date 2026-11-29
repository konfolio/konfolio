import { organizerPlans, vendorPlans, type Plan } from "@/lib/upgradePlans";

export type Audience = "organizer" | "vendor";

export type AddOnProduct = {
  id: string;
  name: string;
  description: string;
  price: number;
  icon?: string;
  /** Each unit gets applied to one of the user's forms */
  perForm?: { increase: number };
};

export type UserForm = {
  id: string;
  name: string;
  applicationLimit: number;
};

export type Fee = {
  id: string;
  label: string;
  amount: number;
  coveredByKonfolio: boolean;
};

export type CheckoutTotals = {
  subtotal: number;
  fees: Fee[];
  /** Excludes fees covered by Konfolio */
  feesTotal: number;
  /** subtotal + feesTotal */
  total: number;
};

export const addOnProducts: Record<Audience, AddOnProduct[]> = {
  organizer: [
    {
      id: "application-space",
      name: "Additional Application Space",
      description:
        "Raise the maximum limit of applications permanently by 100 for a selected form.",
      price: 9.99,
      perForm: { increase: 100 },
    },
    {
      id: "portfolio-template",
      name: "Customized Portfolio Template",
      description:
        "Your organization’s personal portfolio template. Applicants will get free access to your portfolio template by using the portfolio’s code. Only your events can accept your customized templates.",
      price: 73.99,
      icon: "/icons/image-alt.svg",
    },
  ],
  vendor: [
    {
      id: "portfolio-slot",
      name: "Additional Portfolio Slot",
      // Placeholder copy: no vendor checkout frame in the design
      description: "Add one more reusable portfolio slot to your account.",
      price: 14.99,
    },
  ],
};

/** Find an add-on product by id, plus which audience it belongs to */
export function getAddOnProduct(id?: string | null) {
  if (!id) return undefined;
  for (const audience of Object.keys(addOnProducts) as Audience[]) {
    const product = addOnProducts[audience].find((p) => p.id === id);
    if (product) return { product, audience };
  }
  return undefined;
}

// TODO: load the signed-in organizer's forms from your backend
export const demoForms: UserForm[] = [
  { id: "form-1", name: "Untitled Form", applicationLimit: 200 },
];

const PROCESSOR_RATE = 0.029;
const PROCESSOR_FLAT = 0.3;
const SERVICE_RATE = 0.02;

const formatPercent = (rate: number) => `${Number((rate * 100).toFixed(2))}%`;

/** Display copy for fee info popovers, derived from the real rates */
export const feeInfo = [
  {
    id: "processor",
    rate: `${formatPercent(PROCESSOR_RATE)} + $${PROCESSOR_FLAT.toFixed(2)}`,
    label: "Payment processor fee",
  },
  {
    id: "service",
    rate: formatPercent(SERVICE_RATE),
    label: "Service fee",
  },
] as const;

export const roundToCents = (n: number) => Math.round(n * 100) / 100;

export function getFees(subtotal: number): Fee[] {
  // No fees on an empty cart (avoids charging the flat $0.30 on nothing)
  const hasItems = subtotal > 0;

  return [
    {
      id: "processor",
      label: "Processor Fee",
      amount: hasItems ? roundToCents(subtotal * PROCESSOR_RATE + PROCESSOR_FLAT) : 0,
      coveredByKonfolio: true,
    },
    {
      id: "service",
      label: "Service Fee",
      amount: hasItems ? roundToCents(subtotal * SERVICE_RATE) : 0,
      coveredByKonfolio: true,
    },
  ];
}

/** Single source of truth for checkout pricing */
export function calculateCheckout(lines: { price: number }[]): CheckoutTotals {
  const subtotal = roundToCents(lines.reduce((sum, l) => sum + l.price, 0));
  const fees = getFees(subtotal);
  const feesTotal = roundToCents(
    fees.reduce((sum, f) => sum + (f.coveredByKonfolio ? 0 : f.amount), 0)
  );

  return {
    subtotal,
    fees,
    feesTotal,
    total: roundToCents(subtotal + feesTotal),
  };
}

const allPlans = [...organizerPlans, ...vendorPlans];

export function getPlan(id?: string) {
  return allPlans.find((p) => p.id === id);
}

export function getAudience(plan: Plan): Audience {
  return plan.id.startsWith("vendor") ? "vendor" : "organizer";
}

/** The paid plan a user can upgrade to (e.g. Organizer Konvention Plan) */
export function getUpgradePlan(audience: Audience) {
  const plans = audience === "vendor" ? vendorPlans : organizerPlans;
  return plans.find((p) => !p.isCurrent && parsePrice(p.price) > 0);
}

export function parsePrice(price: string) {
  const n = Number(price.replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export function planDescription(plan: Plan) {
  return `A 30-day plan of the ${plan.name}. You will get access to the following:`;
}

export function planHighlights(plan: Plan) {
  return plan.features
    .filter((f) => f.included)
    .map((f) => (f.highUsage ? `${f.label} – High Usage` : f.label));
}