/**
 * Workspace route transition: templates re-mount on every navigation, so this CSS-only 160 ms
 * fade replays per route. No JS, no blocking, and ~0 ms under reduced motion.
 */
export default function WorkspaceTemplate({ children }: { children: React.ReactNode }) {
  return <div className="ws-page-in">{children}</div>;
}
