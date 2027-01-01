import { useAtomValue } from "@effect/atom-react";
import { createArtifactEnvironmentAtoms } from "@t3tools/client-runtime/state/artifacts";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as Atom from "effect/reactivity/Atom";

import { connectionAtomRuntime } from "../connection/runtime";
import { useEnvironments } from "./environments";
import { serverEnvironment } from "./server";

export const artifactEnvironment = createArtifactEnvironmentAtoms(connectionAtomRuntime);

const providersByEnvironment = Atom.family((key: string) =>
  Atom.make((get) =>
    (JSON.parse(key) as ReadonlyArray<EnvironmentId>).map((environmentId) =>
      get(serverEnvironment.providersValueAtom(environmentId)),
    ),
  ).pipe(Atom.withLabel("mobile:artifact-providers")),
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
