import { artifactDocument, type ArtifactSource } from "@t3tools/client-runtime/artifacts";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { T, useGT, useMessages } from "gt-react";
import { ExternalLinkIcon, RotateCwIcon } from "lucide-react";

import { useOpenLink } from "../../browser/useOpenLink";
import { artifactEnvironment } from "../../state/artifacts";
import { useEnvironmentQuery } from "../../state/query";
import { Button } from "../ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "../ui/empty";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { Spinner } from "../ui/spinner";
import { stackedThreadToast, toastManager } from "../ui/toast";

/** Beside a thread this follows the browser setting for links; elsewhere it leaves the app. */
export function useOpenArtifactOnClaude(threadRef: ScopedThreadRef | null) {
  const gt = useGT();
  const m = useMessages();
  const open = useOpenLink(threadRef);
  return (url: string) =>
    void open(url).catch((error: unknown) =>
      toastManager.add(
        stackedThreadToast({
          type: "error",
          title: gt`Unable to open in browser`,
          description: thrownErrorMessage(error, m) ?? String(error),
        }),
      ),
    );
}

export function useArtifactContent(source: ArtifactSource, artifactId: string) {
  return useEnvironmentQuery(
    artifactEnvironment.read({
      environmentId: source.environmentId,
      input: { instanceId: source.instanceId, artifactId },
    }),
  );
}

export function ArtifactActions(props: {
  readonly source: ArtifactSource;
  readonly threadRef: ScopedThreadRef | null;
  readonly artifactId: string;
  readonly url: string;
}) {
  const gt = useGT();
  const content = useArtifactContent(props.source, props.artifactId);
  const openOnClaude = useOpenArtifactOnClaude(props.threadRef);
  return (
    <div className="flex shrink-0 items-center gap-1">
      <SharedTooltipTrigger
        render={
          <Button
            aria-label={gt`Reload artifact`}
            size="icon-sm"
            variant="ghost"
            disabled={content.isPending}
            onClick={content.refresh}
          />
        }
        label={gt`Reload artifact`}
        side="bottom"
      >
        {content.isPending ? <Spinner size="xs" /> : <RotateCwIcon />}
      </SharedTooltipTrigger>
      <SharedTooltipTrigger
        render={
          <Button
            aria-label={gt`Open on claude.ai`}
            size="icon-sm"
            variant="ghost"
            onClick={() => openOnClaude(props.url)}
          />
        }
        label={gt`Open on claude.ai`}
        side="bottom"
      >
        <ExternalLinkIcon />
      </SharedTooltipTrigger>
    </div>
  );
}

/** One artifact's page, or why it cannot show here. */
export function ArtifactView(props: {
  readonly source: ArtifactSource;
  readonly threadRef: ScopedThreadRef | null;
  readonly artifactId: string;
  readonly title: string;
  readonly url: string;
}) {
  const content = useArtifactContent(props.source, props.artifactId);
  const openOnClaude = useOpenArtifactOnClaude(props.threadRef);
  if (content.data?.kind === "html") {
    return (
      <iframe
        title={props.title}
        // Somebody may have shared this page. Without allow-same-origin it reaches nothing of the
        // app; links still have to open as ordinary pages, hence the escape.
        sandbox="allow-scripts allow-forms allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox"
        referrerPolicy="no-referrer"
        srcDoc={artifactDocument(content.data.html)}
        className="block min-h-0 w-full flex-1 border-0 bg-white"
      />
    );
  }
  if (content.data === null && content.error === null) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <Spinner tone="muted" />
      </div>
    );
  }
  return (
    <Empty size="compact">
      <EmptyHeader>
        <EmptyTitle>
          {content.error === null ? (
            <T>This artifact opens on claude.ai</T>
          ) : (
            <T>Could not open the artifact</T>
          )}
        </EmptyTitle>
        <EmptyDescription>
          {content.error ?? <T>It uses features that only work there.</T>}
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button size="sm" variant="outline" onClick={() => openOnClaude(props.url)}>
          <ExternalLinkIcon />
          <T>Open on claude.ai</T>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
