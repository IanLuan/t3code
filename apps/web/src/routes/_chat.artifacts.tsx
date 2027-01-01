import { createFileRoute } from "@tanstack/react-router";

import { ArtifactsPage, type ArtifactsSearch } from "../components/artifacts/ArtifactsPage";

const text = (value: unknown) => (typeof value === "string" && value !== "" ? value : undefined);

export const Route = createFileRoute("/_chat/artifacts")({
  validateSearch: (search: Record<string, unknown>): ArtifactsSearch => {
    const source = text(search["source"]);
    const artifact = text(search["artifact"]);
    const title = text(search["title"]);
    const url = text(search["url"]);
    return {
      ...(source === undefined ? {} : { source }),
      ...(artifact === undefined ? {} : { artifact }),
      ...(title === undefined ? {} : { title }),
      ...(url === undefined ? {} : { url }),
    };
  },
  component: ArtifactsPage,
});
