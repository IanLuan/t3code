import { useNavigation, type StaticScreenProps } from "@react-navigation/native";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { providerClients } from "@t3tools/client-runtime/provider-clients";
import {
  threadContextWindow,
  type ContextWindowSnapshot,
} from "@t3tools/client-runtime/state/context-window";
import { normalizeProviderAccentColor } from "@t3tools/client-runtime/state/provider-instance-display";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { formatTokens } from "@t3tools/shared/usageFormat";
import { useGT } from "gt-react-native";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { SymbolView } from "../../components/ui/AppSymbol";
import { AppText as Text } from "../../components/ui/AppText";
import { ListSection } from "../../components/ui/ListSection";
import { Progress } from "../../components/ui/Progress";
import { ScreenContent } from "../../components/ui/ScreenContent";
import { SheetHeader } from "../../components/ui/SheetHeader";
import { useFormattingLocale } from "../../i18n/formattingLocale";
import { useThreadStructureValue } from "../../state/use-thread-detail";
import { useBarColor, useRefreshLimits, WindowRow } from "../usage/UsageLimitsSection";
import { useThreadLimits } from "../usage/useThreadLimits";

const NO_DRIVER = ProviderDriverKind.make("unknown");

/** What the thread has used: its context window, and the plan limits it spends. */
export function ThreadUsageSheet({
  route,
}: StaticScreenProps<{
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly instanceId: ProviderInstanceId;
  readonly model: string;
}>) {
  const gt = useGT();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { environmentId, threadId, instanceId, model } = route.params;
  const context = useThreadStructureValue(
    scopeThreadRef(environmentId, threadId),
    threadContextWindow,
  );
  const { now, provider, windows, notice } = useThreadLimits(environmentId, { instanceId, model });
  const { refresh, refreshing, failedLabels } = useRefreshLimits(new Set([environmentId]), true);
  const providerColor = useBarColor(provider?.driver ?? NO_DRIVER);
  const color = normalizeProviderAccentColor(provider?.accentColor) ?? providerColor;
  const providerName =
    provider?.displayName?.trim() ||
    (provider ? (providerClients.get(provider.driver)?.label ?? provider.driver) : null);
  return (
    <View collapsable={false} className="flex-1 bg-sheet">
      <SheetHeader
        title={gt`Usage`}
        onClose={() => navigation.goBack()}
        actions={[
          {
            accessibilityLabel: gt`Refresh limits`,
            icon: "arrow.clockwise",
            loading: refreshing,
            onPress: () => void refresh(),
          },
        ]}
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
            gap: 24,
          }}
        >
          <ListSection title={gt`Context`}>
            {context === null ? (
              <Text textRole="body" className="px-4 py-3 text-foreground-muted">
                {gt`The agent has not reported its context yet.`}
              </Text>
            ) : (
              <ContextWindow usage={context} />
            )}
          </ListSection>
          <ListSection
            title={
              providerName === null
                ? gt`Plan limits`
                : gt`Plan limits · ${{ provider: providerName }}`
            }
            problem={failedLabels.length > 0 ? gt`Could not refresh the limits.` : undefined}
          >
            {windows.length > 0 ? (
              <View className="gap-5 px-4 py-4">
                {windows.map((window) => (
                  <WindowRow
                    key={`${window.kind}:${window.id}`}
                    window={window}
                    color={color}
                    now={now}
                  />
                ))}
              </View>
            ) : (
              <Text textRole="body" className="px-4 py-3 text-foreground-muted">
                {notice ?? gt`This provider does not currently report limits.`}
              </Text>
            )}
          </ListSection>
        </ScrollView>
      </ScreenContent>
    </View>
  );
}

function ContextWindow({ usage }: { readonly usage: ContextWindowSnapshot }) {
  const gt = useGT();
  const locale = useFormattingLocale();
  const [expanded, setExpanded] = useState(false);
  const tokens = (value: number) => formatTokens(value, locale);
  const max = usage.maxTokens || null;
  const used = usage.usedPercentage === null ? null : Math.round(usage.usedPercentage);
  const details = [
    { label: gt`Free`, value: usage.remainingTokens },
    { label: gt({ context: "input tokens" })`Input`, value: usage.inputTokens },
    {
      label: gt({ context: "input tokens read from the cache" })`Cached`,
      value: usage.cachedInputTokens,
    },
    { label: gt({ context: "output tokens" })`Output`, value: usage.outputTokens },
    { label: gt`Compacts automatically at`, value: usage.autoCompactThreshold },
  ].flatMap(({ label, value }) => (value == null ? [] : [{ label, value: tokens(value) }]));
  const total =
    max === null
      ? gt`${{ used: tokens(usage.usedTokens) }} tokens`
      : gt`${{ used: tokens(usage.usedTokens) }} of ${{ max: tokens(max) }} tokens`;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        disabled={details.length === 0}
        onPress={() => setExpanded(!expanded)}
        className="gap-2 px-4 py-4 active:opacity-60"
      >
        <View className="flex-row items-center gap-2">
          <Text textRole="body" className="min-w-0 flex-1 text-foreground">
            {gt`Context window`}
          </Text>
          {used === null ? null : (
            <Text textRole="footnote" className="tabular-nums text-foreground-muted">
              {gt`${{ used }}% used`}
            </Text>
          )}
          {details.length === 0 ? null : (
            <SymbolView
              name={expanded ? "chevron.up" : "chevron.down"}
              size={16}
              tintColorClassName="accent-icon-muted"
              type="monochrome"
            />
          )}
        </View>
        {used === null ? null : <Progress percent={used} label={gt`Context window`} />}
        <Text textRole="footnote" className="tabular-nums text-foreground-muted">
          {total}
        </Text>
      </Pressable>
      {expanded ? (
        <View className="gap-2 px-4 pb-4">
          {details.map(({ label, value }) => (
            <View key={label} className="flex-row justify-between gap-3">
              <Text textRole="footnote" className="min-w-0 flex-1 text-foreground-muted">
                {label}
              </Text>
              <Text textRole="footnote" className="tabular-nums text-foreground">
                {value}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
