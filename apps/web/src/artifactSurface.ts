import type { ThreadArtifact } from "@t3tools/contracts/artifacts";

/** A Claude artifact as a right panel tab, read through the thread's environment. */
export type ArtifactSurface = {
  id: `artifact:${string}`;
  kind: "artifact";
  artifactId: string;
  url: string;
  title: string | null;
};

/** One tab per artifact, so opening it again focuses it. */
export function artifactSurface(artifact: ThreadArtifact): ArtifactSurface {
  return {
    id: `artifact:${artifact.id}`,
    kind: "artifact",
    artifactId: artifact.id,
    url: artifact.url,
    title: artifact.title,
  };
}

/** A saved artifact surface, or null when its fields are not usable. */
export function decodeArtifactSurface(surface: object): ArtifactSurface | null {
  const { artifactId, url, title } = surface as Record<string, unknown>;
  if (typeof artifactId !== "string" || artifactId === "" || !isArtifactUrl(url)) return null;
  return artifactSurface({
    id: artifactId,
    url,
    title: typeof title === "string" && title !== "" ? title : null,
  });
}

/** Whether a link taken from an address or from storage may be opened as the artifact's own. */
export const isArtifactUrl = (url: unknown): url is string =>
  typeof url === "string" && url.startsWith("https://claude.ai/");
