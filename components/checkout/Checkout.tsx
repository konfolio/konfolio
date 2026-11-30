"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Plan } from "@/lib/upgradePlans";
import {
  addOnProducts,
  demoForms,
  getAddOnProduct,
  getAudience,
  getUpgradePlan,
  parsePrice,
  planDescription,
  planHighlights,
  type Audience,
} from "@/lib/checkout";
import { saveCart } from "@/lib/cartStorage";
import { loadTemplateSlots, setTemplateSlotCount, type TemplateSlots } from "@/lib/customTemplateStorage";
import { CartSummary, type CartLine } from "./CartSummary";
import { CustomTemplateSlot } from "./CustomTemplateCard";
import { Checkbox, ProductCard, QuantityStepper, SelectField } from "./ui";

// Swap for an id check (or a flag on the add-on in lib/checkout) once you know the id
const isCustomTemplateAddOn = (addOn: { id: string }) => addOn.id === "portfolio-template";

type CheckoutProps = {
  plan?: Plan;
  /** Add-on to start with 1 unit in the cart (from ?addon=) */
  initialAddOnId?: string;
  /** Raw ?plan / ?addon values, sent back unchanged by the template editor */
  planParam?: string;
  addonParam?: string;
};

export function Checkout({ plan, initialAddOnId, planParam, addonParam }: CheckoutProps) {
  const router = useRouter();
  const preselected = getAddOnProduct(initialAddOnId);
  const audience: Audience = plan ? getAudience(plan) : preselected?.audience ?? "organizer";
  const addOns = addOnProducts[audience];

  // Opened from a plan → show that plan. Opened from an add-on → offer the upgrade plan.
  const displayPlan = plan ?? getUpgradePlan(audience);
  const planPrice = displayPlan ? parsePrice(displayPlan.price) : 0;
  const billingLabels: Record<string, string> = { monthly: "Billed Monthly" };

  // Pre-checked only when the user came from "Upgrade My Plan"
  const [includePlan, setIncludePlan] = useState(Boolean(plan));
  const [billing, setBilling] = useState("monthly");
  const [quantities, setQuantities] = useState<Record<string, number>>(() =>
    preselected && preselected.audience === audience ? { [preselected.product.id]: 1 } : {}
  );
  const [formSelections, setFormSelections] = useState<Record<string, string[]>>({});
  const [customTemplates, setCustomTemplates] = useState<TemplateSlots["templates"]>({});

  // Coming back from /custom-template: restore saved templates and the number of slots.
  // Runs after mount because sessionStorage isn't available during server render.
  useEffect(() => {
    const slots = loadTemplateSlots();
    setCustomTemplates(slots.templates);
    const addOn = addOns.find(isCustomTemplateAddOn);
    if (addOn && slots.count > 0) {
      setQuantities((q) => ({ ...q, [addOn.id]: Math.max(q[addOn.id] ?? 0, slots.count) }));
    }
  }, [addOns]);

  const setQuantity = (id: string, qty: number) => {
    setQuantities((q) => ({ ...q, [id]: qty }));
    setFormSelections((s) => ({ ...s, [id]: (s[id] ?? []).slice(0, qty) }));
  };

  // One template slot per unit; removing a unit drops its template
  const setTemplateCount = (count: number) => {
    setTemplateSlotCount(count);
    setCustomTemplates((t) =>
      Object.fromEntries(Object.entries(t).filter(([slot]) => Number(slot) < count))
    );
  };

  const setFormFor = (id: string, index: number, formId: string) => {
    setFormSelections((s) => {
      const next = [...(s[id] ?? [])];
      next[index] = formId;
      return { ...s, [id]: next };
    });
  };

  // Link to the template editor, carrying ?plan / ?addon so Done can return here
  const customTemplateHref = (slot: number) => {
    const params = new URLSearchParams({ slot: String(slot) });
    if (planParam) params.set("plan", planParam);
    if (addonParam) params.set("addon", addonParam);
    return `/custom-template?${params}`;
  };

  // One cart line per unit, matching the design
  const lines: CartLine[] = [];
  if (displayPlan && includePlan) {
    lines.push({
      key: displayPlan.id,
      name: displayPlan.name,
      price: planPrice,
      detail: billingLabels[billing],
    });
  }
  for (const addOn of addOns) {
    const selections = formSelections[addOn.id] ?? [];
    for (let i = 0; i < (quantities[addOn.id] ?? 0); i++) {
      const form = addOn.perForm ? demoForms.find((f) => f.id === selections[i]) : undefined;
      lines.push({
        key: `${addOn.id}-${i}`,
        name: addOn.name,
        price: addOn.price,
        // Per-form add-ons show the picked form; each template unit shows its code; "-" until set
        detail: addOn.perForm
          ? (form?.name ?? "-")
          : isCustomTemplateAddOn(addOn)
            ? (customTemplates[i]?.templateCode || "-")
            : undefined,
      });
    }
  }

  // Every per-form unit needs a form picked before checkout
  const missingForm = addOns.some((a) => {
    if (!a.perForm) return false;
    const qty = quantities[a.id] ?? 0;
    const picked = (formSelections[a.id] ?? []).filter(Boolean).length;
    return picked < qty;
  });

  // Every template unit needs a saved template (with a code) before checkout
  const missingTemplate = addOns.some((a) => {
    if (!isCustomTemplateAddOn(a)) return false;
    const qty = quantities[a.id] ?? 0;
    return Array.from({ length: qty }, (_, i) => i).some((i) => !customTemplates[i]?.templateCode);
  });

  const handleContinue = () => {
    // TODO: create the order / payment session with your backend
    saveCart(lines);
    router.push("/payment");
  };

  return (
    <div className="mx-auto flex w-full max-w-[1212px] flex-col gap-[15px] px-6 py-[50px] lg:flex-row lg:items-start xl:px-0">
      <section className="flex min-w-0 flex-1 flex-col gap-5 pt-2.5">
        <h1 className="text-sub text-black">Select An Item*</h1>

        <div className="flex flex-col gap-[15px]">
          {/* Plan */}
          {displayPlan && (
            <ProductCard
              title={displayPlan.name}
              price={planPrice}
              selected={includePlan}
              description={
                <>
                  <p>{planDescription(displayPlan)}</p>
                  <ul className="list-disc pl-[22.5px]">
                    {planHighlights(displayPlan).map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                </>
              }
              action={
                <Checkbox
                  checked={includePlan}
                  onChange={setIncludePlan}
                  label={`Include ${displayPlan.name}`}
                />
              }
            >
              <SelectField aria-label="Billing period" value={billing} onChange={(e) => setBilling(e.target.value)}>
                <option value="monthly">Billed Monthly</option>
              </SelectField>
            </ProductCard>
          )}

          {/* Add-ons */}
          {addOns.map((addOn) => {
            const qty = quantities[addOn.id] ?? 0;
            const perForm = addOn.perForm;
            const selections = formSelections[addOn.id] ?? [];
            const isTemplate = isCustomTemplateAddOn(addOn);

            return (
              <div key={addOn.id} className="flex flex-col gap-[5px]">
                <ProductCard
                  title={addOn.name}
                  description={<p>{addOn.description}</p>}
                  price={addOn.price}
                  icon={addOn.icon}
                  selected={qty > 0}
                  action={
                    <QuantityStepper
                      value={qty}
                      onChange={(n) => {
                        setQuantity(addOn.id, n);
                        if (isTemplate) setTemplateCount(n);
                      }}
                      label={addOn.name}
                    />
                  }
                >
                  {perForm && qty > 0 && (
                    <div className="flex flex-col gap-[5px]">
                      {Array.from({ length: qty }, (_, i) => {
                        const formId = selections[i] ?? "";
                        const form = demoForms.find((f) => f.id === formId);
                        // Stack the increase if the same form is picked more than once
                        const prior = selections.slice(0, i).filter((id) => id === formId).length;
                        const from = form ? form.applicationLimit + perForm.increase * prior : 0;

                        return (
                          <SelectField
                            key={i}
                            aria-label={`Form for ${addOn.name} ${i + 1}`}
                            value={formId}
                            onChange={(e) => setFormFor(addOn.id, i, e.target.value)}
                            hint={form ? `${from} → ${from + perForm.increase}` : undefined}
                          >
                            <option value="" disabled>
                              Select Form to Add {perForm.increase} Application Space
                            </option>
                            {demoForms.map((f) => (
                              <option key={f.id} value={f.id}>
                                {f.name}
                              </option>
                            ))}
                          </SelectField>
                        );
                      })}
                    </div>
                  )}
                </ProductCard>

                {/* One Create box / summary card per unit */}
                {isTemplate &&
                  Array.from({ length: qty }, (_, i) => (
                    <CustomTemplateSlot
                      key={i}
                      slot={i}
                      template={customTemplates[i]}
                      href={customTemplateHref(i)}
                    />
                  ))}
              </div>
            );
          })}
        </div>
      </section>

      {/* Placeholder keeps the cart's space in the layout */}
      <div className="lg:w-[380px] lg:shrink-0">
        <div className="lg:fixed lg:top-[7.5dvh-25px] lg:h-[85dvh] lg:w-full lg:overflow-y-auto [&>*]:lg:h-full">
          <CartSummary
            lines={lines}
            canContinue={lines.length > 0 && !missingForm && !missingTemplate}
            onContinue={handleContinue}
          />
        </div>
      </div>
    </div>
  );
}