import { cookies } from "next/headers";
import { requireUserPage } from "@/lib/auth/session";
import { Sidebar, SIDEBAR_COOKIE, type NavItem } from "@/components/app/shell";
import { ToastProvider } from "@/components/app/ui/toast";
import { ConfirmProvider } from "@/components/app/ui/dialog";
import "@/components/app/ui/workspace.css";

export const metadata = { title: { default: "Workspace", template: "%s · Workspace · Natcadstudios" } };

function navFor(role: string): NavItem[] {
  if (role === "CLIENT")
    return [
      { href: "/app", label: "Dashboard", icon: "dashboard" },
      { href: "/app/projects", label: "Projects", icon: "projects" },
      { href: "/app/enquiries", label: "Enquiries", icon: "enquiries" },
      { href: "/studio", label: "Studio", icon: "studio" },
    ];
  const staff: NavItem[] = [
    { href: "/app", label: "Dashboard", icon: "dashboard", group: "Workspace" },
    { href: "/app/enquiries", label: "Enquiries", icon: "enquiries", group: "Workspace" },
    { href: "/app/projects", label: "Projects", icon: "projects", group: "Workspace" },
    { href: "/app/library", label: "Library", icon: "library", group: "Engineering" },
    { href: "/studio", label: "Studio", icon: "studio", group: "Engineering" },
    { href: "/app/jobs", label: "Simulation jobs", icon: "jobs", group: "Engineering" },
    { href: "/app/validation", label: "Validation", icon: "validation", group: "Engineering" },
  ];
  if (role !== "ADMIN") return staff;
  return [
    ...staff,
    { href: "/app/admin/users", label: "Users", icon: "users", group: "Administration" },
    { href: "/app/admin/content", label: "Content", icon: "content", group: "Administration" },
    { href: "/app/admin/audit", label: "Audit log", icon: "audit", group: "Administration" },
    { href: "/app/admin/system", label: "System", icon: "system", group: "Administration" },
  ];
}

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUserPage();
  const collapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value !== "0";
  return (
    <ToastProvider>
      <ConfirmProvider>
        <div className="ws ws-app theme-studio relative min-h-dvh lg:flex">
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-full focus:bg-night focus:px-4 focus:py-2.5 focus:text-[13px] focus:text-white">
            Skip to content
          </a>
          <Sidebar items={navFor(user.role)} user={{ name: user.name, email: user.email, role: user.role }} initialCollapsed={collapsed} />
          <main id="main" className="min-w-0 flex-1 outline-none lg:pr-3" tabIndex={-1}>
            {children}
          </main>
        </div>
      </ConfirmProvider>
    </ToastProvider>
  );
}
