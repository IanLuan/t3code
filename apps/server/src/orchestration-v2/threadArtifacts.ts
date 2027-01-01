import type { ThreadArtifact } from "@t3tools/contracts/artifacts";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import type * as SqlClient from "effect/sql/SqlClient";

// Listing or reading artifacts names ones the thread has nothing to do with, so only tools that
// make or change one count.
const WRITES_ARTIFACT =
  /^(?:Artifact|mcp__claude-artifacts__(?:publish_files|publish_version|edit_version|create_from_type)|mcp__\w*Claude_Docs__(?:batch|create|update))$/;
// Ids are UUIDs or about 22 characters; a shorter one is a placeholder such as `/artifact/abc`.
const ARTIFACT_LINK = /https:\/\/claude\.ai\/(?:code\/)?artifact\/([\w-]{16,})/g;
const LABEL_BEFORE_LINK = /\[([^\][\n]{1,200})\]\(<?$/;

const Row = Schema.Struct({
  type: Schema.String,
  text: Schema.optional(Schema.NullOr(Schema.String)),
  toolName: Schema.optional(Schema.NullOr(Schema.String)),
  input: Schema.optional(Schema.Unknown),
  output: Schema.optional(Schema.Unknown),
});
type Row = typeof Row.Type;
const decodeRow = Schema.decodeUnknownOption(Schema.fromJsonString(Row));

const titleOf = (value: unknown): string | null => {
  const title =
    typeof value === "object" && value !== null && "title" in value ? value.title : undefined;
  return typeof title === "string" && title.trim() !== "" ? title.trim() : null;
};

function linksIn(row: Row): ReadonlyArray<ThreadArtifact> {
  if (row.type === "dynamic_tool") {
    if (!WRITES_ARTIFACT.test(row.toolName ?? "")) return [];
    const title = titleOf(row.output) ?? titleOf(row.input);
    const link = JSON.stringify(row.output ?? null)
      .matchAll(ARTIFACT_LINK)
      .next().value;
    return link === undefined ? [] : [{ id: link[1]!, url: link[0], title }];
  }
  const text = row.text ?? "";
  return Array.from(text.matchAll(ARTIFACT_LINK), (link) => {
    const label = LABEL_BEFORE_LINK.exec(
      text.slice(Math.max(0, link.index - 210), link.index),
    )?.[1];
    return {
      id: link[1]!,
      url: link[0],
      title: label === undefined || label.includes("claude.ai/") ? null : label.trim() || null,
    };
  });
}

/** Artifacts in a thread's items, given oldest first. The one touched last comes first. */
export function threadArtifactsFrom(
  payloads: ReadonlyArray<string>,
): ReadonlyArray<ThreadArtifact> {
  const found = new Map<string, ThreadArtifact & { readonly named: boolean }>();
  for (const payload of payloads) {
    const row = Option.getOrNull(decodeRow(payload));
    if (row === null) continue;
    for (const artifact of linksIn(row)) {
      const earlier = found.get(artifact.id);
      // A link's text can be anything, so it never replaces the title a tool gave.
      const named = row.type === "dynamic_tool" && artifact.title !== null;
      const title = named || !earlier?.named ? (artifact.title ?? earlier?.title) : earlier.title;
      found.delete(artifact.id);
      found.set(artifact.id, {
        ...artifact,
        title: title ?? null,
        named: named || earlier?.named === true,
      });
    }
  }
  return [...found.values()].toReversed().map(({ id, url, title }) => ({ id, url, title }));
}

export const readThreadArtifacts = Effect.fn("readThreadArtifacts")(function* (
  sql: SqlClient.SqlClient,
  threadId: ThreadId,
) {
  const rows = yield* sql<{ readonly payload: string }>`
    SELECT payload_json AS payload
    FROM orchestration_v2_projection_turn_items
    WHERE thread_id = ${threadId}
      AND type IN ('user_message', 'assistant_message', 'dynamic_tool')
      AND instr(payload_json, 'https://claude.ai/') > 0
    ORDER BY ordinal, turn_item_id
  `;
  return threadArtifactsFrom(rows.map((row) => row.payload));
});
