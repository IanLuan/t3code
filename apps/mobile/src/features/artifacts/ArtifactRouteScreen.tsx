import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import { useGT } from "gt-react-native";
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
  readonly title: string;
  readonly url: string;
};

/** One artifact page, shown inside the app. */
export function ArtifactRouteScreen({ route }: StaticScreenProps<ArtifactParams>) {
  const gt = useGT();
  const navigation = useNavigation();
  const { environmentId, instanceId, artifactId, title, url } = route.params;
  const content = useEnvironmentQuery(
    artifactEnvironment.read({
      environmentId: EnvironmentId.make(environmentId),
      input: { instanceId: ProviderInstanceId.make(instanceId), artifactId },
    }),
  );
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
        ) : content.data === null && content.error === null ? (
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
