import { Suspense } from "react";
import { PaymentComplete } from "@/components/checkout/PaymentComplete";

export default function PaymentCompletePage() {
  return (
    <Suspense>
      <PaymentComplete />
    </Suspense>
  );
}