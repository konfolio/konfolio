import InvoicePayClient from "@/components/invoices/InvoicePayClient";

export default async function InvoicePreviewPage({
  params,
}: {
  params: Promise<{ invoiceId: string }>;
}) {
  const { invoiceId } = await params;
  // Preview data comes from the authenticated, owner-only /api/invoices/[invoiceId] endpoint.
  return <InvoicePayClient key={invoiceId} mode="preview" previewInvoiceId={invoiceId} />;
}