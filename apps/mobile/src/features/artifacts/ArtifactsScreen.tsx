import { LegendList } from "@legendapp/list/react-native";
import {
  artifactSources,
  artifactsUnavailableReason,
  type ArtifactSource,
  type ArtifactsUnavailableReason,
} from "@t3tools/client-runtime/artifacts";
import type { ArtifactsListResult, ArtifactSummary } from "@t3tools/contracts/artifacts";
import { useNavigation } from "@react-navigation/native";
import { msg, useGT, useMessages } from "gt-react-native";
import { useRef, useState } from "react";
import { Keyboard, Platform, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
import { AppBar } from "../../components/ui/AppBar";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { RefreshControl } from "../../components/ui/RefreshControl";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { useHardwareBack } from "../../lib/backHandler";
import { NativeScrollView } from "../../native/NativeScrollViewMarker";
import { artifactEnvironment, useArtifactEnvironments } from "../../state/artifacts";
import { useDebouncedValue } from "../../state/queries";
import { useEnvironmentQuery } from "../../state/query";
import { useAtomCommand } from "../../state/use-atom-command";
import { useAtomQueryRunner } from "../../state/use-atom-query-runner";
import { useAdaptiveWorkspaceLayout } from "../layout/adaptive-workspace-context";
import {
  useWorkspaceTabControls,
  useWorkspaceTabsSelector,
} from "../layout/workspace/WorkspaceTabsContext";
import { ArtifactCard } from "./ArtifactCard";
import { openArtifactOnClaude } from "./openArtifactOnClaude";

const PAGE_SIZE = 50;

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

/** The Artifacts tab: everything the signed-in Claude account made or was sent. */
export function ArtifactsScreen() {
  const gt = useGT();
  const m = useMessages();
  const { environments, isReady } = useArtifactEnvironments();
  const sources = artifactSources(environments);
  const [pickedKey, setPickedKey] = useState<string | null>(null);
  const source = sources.find((candidate) => candidate.key === pickedKey) ?? sources[0] ?? null;
  const workspace = useWorkspaceTabControls()!;
  const tab = useWorkspaceTabsSelector((state) => state.tabs.artifacts)!;
  const searching = tab.searchMode !== "resting";
  const query = useDebouncedValue(tab.query.trim(), 250);
  const closeSearch = () => {
    Keyboard.dismiss();
    workspace.dispatch({ type: "cancel", tab: "artifacts" });
  };
  useHardwareBack(searching, () => {
    if (Keyboard.isVisible()) Keyboard.dismiss();
    else closeSearch();
    return true;
  });
  return (
    <View className="flex-1 bg-header">
      <AppBar
        title={gt({ context: "screen title, list of Claude artifacts" })`Artifacts`}
        search={
          source === null
            ? null
            : {
                value: tab.query,
                onChangeText: (value) =>
                  workspace.dispatch({ type: "query", tab: "artifacts", query: value }),
                placeholder: gt`Search artifacts`,
                active: searching,
                onOpen: () => workspace.dispatch({ type: "search", tab: "artifacts" }),
                onClose: closeSearch,
              }
        }
        menus={
          sources.length > 1
            ? [
                {
                  title: gt`Choose where artifacts load from`,
                  icon: "server.rack",
                  items: sources.map((candidate) => ({
                    id: candidate.key,
                    title: candidate.environmentLabel,
                    ...(candidate.instanceLabel === null
                      ? {}
                      : { subtitle: candidate.instanceLabel }),
                    selected: candidate.key === source?.key,
                    onPress: () => setPickedKey(candidate.key),
                  })),
                },
              ]
            : undefined
        }
      />
      <ScreenContent surface="screen">
        {source !== null ? (
          <ArtifactList key={`${source.key}\n${query}`} source={source} query={query} />
        ) : isReady ? (
          <View className="px-8 py-12">
            <EmptyState
              variant="plain"
              title={m(UNAVAILABLE[artifactsUnavailableReason(environments)].title)}
              detail={m(UNAVAILABLE[artifactsUnavailableReason(environments)].detail)}
            />
          </View>
        ) : null}
      </ScreenContent>
    </View>
  );
}

function ArtifactList(props: { readonly source: ArtifactSource; readonly query: string }) {
  const gt = useGT();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const workspace = useWorkspaceTabControls();
  const { layout } = useAdaptiveWorkspaceLayout();
  const { environmentId, instanceId } = props.source;
  const input = {
    instanceId,
    limit: PAGE_SIZE,
    ...(props.query === "" ? {} : { query: props.query }),
  };
  const first = useEnvironmentQuery(artifactEnvironment.list({ environmentId, input }));
  const loadPage = useAtomCommand(artifactEnvironment.listMore, { reportFailure: false });
  const read = useAtomQueryRunner(artifactEnvironment.read, { reportFailure: false });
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

  const [openingId, setOpeningId] = useState<string | null>(null);
  const latest = useRef<string | null>(null);
  const open = async (artifact: ArtifactSummary) => {
    latest.current = artifact.id;
    if (artifact.typeTitle !== null) {
      setOpeningId(null);
      await openArtifactOnClaude(artifact.url);
      return;
    }
    setOpeningId(artifact.id);
    const result = await read({ environmentId, input: { instanceId, artifactId: artifact.id } });
    // Another row was tapped while this one loaded.
    if (latest.current !== artifact.id) return;
    setOpeningId(null);
    if (result._tag === "Success" && result.value.kind === "html") {
      navigation.navigate("Artifact", {
        environmentId,
        instanceId,
        artifactId: artifact.id,
        title: artifact.title,
        url: artifact.url,
      });
    } else await openArtifactOnClaude(artifact.url);
  };

  return (
    <LegendList
      data={artifacts}
      extraData={openingId}
      keyExtractor={(artifact) => artifact.id}
      estimatedItemSize={208}
      numColumns={layout.usesSplitView ? 3 : 2}
      renderScrollComponent={Platform.OS === "ios" ? NativeScrollView : undefined}
      onEndReached={() => void loadMore()}
      onEndReachedThreshold={0.5}
      refreshControl={
        <RefreshControl
          refreshing={first.isPending && first.data !== null}
          onRefresh={first.refresh}
        />
      }
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{
        paddingHorizontal: 10,
        paddingTop: 8,
        paddingBottom: Math.max(insets.bottom, workspace?.bottomClearance ?? 0),
      }}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      renderItem={({ item }) => (
        <ArtifactCard
          source={props.source}
          artifact={item}
          opening={item.id === openingId}
          onPress={(artifact) => void open(artifact)}
        />
      )}
      ListFooterComponent={
        nextCursor === null ? undefined : (
          <View className="items-center py-4">
            <Button label={gt`Load more`} disabled={loadingMore} onPress={() => void loadMore()} />
          </View>
        )
      }
      ListEmptyComponent={
        first.data === null && first.error === null ? (
          <View className="items-center py-12">
            <AppActivityIndicator colorClassName="accent-icon" />
          </View>
        ) : (
          <View className="px-8 py-12">
            <EmptyState
              variant="plain"
              title={
                first.error
                  ? gt`Couldn't load artifacts`
                  : props.query
                    ? gt`No results`
                    : gt`No artifacts yet`
              }
              detail={
                first.error ??
                (props.query
                  ? gt`No artifact title matches your search.`
                  : gt`Pages and documents Claude makes for you appear here.`)
              }
              {...(first.error ? { actionLabel: gt`Try again`, onAction: first.refresh } : {})}
            />
          </View>
        )
      }
    />
  );
}
