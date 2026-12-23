import type { StandardView } from "./viewer/types";

export const VIEWS: { key: StandardView; label: string; n: string }[] = [
  { key: "front", label: "Front", n: "1" },
  { key: "back", label: "Back", n: "2" },
  { key: "left", label: "Left", n: "3" },
  { key: "right", label: "Right", n: "4" },
  { key: "top", label: "Top", n: "5" },
  { key: "bottom", label: "Bottom", n: "6" },
  { key: "iso", label: "Iso", n: "7" },
];
