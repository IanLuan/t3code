import { WS_METHODS } from "@t3tools/contracts/rpc";
import type * as Atom from "effect/reactivity/Atom";

import type { EnvironmentRegistry } from "../connection/registry.ts";
import { createEnvironmentRpcCommand, createEnvironmentRpcQueryAtomFamily } from "./runtime.ts";

export function createArtifactEnvironmentAtoms<R, E>(
  runtime: Atom.AtomRuntime<EnvironmentRegistry | R, E>,
) {
  return {
    /** The first page. */
    list: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:artifacts:list",
      tag: WS_METHODS.artifactsList,
      staleTimeMs: 30_000,
    }),
    /** Later pages, each asked for with the cursor of the one before. */
    listMore: createEnvironmentRpcCommand(runtime, {
      label: "environment-command:artifacts:list-more",
      tag: WS_METHODS.artifactsList,
    }),
    read: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:artifacts:read",
      tag: WS_METHODS.artifactsRead,
      staleTimeMs: 30_000,
    }),
    preview: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:artifacts:preview",
      tag: WS_METHODS.artifactsPreview,
      staleTimeMs: 10 * 60_000,
    }),
    inThread: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:artifacts:in-thread",
      tag: WS_METHODS.artifactsInThread,
      staleTimeMs: 5_000,
    }),
  };
}
