import { notFound } from "next/navigation";
import { getAddOnProduct, getPlan } from "@/lib/checkout";
import { Checkout } from "@/components/checkout/Checkout"; // keep your existing import path

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; addon?: string }>;
}) {
  const { plan: planId, addon } = await searchParams;
  const plan = getPlan(planId);
  const preselected = getAddOnProduct(addon);

  // Need at least a valid plan or a valid add-on
  if (!plan && !preselected) notFound();

  return (
    <main className="min-h-dvh w-full bg-[#F7F7F7]">
      <Checkout
        // Remount when the URL changes so the cart resets
        key={`${planId ?? ""}-${addon ?? ""}`}
        plan={plan}
        initialAddOnId={preselected?.product.id}
      />
    </main>
  );
}