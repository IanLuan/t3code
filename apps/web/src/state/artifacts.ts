import { useAtomValue } from "@effect/atom-react";
import { artifactSources, type ArtifactSource } from "@t3tools/client-runtime/artifacts";
import { createArtifactEnvironmentAtoms } from "@t3tools/client-runtime/state/artifacts";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import * as Atom from "effect/reactivity/Atom";

import { connectionAtomRuntime } from "../connection/runtime";
import { useQuietThreadShellSelector } from "./entities";
import { useEnvironments } from "./environments";
import { environmentPresentations } from "./presentation";
import { serverEnvironment } from "./server";

export const artifactEnvironment = createArtifactEnvironmentAtoms(connectionAtomRuntime);

export function useArtifactsSupported() {
  return useAtomValue(environmentPresentations.serverConfigsAtom, (configs) =>
    [...configs.values()].some((config) => config.environment.capabilities.artifacts === true),
  );
}

const providersByEnvironment = Atom.family((key: string) =>
  Atom.make((get) =>
    (JSON.parse(key) as ReadonlyArray<EnvironmentId>).map((environmentId) =>
      get(serverEnvironment.providersValueAtom(environmentId)),
    ),
  ).pipe(Atom.withLabel("web:artifact-providers")),
);

/** The environments with the providers each one reports, to find where artifacts can be read. */
export function useArtifactEnvironments() {
  const { environments, isReady } = useEnvironments();
  const providers = useAtomValue(
    providersByEnvironment(
      JSON.stringify(environments.map((environment) => environment.environmentId)),
    ),
  );
  return {
    isReady,
    environments: environments.map((environment, index) => ({
      ...environment,
      providers: providers[index] ?? null,
    })),
  };
}

/** The sign-in to read a thread's artifacts with: its own when it runs on Claude. */
export function useThreadArtifactSource(threadRef: ScopedThreadRef): ArtifactSource | null {
  const { environments } = useArtifactEnvironments();
  const instanceId = useQuietThreadShellSelector(
    threadRef,
    (shell) => shell?.modelSelection.instanceId ?? null,
  );
  const sources = artifactSources(environments).filter(
    (source) => source.environmentId === threadRef.environmentId,
  );
  return sources.find((source) => source.instanceId === instanceId) ?? sources[0] ?? null;
}
