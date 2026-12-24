import { EmailDetailView } from "@/features/crm/email-detail-view";

export default async function EmailDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EmailDetailView id={id} />;
}
