import { useAtomValue } from "@effect/atom-react";
import {
  resolveThreadDetailsLimits,
  resolveThreadHttpQuotas,
  threadLimitWindows,
} from "@t3tools/client-runtime/thread-limits";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import { limitsNotice } from "@t3tools/shared/usageLimitsCopy";
import { useMessages } from "gt-react-native";

import { useNowMinuteMs } from "../../lib/clock";
import { serverEnvironment } from "../../state/server";

/** The limits a thread spends, as its server last reported them. */
export function useThreadLimits(
  environmentId: EnvironmentId,
  selection: Pick<ModelSelection, "instanceId" | "model"> | null,
) {
  const m = useMessages();
  const now = useNowMinuteMs();
  const config = useAtomValue(serverEnvironment.configValueAtom(environmentId));
  const providers = config?.providers ?? [];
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
