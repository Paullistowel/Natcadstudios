import { PageSkeleton } from "@/components/app/ui/skeleton";

/** Tab switches keep the project header (layout) and show this skeleton for the tab content. */
export default function ProjectTabLoading() {
  return <PageSkeleton header={false} />;
}
