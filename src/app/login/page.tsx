import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/ui/auth-form";
import { getCurrentUser } from "@/lib/auth/session";
import { AuthShell } from "./auth-shell";

export const metadata = { title: "Sign in" };

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/app");
  return (
    <AuthShell
      scene="tailFan"
      side="left"
      title="Sign in"
      footnote="No account? Your project lead sends an activation link when work is commissioned."
    >
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
