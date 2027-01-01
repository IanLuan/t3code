import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import { threadArtifactSource } from "@t3tools/client-runtime/artifacts";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { useGT } from "gt-react-native";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
import { EmptyState } from "../../components/ui/EmptyState";
import { ListActionRow } from "../../components/ui/ListActionRow";
import { ListSection } from "../../components/ui/ListSection";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { SheetHeader } from "../../components/ui/SheetHeader";
import { artifactEnvironment, useArtifactEnvironments } from "../../state/artifacts";
import { useEnvironmentQuery } from "../../state/query";
import { useOpenArtifact } from "../artifacts/useOpenArtifact";
import { NAVIGATION_TAB_ICONS } from "../layout/workspace/navigation-tabs";

/** Claude artifacts made, changed or linked in the thread. The one touched last comes first. */
export function ThreadArtifactsSheet({
  route,
}: StaticScreenProps<{
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly instanceId: ProviderInstanceId;
}>) {
  const gt = useGT();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { environmentId, threadId, instanceId } = route.params;
  const { environments } = useArtifactEnvironments();
  const { open, openingId } = useOpenArtifact(
    threadArtifactSource(environments, environmentId, instanceId),
    { replace: true },
  );
  const { data, error, refresh } = useEnvironmentQuery(
    artifactEnvironment.inThread({ environmentId, input: { threadId } }),
  );
  return (
    <View collapsable={false} className="flex-1 bg-sheet">
      <SheetHeader
        title={gt({ context: "screen title, list of Claude artifacts" })`Artifacts`}
        onClose={() => navigation.goBack()}
      />
      <ScreenContent>
        <ScrollView
          nestedScrollEnabled
          className="flex-1"
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 8,
            paddingBottom: Math.max(insets.bottom, 16) + 16,
          }}
        >
          {data === null && error === null ? (
            <View className="items-center py-12">
              <AppActivityIndicator colorClassName="accent-icon" />
            </View>
          ) : data === null || data.artifacts.length === 0 ? (
            <EmptyState
              variant="plain"
              title={error ? gt`Couldn't load artifacts` : gt`No artifacts yet`}
              detail={error ?? gt`Artifacts Claude makes in this thread appear here.`}
              {...(error ? { actionLabel: gt`Try again`, onAction: refresh } : {})}
            />
          ) : (
            <ListSection separated>
              {data.artifacts.map((artifact) => (
                <ListActionRow
                  key={artifact.id}
                  icon={NAVIGATION_TAB_ICONS.artifacts}
                  label={artifact.title ?? gt`Untitled`}
                  loading={artifact.id === openingId}
                  onPress={() => void open(artifact)}
                />
              ))}
            </ListSection>
          )}
        </ScrollView>
      </ScreenContent>
    </View>
  );
}
