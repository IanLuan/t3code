import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type {
  ServerProviderUsageLimits,
  UsageLimitSourceSnapshot,
} from "@t3tools/contracts/providerUsageLimits";
import type { ServerProvider } from "@t3tools/contracts/server";
import { UsageLimitSourceId } from "@t3tools/contracts/usageLimitSourceId";
import { describe, expect, it } from "vite-plus/test";

import {
  accountLimitServers,
  headlineLimitWindow,
  newestAccountLimits,
  poolSources,
  refreshFirstServer,
  resolveThreadDetailsLimits,
  threadLimitWindows,
} from "./threadLimits.ts";

const now = Date.parse("2026-10-30T12:00:00.000Z");
const checkedAt = "2026-10-30T11:59:00.000Z";
const claude = ProviderDriverKind.make("claudeAgent");
const codex = ProviderDriverKind.make("codex");
const instanceId = ProviderInstanceId.make("claudeAgent");

function limitsAt(usedPercent: number): ServerProviderUsageLimits {
  return {
    checkedAt,
    windows: [
      {
        id: "five_hour",
        kind: "session",
        label: "Session",
        usedPercent,
        windowDurationMins: 300,
        resetsAt: "2026-10-30T13:17:00.000Z",
      },
    ],
  };
}

const unsupported: ServerProviderUsageLimits = {
  checkedAt,
  windows: [],
  unavailable: { reason: "unsupported" },
};

function claudeInstance(usageLimits: ServerProviderUsageLimits): ServerProvider {
  return {
    instanceId,
    driver: claude,
    enabled: true,
    installed: true,
    version: null,
    status: "ready",
    auth: {
      status: "authenticated",
      type: "customEndpoint",
      label: "Custom API endpoint",
      endpoint: "http://127.0.0.1:8317",
    },
    checkedAt,
    models: [],
    slashCommands: [],
    skills: [],
    usageLimits,
  };
}

interface HubAccountInput {
  readonly id: string;
  readonly driver?: ProviderDriverKind;
  readonly models?: readonly string[];
  readonly limits: ServerProviderUsageLimits;
}

function hub(
  label: string,
  accounts: readonly HubAccountInput[],
  origin = "http://127.0.0.1:8317",
): UsageLimitSourceSnapshot {
  return {
    id: UsageLimitSourceId.make(label),
    kind: "cliproxy",
    label,
    origin,
    checkedAt,
    accounts: accounts.map((account) => ({
      id: account.id,
      driver: account.driver ?? claude,
      ...(account.models ? { models: account.models } : {}),
      usageLimits: account.limits,
    })),
  };
}

function shown(
  own: ServerProviderUsageLimits,
  sources: readonly UsageLimitSourceSnapshot[],
  model: string | null,
) {
  const resolved = resolveThreadDetailsLimits(
    instanceId,
    model,
    [claudeInstance(own)],
    sources,
    now,
  );
  if (resolved?.kind !== "pool") return resolved;
  return {
    kind: resolved.kind,
    rows: resolved.windows.map((window) => ({
      label: window.label,
      left: window.remainingPercent,
      accounts: window.members.length,
      from: poolSources(window),
    })),
  };
}

describe("resolveThreadDetailsLimits", () => {
  it("pools only the accounts the hub routes the model to, even of another driver", () => {
    const sources = [
      hub("Hub", [
        { id: "a.json", models: ["claude-opus-5-5"], limits: limitsAt(10) },
        { id: "c.json", driver: codex, models: ["gpt-5.6-sol"], limits: limitsAt(30) },
      ]),
    ];
    expect(shown(unsupported, sources, "gpt-5.6-sol[1m]")).toEqual({
      kind: "pool",
      rows: [{ label: "Session", left: 70, accounts: 1, from: { hubs: ["Hub"], signedIn: false } }],
    });
  });
});

describe("threadLimitWindows", () => {
  it("puts the session first in the header and hides limits that could not be read", () => {
    const session = limitsAt(40).windows[0]!;
    const weekly = { ...session, id: "seven_day", kind: "weekly" as const, label: "Weekly" };
    const windows = threadLimitWindows(
      { kind: "instance", limits: { checkedAt, windows: [weekly, session] } },
      [],
    );
    expect(headlineLimitWindow(windows)?.id).toBe("five_hour");
    expect(headlineLimitWindow([weekly])?.id).toBe("seven_day");
    expect(threadLimitWindows({ kind: "instance", limits: unsupported }, [])).toEqual([]);
  });
});

describe("limits across servers", () => {
  const [mac, vps, other] = ["mac", "vps", "other"].map((id) => EnvironmentId.make(id)) as [
    EnvironmentId,
    EnvironmentId,
    EnvironmentId,
  ];
  const login = (email: string | undefined, usedPercent: number, at: string, org?: string) => ({
    providers: [
      {
        ...claudeInstance({ ...limitsAt(usedPercent), checkedAt: at }),
        auth: {
          status: "authenticated" as const,
          ...(email ? { email } : {}),
          ...(org ? { workspaceId: org } : {}),
        },
      },
    ],
  });
  const early = "2026-10-30T09:00:00.000Z";

  it("takes the newest reading of the same account and ignores other accounts", () => {
    const configs = new Map([
      [mac, login("me@example.com", 10, early, "org")],
      [vps, login("Me@example.com", 40, checkedAt)],
      [other, login("work@example.com", 90, "2026-10-30T11:59:30.000Z")],
    ]);
    expect(newestAccountLimits(configs, mac, instanceId)?.windows[0]?.usedPercent).toBe(40);
    expect(accountLimitServers(configs, mac, instanceId)).toEqual([mac, vps]);
  });

  it("keeps to the thread's server when the account is unknown or the organization differs", () => {
    for (const [own, remote] of [
      [login(undefined, 10, early), login(undefined, 40, checkedAt)],
      [login("me@example.com", 10, early, "a"), login("me@example.com", 40, checkedAt, "b")],
    ] as const) {
      const configs = new Map([
        [mac, own],
        [vps, remote],
      ]);
      expect(newestAccountLimits(configs, mac, instanceId)?.windows[0]?.usedPercent).toBe(10);
      expect(accountLimitServers(configs, mac, instanceId)).toEqual([mac]);
    }
  });

  it("stops at the first server that answers", async () => {
    const asked: EnvironmentId[] = [];
    const refresh = async (id: EnvironmentId) => (asked.push(id), id === vps);
    expect(await refreshFirstServer([mac, vps, other], refresh)).toBe(true);
    expect(asked).toEqual([mac, vps]);
    expect(await refreshFirstServer([], refresh)).toBe(false);
  });
});
