import { artifactKind, type ArtifactKind } from "@t3tools/client-runtime/artifacts";
import type { ArtifactSummary } from "@t3tools/contracts/artifacts";
import { useGT } from "gt-react";
import {
  ChartColumnIcon,
  FileTextIcon,
  GlobeIcon,
  type LucideIcon,
  PaletteIcon,
  PresentationIcon,
  ShapesIcon,
  SheetIcon,
  SmartphoneIcon,
} from "lucide-react";

interface ArtifactLook {
  readonly icon: LucideIcon;
  readonly tint: string;
}

const LOOKS: Record<ArtifactKind, ArtifactLook> = {
  page: { icon: GlobeIcon, tint: "text-muted-foreground" },
  document: { icon: FileTextIcon, tint: "text-sky-500" },
  sheet: { icon: SheetIcon, tint: "text-emerald-500" },
  slides: { icon: PresentationIcon, tint: "text-orange-500" },
  design: { icon: PaletteIcon, tint: "text-violet-500" },
  data: { icon: ChartColumnIcon, tint: "text-red-500" },
  whiteboard: { icon: ShapesIcon, tint: "text-pink-500" },
  widget: { icon: SmartphoneIcon, tint: "text-muted-foreground" },
};

export const artifactLook = (typeTitle: string | null) => LOOKS[artifactKind(typeTitle)];

/** What an artifact is called and the line under it, the same in every layout. */
export function useArtifactLabels() {
  const gt = useGT();
  return (artifact: ArtifactSummary) => ({
    title: artifact.title.trim() || gt`Untitled`,
    details: [
      artifact.typeTitle ?? gt({ context: "noun, an artifact that is a web page" })`Page`,
      artifact.ownership === "shared" ? gt`Shared with you` : null,
    ]
      .filter(Boolean)
      .join(" · "),
  });
}
