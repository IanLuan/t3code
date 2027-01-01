import type { ArtifactSource } from "@t3tools/client-runtime/artifacts";
import type { ArtifactSummary } from "@t3tools/contracts/artifacts";
import { useGT } from "gt-react";
import { ExternalLinkIcon, PinIcon } from "lucide-react";
import { useState } from "react";

import { observeIntersection } from "../../lib/observeIntersection";
import { cn } from "../../lib/utils";
import { artifactEnvironment } from "../../state/artifacts";
import { useEnvironmentQuery } from "../../state/query";
import { RelativeTime } from "../RelativeTime";
import { artifactLook, useArtifactLabels } from "./artifactPresentation";

export function ArtifactGrid(props: {
  readonly source: ArtifactSource;
  readonly artifacts: ReadonlyArray<ArtifactSummary>;
  readonly onOpen: (artifact: ArtifactSummary) => void;
}) {
  return (
    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-x-5 gap-y-7 p-0">
      {props.artifacts.map((artifact) => (
        <ArtifactCard
          // An edited artifact starts over, so its preview is read again.
          key={`${artifact.id}:${artifact.updatedAt}`}
          source={props.source}
          artifact={artifact}
          onOpen={props.onOpen}
        />
      ))}
    </ul>
  );
}

function ArtifactCard(props: {
  readonly source: ArtifactSource;
  readonly artifact: ArtifactSummary;
  readonly onOpen: (artifact: ArtifactSummary) => void;
}) {
  const gt = useGT();
  const { artifact } = props;
  const { title, details } = useArtifactLabels()(artifact);
  const [seen, setSeen] = useState(false);
  const watch = (card: HTMLLIElement | null) => {
    if (card === null || seen || artifact.typeTitle !== null) return;
    return observeIntersection(card, (entry) => entry.isIntersecting && setSeen(true), {
      rootMargin: "200px",
    });
  };
  return (
    <li ref={watch} className="group relative flex min-w-0 flex-col gap-2.5">
      <div
        aria-hidden
        className="relative h-42 overflow-hidden rounded-xl border border-border/60 bg-muted/60 transition-colors group-hover:bg-muted dark:bg-white/[0.06] dark:group-hover:bg-white/[0.1]"
      >
        {seen ? (
          <PagePreview source={props.source} artifactId={artifact.id} />
        ) : (
          <TypeSheet typeTitle={artifact.typeTitle} />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-0.5 px-1">
        <button
          type="button"
          onClick={() => props.onOpen(artifact)}
          // The whole card is the target; the preview under it takes no clicks.
          className="cursor-pointer truncate text-left text-sm font-medium text-foreground outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring"
        >
          <span dir="auto">{title}</span>
        </button>
        <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
          <span className="truncate">{details}</span>
          {artifact.updatedAt === null ? null : (
            <span className="shrink-0 tabular-nums">
              {"· "}
              <RelativeTime timestamp={artifact.updatedAt} />
            </span>
          )}
          <span className="ml-auto flex shrink-0 items-center gap-1.5">
            {artifact.pinned ? <PinIcon aria-label={gt`Pinned`} className="size-3" /> : null}
            {artifact.typeTitle === null ? null : (
              <ExternalLinkIcon aria-label={gt`Opens on claude.ai`} className="size-3.5" />
            )}
          </span>
        </span>
      </div>
    </li>
  );
}

const SHEET =
  "absolute top-7 left-1/2 -translate-x-1/2 overflow-hidden rounded-t-lg border border-b-0 border-border bg-clip-padding shadow-lg/10";

/** The page at a quarter of its size. */
function PagePreview(props: { readonly source: ArtifactSource; readonly artifactId: string }) {
  const { environmentId, instanceId } = props.source;
  const preview = useEnvironmentQuery(
    artifactEnvironment.preview({
      environmentId,
      input: { instanceId, artifactId: props.artifactId },
    }),
  );
  const html = preview.data?.html ?? null;
  if (html === null) return <TypeSheet typeTitle={null} />;
  return (
    <div className={cn(SHEET, "h-36 w-60 bg-white")}>
      <iframe
        title=""
        tabIndex={-1}
        // Nothing runs: dozens of these can be on screen, and somebody else may have written them.
        sandbox=""
        referrerPolicy="no-referrer"
        srcDoc={html}
        className="pointer-events-none h-[576px] w-[960px] origin-top-left scale-25 border-0"
      />
    </div>
  );
}

function TypeSheet(props: { readonly typeTitle: string | null }) {
  const { icon: Icon, tint } = artifactLook(props.typeTitle);
  return (
    <div className={cn(SHEET, "flex h-36 w-36 items-center justify-center bg-background")}>
      <Icon className={cn("size-7", tint)} strokeWidth={1.5} />
    </div>
  );
}
