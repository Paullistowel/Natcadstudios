"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Body, PageHeader } from "@/components/app/ui";

export default function WorkspaceError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div role="alert">
      <PageHeader crumbs={[{ label: "Workspace", href: "/app" }, { label: "Error" }]} title="This page could not be loaded" />
      <Body className="space-y-5">
        <p className="max-w-xl text-[14px] leading-relaxed">The error has been logged{error.digest ? ` with reference ${error.digest}` : ""}. Try again, or return to the dashboard.</p>
        <Button variant="studio" size="sm" onClick={reset}>Try again</Button>
      </Body>
    </div>
  );
}
