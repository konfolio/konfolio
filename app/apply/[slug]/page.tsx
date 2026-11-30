import ApplyFormClient from "@/components/forms/ApplyFormClient";

export default async function ApplyFormPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <ApplyFormClient formSlug={slug} />;
}