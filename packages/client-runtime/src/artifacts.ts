import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProvider } from "@t3tools/contracts/server";

import type { EnvironmentServerConfig } from "./connection/presentation.ts";

/** A Claude sign-in on a connected server that can list artifacts. */
export interface ArtifactSource {
  readonly key: string;
  readonly environmentId: EnvironmentId;
  readonly instanceId: ProviderInstanceId;
  readonly environmentLabel: string;
  /** Set when its server has more than one Claude sign-in to tell apart. */
  readonly instanceLabel: string | null;
}

export interface ArtifactEnvironment {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  readonly connection: { readonly phase: string };
  readonly serverConfig: Pick<EnvironmentServerConfig, "environment"> | null;
  /** Null until the server has reported them. */
  readonly providers: ReadonlyArray<
    Pick<ServerProvider, "instanceId" | "driver" | "enabled" | "displayName">
  > | null;
}

const supportsArtifacts = (environment: ArtifactEnvironment) =>
  environment.serverConfig?.environment.capabilities.artifacts === true;

/** Every sign-in artifacts can be listed through. One account on two servers appears twice. */
export function artifactSources(
  environments: ReadonlyArray<ArtifactEnvironment>,
): ReadonlyArray<ArtifactSource> {
  return environments.flatMap((environment) => {
    if (environment.connection.phase !== "connected" || !supportsArtifacts(environment)) return [];
    const instances = (environment.providers ?? []).filter(
      (provider) => provider.driver === "claudeAgent" && provider.enabled,
    );
    return instances.map((provider) => ({
      key: `${environment.environmentId}:${provider.instanceId}`,
      environmentId: environment.environmentId,
      instanceId: provider.instanceId,
      environmentLabel: environment.label,
      instanceLabel:
        instances.length > 1 ? (provider.displayName ?? String(provider.instanceId)) : null,
    }));
  });
}

export type ArtifactsUnavailableReason =
  | "no-environment"
  | "connecting"
  | "server-unsupported"
  | "no-claude";

/** Why `artifactSources` found nothing. */
export function artifactsUnavailableReason(
  environments: ReadonlyArray<ArtifactEnvironment>,
): ArtifactsUnavailableReason {
  if (environments.length === 0) return "no-environment";
  const connected = environments.filter(
    (environment) => environment.connection.phase === "connected" && environment.serverConfig,
  );
  const capable = connected.filter(supportsArtifacts);
  if (capable.some((environment) => environment.providers !== null)) return "no-claude";
  if (capable.length > 0) return "connecting";
  return connected.length === environments.length ? "server-unsupported" : "connecting";
}
