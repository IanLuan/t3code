import { RegistryContext, useAtomMount, useAtomValue } from "@effect/atom-react";
import { useIsFocused } from "@react-navigation/native";
import { minuteTick } from "@t3tools/client-runtime/clock";
import {
  accountLimitServers,
  newestAccountLimits,
  refreshFirstServer,
  resolveThreadDetailsLimits,
  resolveThreadHttpQuotas,
  threadLimitWindows,
} from "@t3tools/client-runtime/thread-limits";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import { limitsNotice } from "@t3tools/shared/usageLimitsCopy";
import * as Atom from "effect/reactivity/Atom";
import type * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { useMessages } from "gt-react-native";
import { use, useContext, useState } from "react";
import { AppState } from "react-native";

import { useNowMinuteMs } from "../../lib/clock";
import { NativeWorkspaceTabActivityContext } from "../../native/v5-workspace-context";
import { connectedEnvironmentIdsAtom } from "../../state/presentation";
import { environmentServerConfigsAtom, serverEnvironment } from "../../state/server";
import { refreshEnvironmentLimits } from "./usageLimitsRefresh";

/** The limits a thread spends, as the last server signed in to its account reported them. */
export function useThreadLimits(
  environmentId: EnvironmentId,
  selection: Pick<ModelSelection, "instanceId" | "model"> | null,
) {
  const m = useMessages();
  const now = useNowMinuteMs();
  const config = useAtomValue(serverEnvironment.configValueAtom(environmentId));
  const newest = useAtomValue(environmentServerConfigsAtom, (configs) =>
    newestAccountLimits(configs, environmentId, selection?.instanceId ?? null),
  );
  const providers = (config?.providers ?? []).map((provider) =>
    newest !== null && provider.instanceId === selection?.instanceId
      ? { ...provider, usageLimits: newest }
      : provider,
  );
  const sources = config?.usageLimitSources ?? [];
  const instanceId = selection?.instanceId ?? null;
  const resolved = resolveThreadDetailsLimits(
    instanceId,
    selection?.model ?? null,
    providers,
    sources,
    now,
  );
  return {
    now,
    provider: providers.find((provider) => provider.instanceId === instanceId) ?? null,
    windows: threadLimitWindows(resolved, resolveThreadHttpQuotas(instanceId, sources)),
    notice: resolved?.kind === "instance" ? limitsNotice(resolved.limits, m) : null,
  };
}

const parseServers = (key: string) =>
  key === "" ? [] : key.split("\n").map((id) => EnvironmentId.make(id));

const refreshServers = (registry: AtomRegistry.AtomRegistry, key: string, automatic: boolean) =>
  refreshFirstServer(parseServers(key), (environmentId) =>
    refreshEnvironmentLimits(registry, environmentId, { automatic }),
  );

// Ticks every minute, but automatic refreshes are throttled to one per server every 5 minutes.
const keepFreshAtom = Atom.family((key: string) =>
  Atom.make((get) => {
    if (key === "") return;
    const refresh = () => {
      if (AppState.currentState === "active") void refreshServers(get.registry, key, true);
    };
    refresh();
    get.addFinalizer(minuteTick.subscribe(refresh));
    const appState = AppState.addEventListener("change", refresh);
    get.addFinalizer(() => appState.remove());
  }).pipe(Atom.withLabel(`mobile:thread-limits-keep-fresh:${key}`)),
);

/** Keeps a thread's limits current while its screen is shown, and refreshes them on demand. */
export function useRefreshThreadLimits(
  environmentId: EnvironmentId,
  instanceId: ModelSelection["instanceId"] | null,
) {
  const registry = useContext(RegistryContext);
  const tabActive = use(NativeWorkspaceTabActivityContext)?.active ?? true;
  const focused = useIsFocused();
  const connected = useAtomValue(connectedEnvironmentIdsAtom);
  const servers = useAtomValue(environmentServerConfigsAtom, (configs) =>
    accountLimitServers(configs, environmentId, instanceId)
      .filter((id) => connected.includes(id))
      .join("\n"),
  );
  useAtomMount(keepFreshAtom(focused && tabActive && instanceId !== null ? servers : ""));
  const [state, setState] = useState<"idle" | "refreshing" | "failed">("idle");
  const refresh = async () => {
    if (state === "refreshing") return;
    setState("refreshing");
    setState((await refreshServers(registry, servers, false)) ? "idle" : "failed");
  };
  return { refresh, refreshing: state === "refreshing", failed: state === "failed" };
}
