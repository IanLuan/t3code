import { describe, expect, it } from "vite-plus/test";

import { threadArtifactsFrom } from "./threadArtifacts.ts";

const ONE = "https://claude.ai/artifact/GTvejFyBq5q859KqCv66CE";
const TWO = "https://claude.ai/code/artifact/7d3b7b30-a229-4cde-b065-8646bc541e37";

const tool = (toolName: string, output: unknown, input: unknown = {}) =>
  JSON.stringify({ type: "dynamic_tool", toolName, input, output });
const says = (text: string) => JSON.stringify({ type: "assistant_message", text });

describe("threadArtifactsFrom", () => {
  it("keeps what the thread made or linked, the last touched first", () => {
    expect(
      threadArtifactsFrom([
        tool("mcp__claude-artifacts__publish_files", { url: ONE, title: "Paper mode" }),
        says(`Done: [open it](${ONE}).`),
        says(`See [Plan](${TWO})`),
      ]),
    ).toEqual([
      { id: "7d3b7b30-a229-4cde-b065-8646bc541e37", url: TWO, title: "Plan" },
      { id: "GTvejFyBq5q859KqCv66CE", url: ONE, title: "Paper mode" },
    ]);
  });

  it("leaves out artifacts that were only listed, placeholders and other claude.ai links", () => {
    expect(
      threadArtifactsFrom([
        tool("mcp__claude-artifacts__list_artifacts", { artifacts: [{ url: ONE }] }),
        says("https://claude.ai/artifact/abc and https://claude.ai/settings"),
        "not json",
      ]),
    ).toEqual([]);
  });

  it("names an artifact from the input when the tool's reply has no title", () => {
    expect(
      threadArtifactsFrom([
        tool(
          "mcp__claude-artifacts__publish_version",
          { content: [{ type: "text", text: JSON.stringify({ url: ONE }) }] },
          { title: "Report" },
        ),
        says(ONE),
      ]),
    ).toEqual([{ id: "GTvejFyBq5q859KqCv66CE", url: ONE, title: "Report" }]);
  });
});
