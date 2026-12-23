import { LinkTabs } from "@/components/app/ui/tabs";

/** Library sections. */
export function LibraryNav({ active }: { active: "models" | "materials" }) {
  return (
    <LinkTabs
      className="mt-8"
      label="Library sections"
      items={[
        { key: "models", href: "/app/library", label: "Models", active: active === "models" },
        { key: "materials", href: "/app/library/materials", label: "Materials", active: active === "materials" },
      ]}
    />
  );
}
