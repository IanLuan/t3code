import type { ArtifactSummary } from "@t3tools/contracts/artifacts";
import { useGT } from "gt-react-native";
import { memo } from "react";
import { Pressable, View } from "react-native";

import { RelativeTime } from "../../components/RelativeTime";
import { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";

export const ArtifactListRow = memo(function ArtifactListRow(props: {
  readonly artifact: ArtifactSummary;
  readonly opening: boolean;
  readonly onPress: (artifact: ArtifactSummary) => void;
}) {
  const gt = useGT();
  const { artifact } = props;
  const title = artifact.title.trim() || gt`Untitled`;
  const kind = artifact.typeTitle ?? gt({ context: "noun, an artifact that is a web page" })`Page`;
  const details = [kind, artifact.ownership === "shared" ? gt`Shared with you` : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, details, artifact.pinned ? gt`Pinned` : null]
        .filter(Boolean)
        .join(", ")}
      accessibilityState={{ busy: props.opening }}
      onPress={() => props.onPress(artifact)}
      className="flex-row items-center gap-3 px-4 active:bg-row-hover"
    >
      <View className="size-5 items-center justify-center">
        {props.opening ? (
          <AppActivityIndicator size="small" />
        ) : (
          <SymbolView
            name={artifact.typeTitle === null ? "globe" : "doc.text"}
            size={20}
            tintColorClassName="accent-icon-muted"
          />
        )}
      </View>
      <View className="min-w-0 flex-1 gap-1 border-b border-border-subtle py-3">
        <View className="flex-row items-center gap-1.5">
          <Text
            className="min-w-0 flex-1 font-t3-medium text-base text-foreground"
            numberOfLines={1}
          >
            {title}
          </Text>
          {artifact.pinned ? (
            <SymbolView name="pin" size={13} tintColorClassName="accent-icon-muted" />
          ) : null}
        </View>
        <View className="flex-row items-center gap-1.5">
          <Text className="min-w-0 flex-1 text-xs text-foreground-muted" numberOfLines={1}>
            {details}
          </Text>
          {artifact.updatedAt === null ? null : (
            <Text className="text-2xs tabular-nums text-foreground-muted">
              <RelativeTime timestamp={artifact.updatedAt} />
            </Text>
          )}
        </View>
      </View>
    </Pressable>
  );
});
