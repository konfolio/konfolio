import type { ReactNode } from "react";
import NavBar from "@/components/Navbar";

export default function CheckoutLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <NavBar />
      {children}
    </>
  );
}