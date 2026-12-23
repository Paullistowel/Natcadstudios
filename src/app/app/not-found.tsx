import { ButtonLink } from "@/components/ui/button";
import { Body, PageHeader } from "@/components/app/ui";

export default function WorkspaceNotFound() {
  return (
    <>
      <PageHeader crumbs={[{ label: "Workspace", href: "/app" }, { label: "Not found" }]} title="Page not found" />
      <Body className="space-y-5">
        <p className="max-w-xl text-[14px] leading-relaxed">This page does not exist, or your account does not have access to it.</p>
        <ButtonLink href="/app" variant="studio" size="sm">Return to dashboard</ButtonLink>
      </Body>
    </>
  );
}
