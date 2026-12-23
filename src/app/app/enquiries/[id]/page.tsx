import { notFound } from "next/navigation";
import { requireUserPage } from "@/lib/auth/session";
import { HttpError } from "@/lib/http";
import { enquiryForUser } from "@/lib/workspace/enquiries";
import { StaffEnquiryView } from "@/components/app/enquiry-staff";
import { ClientEnquiryView } from "@/components/app/enquiry-client";

export const metadata = { title: "Enquiry" };

export default async function EnquiryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUserPage();
  let staff: boolean;
  try {
    ({ staff } = await enquiryForUser(user, id));
  } catch (e) {
    if (e instanceof HttpError && e.status === 404) notFound();
    throw e;
  }
  return staff ? <StaffEnquiryView id={id} user={user} /> : <ClientEnquiryView id={id} />;
}
