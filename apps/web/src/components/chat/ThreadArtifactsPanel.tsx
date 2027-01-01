import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { useGT } from "gt-react";
import { ShapesIcon } from "lucide-react";
import { memo, useEffect, useState } from "react";

import { cn } from "../../lib/utils";
import { useRightPanelStore } from "../../rightPanelStore";
import { artifactEnvironment, useThreadArtifactSource } from "../../state/artifacts";
import { useQuietThreadShellSelector } from "../../state/entities";
import { useEnvironmentQuery } from "../../state/query";
import { ThreadDetailsControl, ThreadDetailsMoreButton } from "./ThreadDetailsControl";
import { ThreadDetailsSection } from "./ThreadDetailsSection";
import {
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from "./threadDetailsPanelStyles";

const VISIBLE_COUNT = 4;

/** Claude artifacts made, changed or linked in the thread. Hidden while there are none. */
export const ThreadArtifactsPanel = memo(function ThreadArtifactsPanel(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
}) {
  const gt = useGT();
  const threadRef = { environmentId: props.environmentId, threadId: props.threadId };
  const source = useThreadArtifactSource(threadRef);
  const { data, refresh } = useEnvironmentQuery(
    source === null
      ? null
      : artifactEnvironment.inThread({
          environmentId: props.environmentId,
          input: { threadId: props.threadId },
        }),
  );
  const turn = useQuietThreadShellSelector(
    threadRef,
    (shell) => `${shell?.latestRun?.runId}:${shell?.latestRun?.status}`,
  );
  const [readAt, setReadAt] = useState(turn);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a turn that starts or ends may have made an artifact, and the server does not push them
  useEffect(() => {
    if (readAt === turn) return;
    setReadAt(turn);
    refresh();
  }, [readAt, turn, refresh]);
  const [expanded, setExpanded] = useState(false);

  const artifacts = data?.artifacts ?? [];
  if (artifacts.length === 0) return null;
  return (
    <ThreadDetailsSection
      headingId="thread-details-artifacts-heading"
      title={gt({ context: "thread details section: Claude artifacts" })`Artifacts`}
    >
      <ul className="m-0 list-none p-0">
        {artifacts.slice(0, expanded ? undefined : VISIBLE_COUNT).map((artifact) => (
          <li key={artifact.id}>
            <ThreadDetailsControl
              size="sm"
              variant="ghost"
              part="row"
              onClick={() => useRightPanelStore.getState().openArtifact(threadRef, artifact)}
            >
              <ShapesIcon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
              <span
                dir="auto"
                className={cn("min-w-0 flex-1 truncate", THREAD_DETAILS_PANEL_LABEL_CLASS)}
              >
                {artifact.title ?? gt`Untitled`}
              </span>
            </ThreadDetailsControl>
          </li>
        ))}
      </ul>
      {artifacts.length > VISIBLE_COUNT ? (
        <ThreadDetailsMoreButton
          expanded={expanded}
          remaining={artifacts.length - VISIBLE_COUNT}
          onToggle={() => setExpanded(!expanded)}
        />
      ) : null}
    </ThreadDetailsSection>
  );
});
