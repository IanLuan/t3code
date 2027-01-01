import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { T, useGT } from "gt-react";

import type { ArtifactSurface } from "../../artifactSurface";
import { useThreadArtifactSource } from "../../state/artifacts";
import { Empty, EmptyHeader, EmptyTitle } from "../ui/empty";
import { ArtifactActions, ArtifactView } from "./ArtifactView";

/** An artifact beside the thread it belongs to. */
export function ArtifactPanel(props: {
  readonly threadRef: ScopedThreadRef;
  readonly surface: ArtifactSurface;
}) {
  const gt = useGT();
  const source = useThreadArtifactSource(props.threadRef);
  const { artifactId, url } = props.surface;
  const title = props.surface.title ?? gt`Untitled`;
  if (source === null) {
    return (
      <Empty size="compact">
        <EmptyHeader>
          <EmptyTitle>
            <T>Artifacts unavailable</T>
          </EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-background">
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-border/65 pr-2 pl-3">
        <h2 dir="auto" className="min-w-0 flex-1 truncate text-sm font-medium">
          {title}
        </h2>
        <ArtifactActions
          source={source}
          threadRef={props.threadRef}
          artifactId={artifactId}
          url={url}
        />
      </div>
      <ArtifactView
        source={source}
        threadRef={props.threadRef}
        artifactId={artifactId}
        title={title}
        url={url}
      />
    </div>
  );
}
