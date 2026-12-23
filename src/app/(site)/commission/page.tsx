import { getCurrentUser } from "@/lib/auth/session";
import { CommissionForm } from "@/components/site/commission/commission-form";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Commission an engineering project",
  description: "Submit an engineering brief with reference files. An engineer reviews every enquiry before anything is scoped or quoted.",
};

export default async function CommissionPage() {
  const user = await getCurrentUser().catch(() => null);
  return <CommissionForm signedInAs={user?.role === "CLIENT" ? { name: user.name, email: user.email, organisation: user.organisation } : null} />;
}
