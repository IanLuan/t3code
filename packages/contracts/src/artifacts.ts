import * as Schema from "effect/Schema";

import { IsoDateTime, ThreadId, TrimmedNonEmptyString } from "./baseSchemas.ts";
import { ProviderInstanceId } from "./providerInstance.ts";

const ARTIFACTS_MAX_PAGE_SIZE = 100;

export const ArtifactSummary = Schema.Struct({
  id: TrimmedNonEmptyString,
  title: Schema.String,
  /** Opens the artifact on claude.ai, where the viewer's own sign-in applies. */
  url: TrimmedNonEmptyString,
  ownership: Schema.Literals(["mine", "shared"]),
  /** What it was made from, such as `Docs` or `Sheets`. Null for an ordinary web page. */
  typeTitle: Schema.NullOr(Schema.String),
  pinned: Schema.Boolean,
  updatedAt: Schema.NullOr(IsoDateTime),
});
export type ArtifactSummary = typeof ArtifactSummary.Type;

export const ArtifactsListInput = Schema.Struct({
  instanceId: ProviderInstanceId,
  query: Schema.optional(TrimmedNonEmptyString),
  cursor: Schema.optional(TrimmedNonEmptyString),
  limit: Schema.optional(
    Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: ARTIFACTS_MAX_PAGE_SIZE })),
  ),
});
export type ArtifactsListInput = typeof ArtifactsListInput.Type;

export const ArtifactsListResult = Schema.Struct({
  artifacts: Schema.Array(ArtifactSummary),
  /** Pass back with the same query for the next page. Null on the last one. */
  nextCursor: Schema.NullOr(Schema.String),
});
export type ArtifactsListResult = typeof ArtifactsListResult.Type;

export const ThreadArtifact = Schema.Struct({
  /** What its link names it by, which `artifacts.read` takes too. */
  id: TrimmedNonEmptyString,
  url: TrimmedNonEmptyString,
  /** Null when nothing in the thread named it. */
  title: Schema.NullOr(Schema.String),
});
export type ThreadArtifact = typeof ThreadArtifact.Type;

export const ThreadArtifactsInput = Schema.Struct({ threadId: ThreadId });
export const ThreadArtifactsResult = Schema.Struct({ artifacts: Schema.Array(ThreadArtifact) });

export class ThreadArtifactsError extends Schema.TaggedError<ThreadArtifactsError>()(
  "ThreadArtifactsError",
  { cause: Schema.optional(Schema.Defect()) },
) {
  override get message(): string {
    return "Could not read this thread's artifacts.";
  }
}

export const ArtifactsReadInput = Schema.Struct({
  instanceId: ProviderInstanceId,
  artifactId: TrimmedNonEmptyString,
});
export type ArtifactsReadInput = typeof ArtifactsReadInput.Type;

export const ArtifactContent = Schema.Union([
  /** Untrusted: others may have written it. Render only in a sandbox with an opaque origin. */
  Schema.Struct({ kind: Schema.Literal("html"), html: Schema.String }),
  /** Only works on claude.ai: a Doc or other typed artifact, or a page with files, data or connectors. */
  Schema.Struct({ kind: Schema.Literal("external") }),
]);
export type ArtifactContent = typeof ArtifactContent.Type;

export const ArtifactPreview = Schema.Struct({
  /** The page without its scripts, to draw small. Null when there is nothing to draw. */
  html: Schema.NullOr(Schema.String),
});
export type ArtifactPreview = typeof ArtifactPreview.Type;

export const ArtifactsRequestErrorReason = Schema.Literals([
  "unsupported",
  "unavailable",
  "not-found",
  "request-failed",
]);
export type ArtifactsRequestErrorReason = typeof ArtifactsRequestErrorReason.Type;

export class ArtifactsRequestError extends Schema.TaggedError<ArtifactsRequestError>()(
  "ArtifactsRequestError",
  {
    instanceId: ProviderInstanceId,
    reason: ArtifactsRequestErrorReason,
    cause: Schema.optional(Schema.Defect()),
  },
) {
  override get message(): string {
    switch (this.reason) {
      case "unsupported":
        return "This provider has no artifacts.";
      case "unavailable":
        return "Claude artifacts are not available. Sign in to Claude Code with a claude.ai account and update it.";
      case "not-found":
        return "This artifact was deleted or is no longer shared with you.";
      case "request-failed":
        return "Claude could not load artifacts. Try again.";
    }
  }
}
