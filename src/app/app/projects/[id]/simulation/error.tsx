"use client";

import { Body, Notice } from "@/components/app/ui";

export default function TabError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Body>
      <Notice tone="warn">
        Could not load. Partial results are not shown.{" "}
        <button type="button" onClick={reset} className="font-medium text-studio-cyan underline underline-offset-4">
          Try again
        </button>
      </Notice>
    </Body>
  );
}
