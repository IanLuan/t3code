import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import { useGT } from "gt-react-native";
import { useEffect, useRef } from "react";
import { View } from "react-native";

import { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
import { AppBar } from "../../components/ui/AppBar";
import { EmptyState } from "../../components/ui/EmptyState";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { artifactEnvironment } from "../../state/artifacts";
import { useEnvironmentQuery } from "../../state/query";
import { ArtifactWebView } from "./ArtifactWebView";
import { openArtifactOnClaude } from "./openArtifactOnClaude";

export type ArtifactParams = {
  readonly environmentId: string;
  readonly instanceId: string;
  readonly artifactId: string;
  /** Null for one opened from a link, which the thread may have a name for. */
  readonly title: string | null;
  readonly url: string;
  /** Set when only a link was known, so the artifact may turn out to work only on claude.ai. */
  readonly fromLink?: { readonly threadId: string | null };
};

/** One artifact page, shown inside the app. */
export function ArtifactRouteScreen({ route }: StaticScreenProps<ArtifactParams>) {
  const gt = useGT();
  const navigation = useNavigation();
  const { environmentId, instanceId, artifactId, url, fromLink } = route.params;
  const content = useEnvironmentQuery(
    artifactEnvironment.read({
      environmentId: EnvironmentId.make(environmentId),
      input: { instanceId: ProviderInstanceId.make(instanceId), artifactId },
    }),
  );
  const linkedIn = fromLink?.threadId ?? null;
  const inThread = useEnvironmentQuery(
    linkedIn === null
      ? null
      : artifactEnvironment.inThread({
          environmentId: EnvironmentId.make(environmentId),
          input: { threadId: ThreadId.make(linkedIn) },
        }),
  );
  const title =
    route.params.title ??
    inThread.data?.artifacts.find((artifact) => artifact.id === artifactId)?.title ??
    (linkedIn !== null && inThread.isPending ? "" : gt`Untitled`);
  const leaves =
    fromLink !== undefined &&
    (content.error !== null || (content.data !== null && content.data.kind !== "html"));
  const left = useRef(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the server's answer, not a press, says the page needs a browser
  useEffect(() => {
    if (!leaves || left.current) return;
    left.current = true;
    if (navigation.canGoBack()) navigation.goBack();
    void openArtifactOnClaude(url);
  }, [leaves, navigation, url]);
  const openOnClaude = () => void openArtifactOnClaude(url);
  return (
    <View className="flex-1 bg-header">
      <AppBar
        title={title}
        onBack={() => {
          if (navigation.canGoBack()) navigation.goBack();
        }}
        actions={[
          {
            accessibilityLabel: gt`Open on claude.ai`,
            icon: "safari",
            onPress: openOnClaude,
          },
        ]}
      />
      <ScreenContent surface="screen">
        {content.data?.kind === "html" ? (
          <ArtifactWebView html={content.data.html} title={title} />
        ) : leaves || (content.data === null && content.error === null) ? (
          <View className="flex-1 items-center justify-center">
            <AppActivityIndicator />
          </View>
        ) : (
          <EmptyState
            variant="plain"
            title={
              content.error ? gt`Could not open the artifact` : gt`This artifact opens on claude.ai`
            }
            detail={content.error ?? gt`It uses features that only work there.`}
            actionLabel={gt`Open on claude.ai`}
            onAction={openOnClaude}
          />
        )}
      </ScreenContent>
    </View>
  );
}
