import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import {
  artifactSources,
  artifactsUnavailableReason,
  type ArtifactEnvironment,
} from "./artifacts.ts";

const environment = (
  id: string,
  options: {
    readonly phase?: string;
    readonly artifacts?: boolean;
    readonly providers?: ReadonlyArray<object> | null;
  } = {},
) => ({
  environmentId: EnvironmentId.make(id),
  label: id,
  connection: { phase: options.phase ?? "connected" },
  serverConfig: {
    environment: { capabilities: { artifacts: options.artifacts ?? true } },
  } as unknown as ArtifactEnvironment["serverConfig"],
  providers: (options.providers === undefined
    ? [claude("claudeAgent")]
    : options.providers) as ArtifactEnvironment["providers"],
});
const claude = (instanceId: string, enabled = true) => ({
  instanceId,
  driver: "claudeAgent",
  enabled,
});

describe("artifactSources", () => {
  it("lists enabled Claude sign-ins on connected servers that support artifacts", () => {
    const sources = artifactSources([
      environment("old", { artifacts: false }),
      environment("offline", { phase: "offline" }),
      environment("vm", {
        providers: [
          claude("claudeAgent"),
          claude("off", false),
          { instanceId: "codex", driver: "codex", enabled: true },
        ],
      }),
      environment("mac", { providers: [claude("claudeAgent"), claude("work")] }),
    ]);
    expect(sources.map(({ key, instanceLabel }) => [key, instanceLabel])).toEqual([
      ["vm:claudeAgent", null],
      ["mac:claudeAgent", "claudeAgent"],
      ["mac:work", "work"],
    ]);
  });

  it("explains an empty list", () => {
    expect(artifactsUnavailableReason([])).toBe("no-environment");
    expect(artifactsUnavailableReason([environment("a", { phase: "offline" })])).toBe("connecting");
    expect(artifactsUnavailableReason([environment("a", { providers: null })])).toBe("connecting");
    expect(artifactsUnavailableReason([environment("a", { artifacts: false })])).toBe(
      "server-unsupported",
    );
    expect(artifactsUnavailableReason([environment("a", { providers: [] })])).toBe("no-claude");
  });
});
