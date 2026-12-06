"use client";

import Navbar from "@/components/Navbar";
import OrganizerFormCard, { type FormRow } from "@/components/OrganizerFormCard";
import OrganizerInvoiceCard, { type InvoiceRow } from "@/components/OrganizerInvoiceCard";
import DashboardProfileHeader from "@/components/my-forms/dashboard/DashboardProfileHeader";
import { supabase } from "@/lib/supabase/browser";
import { useCallback, useEffect, useState } from "react";

type CardItem = { kind: "form"; row: FormRow } | { kind: "invoice"; row: InvoiceRow };

/** Newest first; rows without a created_at keep their order at the end */
const createdAt = (row: object) => {
  const raw = (row as { created_at?: string | null }).created_at;
  return raw ? new Date(raw).getTime() : 0;
};

async function fetchList<T>(url: string, key: string, token: string): Promise<T[]> {
  const res = await fetch(url, {
    cache: "no-store",
    headers: { Authorization: `Bearer ${token}` },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error ?? `Request failed (${res.status})`);
  return Array.isArray(json?.[key]) ? json[key] : [];
}

export default function MyFormsPage() {
  const [loading, setLoading] = useState(true);
  const [forms, setForms] = useState<FormRow[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [error, setError] = useState("");

  /** Loads forms and invoices together; one failing doesn't hide the other */
  const load = useCallback(async () => {
    try {
      const { data } = await supabase.auth.getSession();
      const session = data.session;
      if (!session?.user?.id) {
        console.warn("No user session found");
        return;
      }

      const [formsRes, invoicesRes] = await Promise.allSettled([
        fetchList<FormRow>(
          `/api/forms/mine?organizerId=${encodeURIComponent(session.user.id)}`,
          "forms",
          session.access_token,
        ),
        fetchList<InvoiceRow>("/api/invoices/mine", "invoices", session.access_token),
      ]);

      if (formsRes.status === "fulfilled") setForms(formsRes.value);
      if (invoicesRes.status === "fulfilled") setInvoices(invoicesRes.value);

      const problems = [
        formsRes.status === "rejected" && "Unable to load forms",
        invoicesRes.status === "rejected" && "Unable to load invoices",
      ].filter(Boolean);
      setError(problems.join(". "));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  const cards: CardItem[] = [
    ...forms.map((row) => ({ kind: "form" as const, row })),
    ...invoices.map((row) => ({ kind: "invoice" as const, row })),
  ].sort((a, b) => createdAt(b.row) - createdAt(a.row));

  return (
    <main className="min-h-screen bg-[#F7F7F7]">
      <Navbar />

      {/* Host Profile Header */}
      <DashboardProfileHeader
        formCount={forms.length + invoices.length}
        forms={forms.map((f) => ({ id: f.id, title: f.title }))}
      />

      <section className="flex w-full justify-center px-4 py-[40px] sm:px-8 lg:px-[150px]">
        <div className="grid w-full max-w-[1212px] grid-cols-[repeat(auto-fill,minmax(min(100%,460px),1fr))] items-start gap-[24px]">
          {error && (
            <p role="alert" className="col-span-full text-red-600">
              {error}
            </p>
          )}
          {loading ? (
            <p className="col-span-full">Loading...</p>
          ) : cards.length === 0 ? (
            !error && <p className="col-span-full text-[#A5A5A5]">No forms yet.</p>
          ) : (
            cards.map((card) =>
              card.kind === "form" ? (
                <OrganizerFormCard key={`form-${card.row.id}`} form={card.row} onChanged={load} />
              ) : (
                <OrganizerInvoiceCard key={`invoice-${card.row.id}`} invoice={card.row} onChanged={load} />
              ),
            )
          )}
        </div>
      </section>
    </main>
  );
}