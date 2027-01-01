import type { ArtifactSummary } from "@t3tools/contracts/artifacts";
import { useGT } from "gt-react";
import { ExternalLinkIcon, PinIcon } from "lucide-react";

import { cn } from "../../lib/utils";
import { RelativeTime } from "../RelativeTime";
import { DiscoveryList, DiscoveryListRow } from "../ui/discovery-list";
import { artifactLook, useArtifactLabels } from "./artifactPresentation";

export function ArtifactRows(props: {
  readonly artifacts: ReadonlyArray<ArtifactSummary>;
  readonly onOpen: (artifact: ArtifactSummary) => void;
}) {
  const gt = useGT();
  const labels = useArtifactLabels();
  return (
    <DiscoveryList>
      {props.artifacts.map((artifact) => {
        const { icon: Icon, tint } = artifactLook(artifact.typeTitle);
        const { title, details } = labels(artifact);
        return (
          <DiscoveryListRow
            key={artifact.id}
            icon={<Icon aria-hidden className={cn("size-4 shrink-0", tint)} />}
            title={title}
            description={details}
            action={
              <span className="flex shrink-0 items-center gap-2 text-xs tabular-nums text-muted-foreground">
                {artifact.pinned ? <PinIcon aria-label={gt`Pinned`} className="size-3" /> : null}
                {artifact.updatedAt === null ? null : (
                  <RelativeTime timestamp={artifact.updatedAt} />
                )}
                {artifact.typeTitle === null ? null : (
                  <ExternalLinkIcon aria-label={gt`Opens on claude.ai`} className="size-3.5" />
                )}
              </span>
            }
            onClick={() => props.onOpen(artifact)}
          />
        );
      })}
    </DiscoveryList>
  );
}
