import { PageTransition } from "@/components/motion/page-transition";

/** Templates re-mount on navigation, so every (site) route gets the veil enter transition. */
export default function SiteTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
