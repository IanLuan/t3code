import type { Query, SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import {
  ArtifactsRequestError,
  type ArtifactContent,
  type ArtifactPreview,
  type ArtifactsListResult,
  type ArtifactsRequestErrorReason,
  type ArtifactSummary,
} from "@t3tools/contracts/artifacts";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ClaudeSettings } from "@t3tools/contracts/settings";
import type { ProviderArtifacts } from "@t3tools/provider-core/server/driver";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as RcRef from "effect/RcRef";
import * as Schema from "effect/Schema";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import * as LaunchedChild from "../process/launchedChild.ts";
import { buildClaudeCapabilitiesProbeQueryOptions } from "./ClaudeProvider.ts";
import { resolveClaudeSdkExecutablePath } from "./Drivers/ClaudeExecutable.ts";
import { makeClaudeEnvironment } from "./Drivers/ClaudeHome.ts";

// Claude Code registers this MCP server itself. Neither its tools nor their replies are a
// documented API, so everything that depends on them stays in this file.
const ARTIFACTS_SERVER = "claude-artifacts";
const DEFAULT_PAGE_SIZE = 50;
const START_TIMEOUT = "25 seconds";
const REQUEST_TIMEOUT = "20 seconds";
// Each process holds about 200 MB, so it only outlives a browsing session briefly.
const IDLE_TIME_TO_LIVE = "2 minutes";

const ToolReply = Schema.Struct({
  content: Schema.Array(Schema.Struct({ text: Schema.optional(Schema.String) })),
  isError: Schema.optional(Schema.Boolean),
});
type ToolReply = typeof ToolReply.Type;
const decodeToolReply = Schema.decodeUnknownEffect(ToolReply);

const ListReply = Schema.Struct({
  artifacts: Schema.Array(
    Schema.Struct({
      slug: Schema.String,
      title: Schema.optional(Schema.String),
      url: Schema.String,
      rel: Schema.optional(Schema.String),
      type_title: Schema.optional(Schema.String),
      pinned: Schema.optional(Schema.Boolean),
      soft_deleted: Schema.optional(Schema.Boolean),
      updated_at: Schema.optional(Schema.String),
    }),
  ),
  next_cursor: Schema.optional(Schema.String),
});
const decodeListReply = Schema.decodeUnknownOption(Schema.fromJsonString(ListReply));

const ReadReply = Schema.Struct({
  slug: Schema.String,
  type_slug: Schema.optional(Schema.String),
  made_from_type: Schema.optional(Schema.Boolean),
  files: Schema.optional(Schema.Array(Schema.String)),
  data_collections: Schema.optional(Schema.Unknown),
  next_offset: Schema.optional(Schema.Number),
});
type ReadReply = typeof ReadReply.Type;
const isTyped = (reply: ReadReply) =>
  reply.type_slug !== undefined || reply.made_from_type === true;
const decodeReadReply = Schema.decodeUnknownOption(Schema.fromJsonString(ReadReply));

/** A notice about other authors can come before the JSON, so its position is not fixed. */
function findJsonBlock<A>(
  reply: ToolReply,
  decode: (text: string) => Option.Option<A>,
): Option.Option<A> {
  for (const { text } of reply.content) {
    const decoded = text === undefined ? Option.none() : decode(text);
    if (Option.isSome(decoded)) return decoded;
  }
  return Option.none();
}

// `window.claude` exists only on claude.ai; pages reach data, connectors and uploads with it.
const USES_CLAUDE_RUNTIME = /\bclaude\s*\??\.\s*(?!ai\b|com\b)\w/;

// The tag name is random for each reply, so a page cannot close it early.
const UNTRUSTED_DOCUMENT = /^\s*<(untrusted-document-[\w-]+)>([\s\S]*)<\/\1>\s*$/;
const unwrapUntrusted = (text: string) => UNTRUSTED_DOCUMENT.exec(text)?.[2];

export function parseArtifactList(reply: ToolReply): Option.Option<ArtifactsListResult> {
  return findJsonBlock(reply, decodeListReply).pipe(
    Option.map((list) => ({
      artifacts: list.artifacts.flatMap((entry): ReadonlyArray<ArtifactSummary> => {
        const id = entry.slug.trim();
        // Clients open this link, so only claude.ai may be behind it.
        if (!id || entry.soft_deleted || !entry.url.startsWith("https://claude.ai/")) return [];
        return [
          {
            id,
            title: entry.title ?? "",
            url: entry.url.trim(),
            ownership: entry.rel === "mine" ? "mine" : "shared",
            typeTitle: entry.type_title ?? null,
            pinned: entry.pinned ?? false,
            updatedAt: entry.updated_at ?? null,
          },
        ];
      }),
      nextCursor: list.next_cursor || null,
    })),
  );
}

const documentIn = (reply: ToolReply) =>
  reply.content
    .map(({ text }) => (text === undefined ? undefined : unwrapUntrusted(text)))
    .find((document) => document !== undefined);

export function parseArtifactContent(reply: ToolReply): Option.Option<ArtifactContent> {
  return findJsonBlock(reply, decodeReadReply).pipe(
    Option.map((summary): ArtifactContent => {
      const files = summary.files?.map((file) => unwrapUntrusted(file) ?? file) ?? [];
      const html = documentIn(reply);
      const selfContained =
        !isTyped(summary) &&
        files.every((file) => file === "index.html") &&
        summary.data_collections === undefined &&
        summary.next_offset === undefined;
      return html === undefined || !selfContained || USES_CLAUDE_RUNTIME.test(html)
        ? { kind: "external" }
        : { kind: "html", html };
    }),
  );
}

// A grid loads many of these at once, possibly over a tunnel.
const PREVIEW_MAX_LENGTH = 400_000;

/** A page as it looks before any script runs, even one that only works on claude.ai. */
export function parseArtifactPreview(reply: ToolReply): ArtifactPreview {
  const html = documentIn(reply)
    ?.replace(/<script\b[\s\S]*?<\/script\s*>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");
  if (html === undefined || html.length > PREVIEW_MAX_LENGTH) return { html: null };
  // A page its scripts build would show as an empty sheet.
  const text = html
    .replace(/<(style|title|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<[^>]*>|&nbsp;|\s+/g, "");
  const drawn = text.length >= 12 || /<svg\b|<img\b[^>]*\ssrc=["']?(?:data|https):/i.test(html);
  return { html: drawn ? html : null };
}

async function callArtifactTool(
  query: Query,
  tool: string,
  args: Readonly<Record<string, unknown>>,
): Promise<unknown> {
  // The SDK types `mcp_call` but has no Query method for it. ClaudeAdapter sends it this way too.
  const send: unknown = Reflect.get(query, "request");
  if (typeof send !== "function") throw new Error("This Claude Agent SDK cannot send mcp_call.");
  const reply: { readonly response?: unknown } | undefined = await Reflect.apply(send, query, [
    {
      subtype: "mcp_call",
      tool: `mcp__${ARTIFACTS_SERVER}__${tool}`,
      arguments: args,
      result_not_for_model: true,
    },
  ]);
  return reply?.response;
}

/** Reads artifacts through an idle Claude Code process. It gets no prompt, so it spends no usage. */
export const makeClaudeArtifacts = Effect.fn("makeClaudeArtifacts")(function* (input: {
  readonly instanceId: ProviderInstanceId;
  readonly settings: ClaudeSettings;
  readonly environment: NodeJS.ProcessEnv;
  readonly cwd: string;
}) {
  const { instanceId } = input;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const platform = yield* HostProcess.Platform;
  const environment = yield* makeClaudeEnvironment(input.settings, input.environment);
  const resolveExecutable = yield* Effect.context<
    Effect.Services<ReturnType<typeof resolveClaudeSdkExecutablePath>>
  >().pipe(
    Effect.map((context) =>
      resolveClaudeSdkExecutablePath(input.settings.binaryPath, environment).pipe(
        Effect.provideContext(context),
      ),
    ),
  );

  const fail = (reason: ArtifactsRequestErrorReason, cause?: unknown) =>
    new ArtifactsRequestError({ instanceId, reason, ...(cause === undefined ? {} : { cause }) });

  const startProcess = Effect.gen(function* () {
    const executablePath = yield* resolveExecutable;
    const { query: claudeQuery } = yield* Effect.tryPromise({
      try: () => import("@anthropic-ai/claude-agent-sdk"),
      catch: (cause) => fail("request-failed", cause),
    });
    const abortController = yield* Effect.acquireRelease(
      Effect.sync(() => new AbortController()),
      (controller) => Effect.sync(() => controller.abort()),
    );
    const { signal } = abortController;
    const options = buildClaudeCapabilitiesProbeQueryOptions({
      executablePath,
      abortController,
      environment,
      cwd: input.cwd,
      // Strict mode, which this leaves out, also drops the artifacts server.
      managedMcpConfig: true,
      spawnVia:
        platform === "win32"
          ? "launcher-thread"
          : platform === "linux"
            ? LaunchedChild.makeLaunch(spawner)
            : undefined,
    });
    const query = claudeQuery({
      // oxlint-disable-next-line require-yield -- never yields, so no prompt reaches the API
      prompt: (async function* (): AsyncGenerator<SDKUserMessage> {
        if (signal.aborted) return;
        await new Promise<void>((resolve) => {
          signal.addEventListener("abort", () => resolve(), { once: true });
        });
      })(),
      options: {
        ...options,
        // Keeps the user's plugins and other MCP servers from starting in this process.
        settingSources: [],
        // Agent SDK sessions leave artifacts off unless asked.
        env: { ...options.env, CLAUDE_CODE_ARTIFACT: "1" },
      },
    });
    const { account } = yield* Effect.tryPromise({
      try: () => query.initializationResult(),
      catch: (cause) => fail("request-failed", cause),
    });
    if (account.tokenSource === "none") return yield* fail("unavailable");

    const connected = Effect.tryPromise({
      try: () => query.mcpServerStatus(),
      catch: (cause) => fail("request-failed", cause),
    }).pipe(
      Effect.flatMap((servers) => {
        const status = servers.find((server) => server.name === ARTIFACTS_SERVER)?.status;
        return status === undefined || status === "pending" || status === "connected"
          ? Effect.succeed(status === "connected")
          : Effect.fail(fail("unavailable"));
      }),
    );
    while (!(yield* connected)) yield* Effect.sleep("250 millis");
    return query;
  });

  const process = yield* RcRef.make({
    acquire: startProcess.pipe(
      Effect.timeoutOrElse({
        duration: START_TIMEOUT,
        orElse: () => Effect.fail(fail("unavailable")),
      }),
    ),
    idleTimeToLive: IDLE_TIME_TO_LIVE,
  });

  const call = Effect.fn("ClaudeArtifacts.call")(
    function* (tool: string, args: Readonly<Record<string, unknown>>) {
      const query = yield* RcRef.get(process);
      const reply = yield* Effect.tryPromise({
        try: () => callArtifactTool(query, tool, args),
        catch: (cause) =>
          fail(
            cause instanceof Error && /\bnot found\b/i.test(cause.message)
              ? "not-found"
              : "request-failed",
            cause,
          ),
      }).pipe(
        Effect.timeoutOrElse({
          duration: REQUEST_TIMEOUT,
          orElse: () => Effect.fail(fail("request-failed")),
        }),
      );
      const decoded = yield* decodeToolReply(reply).pipe(
        Effect.mapError((cause) => fail("request-failed", cause)),
      );
      return decoded.isError ? yield* fail("request-failed") : decoded;
    },
    // A process that exited or lost its sign-in fails every later call, so the next one restarts it.
    Effect.tapError((error) =>
      error.reason === "not-found" ? Effect.void : RcRef.invalidate(process),
    ),
    Effect.scoped,
  );

  const artifacts: ProviderArtifacts = {
    list: Effect.fn("ClaudeArtifacts.list")(function* ({ query, cursor, limit }) {
      const reply = yield* call("list_artifacts", {
        paged: true,
        limit: limit ?? DEFAULT_PAGE_SIZE,
        ...(query === undefined ? {} : { query }),
        ...(cursor === undefined ? {} : { cursor }),
      });
      return yield* Effect.fromOption(parseArtifactList(reply)).pipe(
        Effect.mapError((cause) => fail("request-failed", cause)),
      );
    }),
    preview: (slug) => call("read_artifact", { slug }).pipe(Effect.map(parseArtifactPreview)),
    read: Effect.fn("ClaudeArtifacts.read")(function* (artifactId) {
      const slug = artifactId;
      const reply = yield* call("read_artifact", { slug }).pipe(
        // Docs refuse to be read here. That is not a failure: they open on claude.ai.
        Effect.catchIf(
          (error) => error.reason === "request-failed",
          (error) =>
            call("get_artifact", { slug }).pipe(
              Effect.filterOrFail(
                (details) => Option.exists(findJsonBlock(details, decodeReadReply), isTyped),
                () => error,
              ),
            ),
        ),
      );
      return yield* Effect.fromOption(parseArtifactContent(reply)).pipe(
        Effect.mapError((cause) => fail("request-failed", cause)),
      );
    }),
  };
  return { ...artifacts, restart: RcRef.invalidate(process) };
});
