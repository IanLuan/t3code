import { useGT, useMessages } from "gt-react-native";
import { useAtomValue } from "@effect/atom-react";
import { useState } from "react";
import { View } from "react-native";
import { atomCommandFailureMessage } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import {
  threadTitleSnoozes,
  threadTitleActions,
  threadTitleDeadline,
} from "@t3tools/client-runtime/state/thread-list";
import { AuthOrchestrationOperateScope } from "@t3tools/contracts/auth";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import { threadArtifactSource } from "@t3tools/client-runtime/artifacts";
import { headlineLimitWindow } from "@t3tools/client-runtime/thread-limits";
import { remainingPercent, usageLimitDisplayPercent } from "@t3tools/shared/usageLimits";
import { useNavigation } from "@react-navigation/native";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import * as Dialog from "../../components/ui/Dialog";
import { useArtifactEnvironments } from "../../state/artifacts";
import { usageLimitsShowUsedAtom } from "../../state/preferences";
import { serverEnvironment } from "../../state/server";
import { shellEnvironment } from "../../state/shell";
import {
  readEnvironmentScope,
  useEnvironmentScope,
  useEnvironmentScopeDenied,
} from "../../state/session";
import { useNowAfter } from "../../lib/clock";
import { useThreadListActions } from "../home/useThreadListActions";
import { useRefreshThreadLimits, useThreadLimits } from "../usage/useThreadLimits";
import { CustomSnoozeSheet } from "./CustomSnoozeSheet";
import { useThreadListNow } from "./use-thread-list-now";
import { useAtomCommand } from "../../state/use-atom-command";

import { AppBar } from "../../components/ui/AppBar";
import type { AppBarAction, AppBarMenu, AppBarMenuItem } from "../../components/ui/AppBar.types";
import {
  useAdaptiveWorkspaceLayout,
  useWorkspacePaneState,
} from "../layout/AdaptiveWorkspaceLayout";
import type { ThreadInspectorMode } from "./thread-inspector-navigation";
import { NAVIGATION_TAB_ICONS } from "../layout/workspace/navigation-tabs";
import { useWorkspaceBackNavigation } from "../layout/workspace/useAndroidWorkspaceNavigation";
import {
  threadTerminalMenu,
  useThreadGitMenuDefinition,
  type ThreadGitControlsProps,
} from "./ThreadGitControls";

export function ThreadHeader(props: {
  readonly thread?: EnvironmentThreadShell;
  readonly title: string;
  readonly subtitle: string;
  readonly subtitleAccent?: boolean;
  /** What a saved thread runs on. Its usage and artifacts need it; a draft has neither. */
  readonly modelSelection?: ModelSelection;
  readonly gitControls: ThreadGitControlsProps;
  readonly activityMenu?: AppBarMenu | null;
  readonly onReturnToThread?: () => void;
  readonly draft?: boolean;
  readonly hasThreadCwd: boolean;
  readonly cwd: string | null;
  readonly inspectorMode: ThreadInspectorMode | null;
  readonly onOpenFilesInspector: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const goBack = useWorkspaceBackNavigation();
  const { toggleAuxiliaryPane } = useAdaptiveWorkspaceLayout();
  const { panes } = useWorkspacePaneState();
  const gitMenu = useThreadGitMenuDefinition(props.gitControls);
  const terminalMenu = threadTerminalMenu(props.gitControls, m);
  const environmentId = EnvironmentId.make(String(props.gitControls.environmentId));
  const serverConfig = useAtomValue(serverEnvironment.configValueAtom(environmentId));
  const denied = useEnvironmentScopeDenied(environmentId, AuthOrchestrationOperateScope);
  const thread = !denied && serverConfig ? props.thread : undefined;
  const triage = useThreadListActions();
  const [customFor, setCustomFor] = useState<string | null>(null);
  const listNow = useThreadListNow(thread ? [thread] : []);
  const gateNow = useNowAfter(threadTitleDeadline(thread ?? null));
  const now = new Date(Math.max(Date.parse(listNow), gateNow)).toISOString();
  const menu = thread && threadTitleActions(thread, now);
  const snoozeKey = thread && menu?.snooze ? `${environmentId}:${thread.id}` : null;
  if (customFor !== null && customFor !== snoozeKey) setCustomFor(null);
  const titleMenu: AppBarMenuItem[] = [];
  if (thread && menu && serverConfig) {
    const pin = menu.pin;
    titleMenu.push({
      id: pin,
      ...(pin === "pinThread"
        ? { title: gt({ context: "verb, thread action" })`Pin`, icon: "pin" }
        : { title: gt({ context: "verb, thread action" })`Unpin`, icon: "pin.slash" }),
      onPress: () => void triage[pin](thread),
    });
    if (snoozeKey) {
      const date = new Date(now);
      const choices = threadTitleSnoozes(date, serverConfig.settings.snoozePresets, m);
      titleMenu.push({
        id: `${snoozeKey}:${date.toDateString()}`,
        title: gt`Snooze until`,
        icon: "clock",
        items: [
          ...choices.map(({ pick, ...item }) => ({
            ...item,
            onPress: () => {
              const until = pick();
              if (until) void triage.snoozeThread(thread, until);
              else
                Dialog.alert(
                  gt`Could not snooze thread`,
                  gt`That snooze time has passed. Choose another time.`,
                );
            },
          })),
          {
            id: "custom",
            title: gt({ context: "custom snooze time" })`Custom…`,
            onPress: () => setCustomFor(snoozeKey),
          },
        ],
      });
    }
    const id = menu.primary;
    const action =
      id === "unsnoozeThread"
        ? { title: gt`Wake thread`, icon: "clock" }
        : id === "unsettleThread"
          ? {
              title: gt({ context: "verb, thread action" })`Un-settle`,
              icon: "arrow.uturn.backward",
            }
          : { title: gt({ context: "verb, thread action" })`Settle`, icon: "checkmark" };
    titleMenu.push({ id, ...action, onPress: () => void triage[id](thread) });
  }
  const canOperate = useEnvironmentScope(environmentId, AuthOrchestrationOperateScope);
  const openInEditor = useAtomCommand(shellEnvironment.openInEditor, { reportFailure: false });
  const filesVisible = props.inspectorMode === "files" && panes.auxiliaryPaneVisible;
  const navigation = useNavigation();
  const { modelSelection } = props;
  useRefreshThreadLimits(environmentId, modelSelection?.instanceId ?? null);
  const limit = headlineLimitWindow(useThreadLimits(environmentId, modelSelection ?? null).windows);
  const showUsed = useAtomValue(usageLimitsShowUsedAtom) === true;
  const { environments } = useArtifactEnvironments();
  const actions: AppBarAction[] = [];
  const threadItems: AppBarMenuItem[] = [...(props.activityMenu?.items ?? [])];
  if (modelSelection) {
    const target = {
      environmentId,
      threadId: ThreadId.make(String(props.gitControls.threadId)),
      instanceId: modelSelection.instanceId,
    };
    const left = limit && remainingPercent(limit);
    const percent = left === null ? null : usageLimitDisplayPercent(left, showUsed);
    actions.push({
      accessibilityLabel:
        limit === null || percent === null
          ? gt`Usage`
          : showUsed
            ? gt`Usage. ${{ limit: limit.label }}: ${{ percent }}% used`
            : gt`Usage. ${{ limit: limit.label }}: ${{ percent }}% left`,
      icon: "chart.bar.xaxis",
      ...(left === null || percent === null
        ? {}
        : {
            gauge: { percent, tone: left <= 10 ? "danger" : left <= 30 ? "warning" : "normal" },
          }),
      separateBackground: false,
      onPress: () => navigation.navigate("ThreadUsage", { ...target, model: modelSelection.model }),
    });
    if (threadArtifactSource(environments, environmentId, modelSelection.instanceId) !== null) {
      threadItems.push({
        id: "thread-artifacts",
        title: gt({ context: "screen title, list of Claude artifacts" })`Artifacts`,
        icon: NAVIGATION_TAB_ICONS.artifacts,
        onPress: () => navigation.navigate("ThreadArtifacts", target),
      });
    }
  }
  if (props.hasThreadCwd) {
    actions.push({
      accessibilityLabel: filesVisible ? gt`Close files` : gt`Open files`,
      icon: "folder",
      selected: filesVisible,
      disabled: !props.gitControls.canOpenFiles,
      separateBackground: false,
      onPress: filesVisible ? toggleAuxiliaryPane : props.onOpenFilesInspector,
    });
  }
  for (const submenu of [gitMenu, terminalMenu]) {
    if (submenu === null) continue;
    threadItems.push({
      id: submenu.title,
      title: submenu.title,
      icon: typeof submenu.icon === "string" ? submenu.icon : submenu.icon.ios,
      items: submenu.items,
    });
  }
  if (props.cwd && serverConfig?.availableEditors.includes("devin")) {
    threadItems.push({
      id: "open-in-devin",
      title: gt`Open in ${{ editor: "Devin" }}`,
      icon: "desktopcomputer",
      subtitle: serverConfig.environment.label,
      disabled: !canOperate,
      onPress: async () => {
        if (!props.cwd || !readEnvironmentScope(environmentId, AuthOrchestrationOperateScope))
          return;
        const result = await openInEditor({
          environmentId,
          input: { cwd: props.cwd, editor: "devin" },
        });
        if (AsyncResult.isFailure(result)) {
          Dialog.alert(gt`Open in ${{ editor: "Devin" }}`, atomCommandFailureMessage(result, m));
        }
      },
    });
  }
  const menus: AppBarMenu[] =
    threadItems.length > 0
      ? [
          {
            title: gt`More actions`,
            icon: "ellipsis",
            separateBackground: false,
            items: threadItems,
          },
        ]
      : [];

  const bar = (
    <AppBar
      title={props.title}
      titleMenu={{ items: titleMenu, paneWidth: panes.contentPaneWidth }}
      subtitle={props.subtitle}
      subtitleAccent={props.subtitleAccent}
      onBackToList={goBack}
      backInSplitView={
        props.onReturnToThread
          ? {
              accessibilityLabel: gt`Return to chat`,
              icon: "chevron.left",
              onPress: props.onReturnToThread,
            }
          : undefined
      }
      actions={actions}
      menus={menus}
      hideBottomBorder
    />
  );
  if (!thread || !customFor || customFor !== snoozeKey) return bar;
  return (
    <>
      {bar}
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: 1 }}>
        <CustomSnoozeSheet
          onClose={() => setCustomFor(null)}
          onSnooze={(until) => void triage.snoozeThread(thread, until)}
        />
      </View>
    </>
  );
}
