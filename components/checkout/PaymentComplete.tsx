"use client";

import { useSearchParams } from "next/navigation";
import { HandHeart } from "lucide-react";

export function PaymentComplete() {
  const params = useSearchParams();
  const orderId = params.get("order");
  const hasCustomPortfolio = params.get("custom") === "1";

  return (
    <div className="flex w-full justify-center px-6 py-[60px]">
      <section className="flex w-full max-w-[880px] flex-col items-center rounded-[15px] bg-white px-6 pb-[48px] pt-[60px] text-center shadow-[0_4px_20px_rgba(0,0,0,0.03)]">        <HandHeart aria-hidden width={64} height={64} className="h-16 w-16 shrink-0 text-black" strokeWidth={1.5} />

        <h1 className="mt-[25px] text-[22px] font-semibold text-black">Thank you for supporting Konfolio!</h1>

        <div className="mt-[70px] flex flex-col gap-[15px] text-body-plus text-black">
          <p>Your payment was successful and your order is complete.</p>
          {orderId && <p className="font-semibold">Order #{orderId}</p>}
          <p>Check your email for a receipt of your purchase.</p>
          {hasCustomPortfolio && <p>Custom portfolios can take up to 3-5 business days to review.</p>}
        </div>

        <p className="mt-[72px] text-[13px] text-[#999999]">
          For any questions or inquiries, contact us at{" "}
          <a href="mailto:konfolios@gmail.com" className="hover:text-black hover:underline">
            konfolios@gmail.com
          </a>
          .
        </p>
      </section>
    </div>
  );
}