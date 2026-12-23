import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/footer";
import { getCurrentUser } from "@/lib/auth/session";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser().catch((e: unknown) => {
    // Next signals dynamic rendering by throwing from cookies(); only a failed lookup may fall back to signed out.
    if (e && typeof e === "object" && "digest" in e) throw e;
    console.error("[site] session lookup failed", e);
    return null;
  });
  return (
    <div className="flex min-h-dvh flex-col bg-paper">
      <SiteHeader account={user && { name: user.name }} />
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
