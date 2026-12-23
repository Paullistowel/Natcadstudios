import { cookies } from "next/headers";
import { ToastProvider } from "@/components/app/ui/toast";
import { ConfirmProvider } from "@/components/app/ui/dialog";
import { getCurrentUser } from "@/lib/auth/session";
import { StudioThemeProvider } from "@/components/studio/theme";
import "@/components/app/ui/workspace.css";
import "@/components/studio/studio.css";

export const metadata = { title: { default: "Studio", template: "%s · Studio · Natcadstudios" } };

/** Full-screen Studio surface, outside the /app shell. */
export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  const cookieName = `natcad_studio_theme_${user?.id ?? "guest"}`;
  const initial = (await cookies()).get(cookieName)?.value === "light" ? "light" : "dark";
  return (
    <ToastProvider>
      <ConfirmProvider>
        <StudioThemeProvider key={cookieName} initial={initial} cookieName={cookieName}>
          {children}
        </StudioThemeProvider>
      </ConfirmProvider>
    </ToastProvider>
  );
}
