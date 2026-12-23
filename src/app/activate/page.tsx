import { AlertCircle } from "lucide-react";
import { ActivateForm } from "@/components/ui/auth-form";
import { AuthShell } from "@/app/login/auth-shell";

export const metadata = { title: "Activate account" };

export default async function ActivatePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <AuthShell scene="outline-ignite" side="right" title="Set your password">
      {token ? (
        <ActivateForm token={token} />
      ) : (
        <p role="alert" className="flex items-start gap-2 border-y border-bad py-3 text-[15px] leading-[1.45] text-bad">
          <AlertCircle className="size-4 mt-0.5 shrink-0" aria-hidden />
          This activation link is incomplete. Please use the full link you were sent.
        </p>
      )}
    </AuthShell>
  );
}
