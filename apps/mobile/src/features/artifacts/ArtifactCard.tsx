import {
  artifactKind,
  artifactPreviewDocument,
  type ArtifactKind,
  type ArtifactSource,
} from "@t3tools/client-runtime/artifacts";
import type { ArtifactSummary } from "@t3tools/contracts/artifacts";
import { useGT } from "gt-react-native";
import { memo, type ComponentProps } from "react";
import { Platform, Pressable, View } from "react-native";
import { WebView } from "react-native-webview";

import { RelativeTime } from "../../components/RelativeTime";
import { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { artifactEnvironment } from "../../state/artifacts";
import { useEnvironmentQuery } from "../../state/query";

// Narrow enough that a page uses its phone layout, whose text stays readable when shrunk.
const PREVIEW_PAGE_WIDTH = 480;

const KIND_ICONS = {
  page: "globe",
  document: "doc.text",
  sheet: "tablecells",
  slides: "desktopcomputer",
  design: "paintbrush",
  data: "chart.bar.xaxis",
  whiteboard: "square.grid.2x2",
  widget: "iphone",
} as const satisfies Record<ArtifactKind, ComponentProps<typeof SymbolView>["name"]>;

export const ArtifactCard = memo(function ArtifactCard(props: {
  readonly source: ArtifactSource;
  readonly artifact: ArtifactSummary;
  readonly opening: boolean;
  readonly onPress: (artifact: ArtifactSummary) => void;
}) {
  const gt = useGT();
  const { artifact } = props;
  const title = artifact.title.trim() || gt`Untitled`;
  const kind = artifact.typeTitle ?? gt({ context: "noun, an artifact that is a web page" })`Page`;
  const shared = artifact.ownership === "shared" ? gt`Shared with you` : null;
  return (
    <View className="p-1.5">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[title, kind, shared, artifact.pinned ? gt`Pinned` : null]
          .filter(Boolean)
          .join(", ")}
        accessibilityState={{ busy: props.opening }}
        onPress={() => props.onPress(artifact)}
        className="overflow-hidden rounded-xl border border-border-subtle active:bg-row-hover"
      >
        <View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          className="h-32 overflow-hidden bg-subtle px-3 pt-4"
        >
          <View className="flex-1 overflow-hidden rounded-t-lg border border-b-0 border-border-subtle bg-screen">
            {artifact.typeTitle === null ? (
              <PagePreview source={props.source} artifactId={artifact.id} />
            ) : (
              <KindIcon typeTitle={artifact.typeTitle} />
            )}
          </View>
          {props.opening ? (
            <View className="absolute inset-0 items-center justify-center bg-screen/70">
              <AppActivityIndicator />
            </View>
          ) : null}
        </View>
        <View className="gap-1 px-3 py-2.5">
          <View className="flex-row items-center gap-1.5">
            <Text
              className="min-w-0 flex-1 font-t3-medium text-sm text-foreground"
              numberOfLines={1}
            >
              {title}
            </Text>
            {artifact.pinned ? (
              <SymbolView name="pin" size={12} tintColorClassName="accent-icon-muted" />
            ) : null}
            {shared === null ? null : (
              <SymbolView name="person.2" size={12} tintColorClassName="accent-icon-muted" />
            )}
          </View>
          <View className="flex-row items-center gap-1.5">
            <Text className="min-w-0 flex-1 text-xs text-foreground-muted" numberOfLines={1}>
              {kind}
            </Text>
            {artifact.updatedAt === null ? null : (
              <Text className="text-2xs tabular-nums text-foreground-muted">
                <RelativeTime timestamp={artifact.updatedAt} />
              </Text>
            )}
          </View>
        </View>
      </Pressable>
    </View>
  );
});

function KindIcon(props: { readonly typeTitle: string | null }) {
  return (
    <View className="flex-1 items-center justify-center">
      <SymbolView
        name={KIND_ICONS[artifactKind(props.typeTitle)]}
        size={26}
        tintColorClassName="accent-icon-muted"
      />
    </View>
  );
}

/** The page shrunk to the card. The list only mounts cards near the screen, so few run at once. */
function PagePreview(props: { readonly source: ArtifactSource; readonly artifactId: string }) {
  const { environmentId, instanceId } = props.source;
  const preview = useEnvironmentQuery(
    artifactEnvironment.preview({
      environmentId,
      input: { instanceId, artifactId: props.artifactId },
    }),
  );
  const html = preview.data?.html ?? null;
  if (html === null) return <KindIcon typeTitle={null} />;
  return (
    <WebView
      source={{ html: artifactPreviewDocument(html, PREVIEW_PAGE_WIDTH) }}
      style={{ flex: 1, backgroundColor: "#ffffff" }}
      // Nothing runs or loads from the device: somebody else may have written the page.
      javaScriptEnabled={false}
      domStorageEnabled={false}
      allowFileAccess={false}
      incognito={Platform.OS === "ios"}
      cacheEnabled={false}
      scrollEnabled={false}
      showsVerticalScrollIndicator={false}
      showsHorizontalScrollIndicator={false}
      originWhitelist={["*"]}
      onShouldStartLoadWithRequest={({ url }) => /^(?:about:|data:)/i.test(url)}
    />
  );
}
