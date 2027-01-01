import {
  artifactSources,
  artifactsUnavailableReason,
  type ArtifactSource,
  type ArtifactsUnavailableReason,
} from "@t3tools/client-runtime/artifacts";
import type { ArtifactsListResult, ArtifactSummary } from "@t3tools/contracts/artifacts";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { msg, T, useGT, useMessages } from "gt-react";
import { LayoutGridIcon, ListIcon, SearchIcon } from "lucide-react";
import * as Schema from "effect/Schema";
import { useState } from "react";

import { isArtifactUrl } from "../../artifactSurface";
import { isElectron } from "../../env";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { cn } from "../../lib/utils";
import { artifactEnvironment, useArtifactEnvironments } from "../../state/artifacts";
import { useDebouncedValue } from "../../state/queries";
import { useEnvironmentQuery } from "../../state/query";
import { useAtomCommand } from "../../state/use-atom-command";
import { Button } from "../ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "../ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "../ui/input-group";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { SidebarInset } from "../ui/sidebar";
import { Spinner } from "../ui/spinner";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import {
  WorkspaceBreadcrumb,
  WorkspaceBreadcrumbItem,
  WorkspaceBreadcrumbSeparator,
  WorkspaceBreadcrumbText,
} from "../WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "../WorkspacePageContainer";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { ArtifactGrid } from "./ArtifactGrid";
import { ArtifactRows } from "./ArtifactRows";
import { ArtifactActions, ArtifactView, useOpenArtifactOnClaude } from "./ArtifactView";

const PAGE_SIZE = 50;

const ArtifactsLayout = Schema.Literals(["grid", "list"]);
type ArtifactsLayout = typeof ArtifactsLayout.Type;

const UNAVAILABLE = {
  "no-environment": {
    title: msg("Connect an environment"),
    detail: msg("Add an environment in Settings to browse your Claude artifacts."),
  },
  connecting: {
    title: msg("Environment offline"),
    detail: msg("Reconnect to load your Claude artifacts."),
  },
  "server-unsupported": {
    title: msg("Artifacts unavailable"),
    detail: msg(
      "None of your connected servers can list Claude artifacts. Update one to a version that includes them.",
    ),
  },
  "no-claude": {
    title: msg("Claude is off"),
    detail: msg("Turn on Claude in an environment's provider settings to browse your artifacts."),
  },
} as const satisfies Record<ArtifactsUnavailableReason, { title: string; detail: string }>;

export interface ArtifactsSearch {
  /** The sign-in the list loads from. */
  readonly source?: string;
  /** The open artifact. Its title and link come along so a reload can show them. */
  readonly artifact?: string;
  readonly title?: string;
  readonly url?: string;
}

const sourceLabel = (source: ArtifactSource) =>
  [source.environmentLabel, source.instanceLabel].filter(Boolean).join(" · ");

/** Everything the signed-in Claude account made or was sent. */
export function ArtifactsPage() {
  const gt = useGT();
  const m = useMessages();
  const search = useSearch({ from: "/_chat/artifacts" });
  const navigate = useNavigate();
  const { environments, isReady } = useArtifactEnvironments();
  const sources = artifactSources(environments);
  const source = sources.find((candidate) => candidate.key === search.source) ?? sources[0] ?? null;
  const open =
    source !== null && search.artifact !== undefined && isArtifactUrl(search.url)
      ? { artifactId: search.artifact, url: search.url, title: search.title || gt`Untitled` }
      : null;
  const pageTitle = gt({ context: "page title, list of Claude artifacts" })`Artifacts`;
  const pinned = search.source === undefined ? {} : { source: search.source };
  const unavailable = UNAVAILABLE[artifactsUnavailableReason(environments)];
  return (
    <SidebarInset className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="border-b">
          <WorkspaceBreadcrumb ariaLabel={gt`Artifacts breadcrumb`} className="flex-1">
            <WorkspaceBreadcrumbItem current={open === null}>
              {open === null ? (
                <h1 className="truncate">{pageTitle}</h1>
              ) : (
                <button
                  type="button"
                  onClick={() => void navigate({ to: "/artifacts", search: pinned })}
                  className="inline-flex min-w-0 max-w-full cursor-pointer items-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <WorkspaceBreadcrumbText>{pageTitle}</WorkspaceBreadcrumbText>
                </button>
              )}
            </WorkspaceBreadcrumbItem>
            {open === null ? null : (
              <>
                <WorkspaceBreadcrumbSeparator>
                  <WorkspaceBreadcrumbText>/</WorkspaceBreadcrumbText>
                </WorkspaceBreadcrumbSeparator>
                <WorkspaceBreadcrumbItem current className="min-w-10 flex-1">
                  <h1 className="min-w-0" dir="auto">
                    <WorkspaceBreadcrumbText>{open.title}</WorkspaceBreadcrumbText>
                  </h1>
                </WorkspaceBreadcrumbItem>
              </>
            )}
          </WorkspaceBreadcrumb>
          {open === null && source !== null && sources.length > 1 ? (
            <Select
              value={source.key}
              onValueChange={(key) => {
                if (key !== null) void navigate({ to: "/artifacts", search: { source: key } });
              }}
            >
              <SelectTrigger
                size="sm"
                className="w-auto max-w-72"
                aria-label={gt`Choose where artifacts load from`}
              >
                <SelectValue>{sourceLabel(source)}</SelectValue>
              </SelectTrigger>
              <SelectPopup>
                {sources.map((candidate) => (
                  <SelectItem key={candidate.key} value={candidate.key}>
                    {sourceLabel(candidate)}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          ) : null}
          {open !== null && source !== null ? (
            <ArtifactActions
              source={source}
              threadRef={null}
              artifactId={open.artifactId}
              url={open.url}
            />
          ) : null}
        </WorkspacePageHeader>
        {source === null ? (
          isReady ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>{m(unavailable.title)}</EmptyTitle>
                <EmptyDescription>{m(unavailable.detail)}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : null
        ) : (
          <div className="relative flex min-h-0 flex-1 flex-col">
            {/* Stays under an open artifact, so going back finds the same search and place. */}
            <div
              inert={open !== null}
              className={cn(
                "min-h-0 flex-1 overflow-y-auto scrollbar-gutter-both",
                open !== null && "invisible",
              )}
            >
              <ArtifactBrowser
                key={source.key}
                source={source}
                onOpen={(artifact) =>
                  void navigate({
                    to: "/artifacts",
                    search: {
                      source: source.key,
                      artifact: artifact.id,
                      title: artifact.title,
                      url: artifact.url,
                    },
                  })
                }
              />
            </div>
            {open === null ? null : (
              <div className="absolute inset-0 flex flex-col">
                <ArtifactView key={open.artifactId} source={source} threadRef={null} {...open} />
              </div>
            )}
          </div>
        )}
      </div>
    </SidebarInset>
  );
}

function ArtifactBrowser(props: {
  readonly source: ArtifactSource;
  readonly onOpen: (artifact: ArtifactSummary) => void;
}) {
  const gt = useGT();
  const [text, setText] = useState("");
  const query = useDebouncedValue(text.trim(), 250);
  const [layout, setLayout] = useLocalStorage("t3code.artifactsLayout", "grid", ArtifactsLayout);
  return (
    <WorkspacePageContainer width="wide" className="gap-5">
      <div className="flex items-center gap-2">
        <InputGroup>
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={gt`Search artifacts`}
            aria-label={gt`Search artifacts`}
          />
        </InputGroup>
        <ToggleGroup
          aria-label={gt`How to show artifacts`}
          value={[layout]}
          onValueChange={([next]) => {
            if (next === "grid" || next === "list") setLayout(next);
          }}
        >
          <Toggle value="grid" aria-label={gt({ context: "layout of a list" })`Grid`}>
            <LayoutGridIcon />
          </Toggle>
          <Toggle value="list" aria-label={gt({ context: "layout of a list" })`List`}>
            <ListIcon />
          </Toggle>
        </ToggleGroup>
      </div>
      <ArtifactList
        key={query}
        source={props.source}
        query={query}
        layout={layout}
        onOpen={props.onOpen}
      />
    </WorkspacePageContainer>
  );
}

function ArtifactList(props: {
  readonly source: ArtifactSource;
  readonly query: string;
  readonly layout: ArtifactsLayout;
  readonly onOpen: (artifact: ArtifactSummary) => void;
}) {
  const gt = useGT();
  const { environmentId, instanceId } = props.source;
  const openOnClaude = useOpenArtifactOnClaude(null);
  const input = {
    instanceId,
    limit: PAGE_SIZE,
    ...(props.query === "" ? {} : { query: props.query }),
  };
  const first = useEnvironmentQuery(artifactEnvironment.list({ environmentId, input }));
  const loadPage = useAtomCommand(artifactEnvironment.listMore, { label: "artifacts load more" });
  // Later pages belong to the first page they continue, so a refresh drops them.
  const [later, setLater] = useState<{
    readonly first: ArtifactsListResult;
    readonly pages: ReadonlyArray<ArtifactsListResult>;
  } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const pages =
    first.data === null ? [] : [first.data, ...(later?.first === first.data ? later.pages : [])];
  const nextCursor = pages.at(-1)?.nextCursor ?? null;
  const artifacts = [
    ...new Map(
      pages.flatMap((page) => page.artifacts.map((artifact) => [artifact.id, artifact] as const)),
    ).values(),
  ];
  const loadMore = async () => {
    const start = first.data;
    if (start === null || nextCursor === null || loadingMore) return;
    setLoadingMore(true);
    const result = await loadPage({ environmentId, input: { ...input, cursor: nextCursor } });
    setLoadingMore(false);
    if (result._tag === "Success")
      setLater({ first: start, pages: [...pages.slice(1), result.value] });
  };

  // Documents only work on claude.ai, so they skip the empty page here.
  const open = (artifact: ArtifactSummary) =>
    artifact.typeTitle === null ? props.onOpen(artifact) : openOnClaude(artifact.url);

  if (first.data === null && first.error === null) {
    return (
      <div className="flex justify-center py-16">
        <Spinner tone="muted" />
      </div>
    );
  }
  if (artifacts.length === 0) {
    return (
      <Empty size="compact">
        <EmptyHeader>
          <EmptyTitle>
            {first.error !== null
              ? gt`Couldn't load artifacts`
              : props.query
                ? gt`No results`
                : gt`No artifacts yet`}
          </EmptyTitle>
          <EmptyDescription>
            {first.error ??
              (props.query
                ? gt`No artifact title matches your search.`
                : gt`Pages and documents Claude makes for you appear here.`)}
          </EmptyDescription>
        </EmptyHeader>
        {first.error === null ? null : (
          <EmptyContent>
            <Button size="sm" variant="outline" disabled={first.isPending} onClick={first.refresh}>
              <T>Try again</T>
            </Button>
          </EmptyContent>
        )}
      </Empty>
    );
  }
  return (
    <>
      {props.layout === "grid" ? (
        <ArtifactGrid source={props.source} artifacts={artifacts} onOpen={open} />
      ) : (
        <ArtifactRows artifacts={artifacts} onOpen={open} />
      )}
      {nextCursor === null ? null : (
        <Button
          size="sm"
          variant="outline"
          className="self-center"
          disabled={loadingMore}
          onClick={() => void loadMore()}
        >
          <T>Load more</T>
        </Button>
      )}
    </>
  );
}
