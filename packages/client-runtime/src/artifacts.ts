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

/** The sign-in to read a thread's artifacts with: its own when it runs on Claude. */
export function threadArtifactSource(
  environments: ReadonlyArray<ArtifactEnvironment>,
  environmentId: EnvironmentId,
  instanceId: ProviderInstanceId | null,
): ArtifactSource | null {
  const sources = artifactSources(environments).filter(
    (source) => source.environmentId === environmentId,
  );
  return sources.find((source) => source.instanceId === instanceId) ?? sources[0] ?? null;
}

// Ids are UUIDs or about 22 characters; a shorter one is a placeholder such as `/artifact/abc`.
const ARTIFACT_LINK = /^https:\/\/claude\.ai\/(?:code\/)?artifact\/([\w-]{16,})(?:[/?#]|$)/;

/** What `artifacts.read` takes for a link to an artifact, or null for any other link. */
export const artifactLinkId = (url: string): string | null => ARTIFACT_LINK.exec(url)?.[1] ?? null;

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

// An artifact has an origin of its own on claude.ai and an opaque one here. Storage throws there,
// and without a base URL a `#section` link would load the app instead of scrolling.
const ARTIFACT_RUNTIME = `<script>(() => {
  for (const name of ["localStorage", "sessionStorage"]) {
    try { window[name]; } catch {
      const items = new Map();
      Object.defineProperty(window, name, { value: {
        getItem: (key) => items.get(String(key)) ?? null,
        setItem: (key, value) => void items.set(String(key), String(value)),
        removeItem: (key) => void items.delete(String(key)),
        clear: () => items.clear(),
        key: (index) => [...items.keys()][index] ?? null,
        get length() { return items.size; },
      } });
    }
  }
  addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
    if (link === null || event.defaultPrevented) return;
    const href = link.getAttribute("href");
    if (href.startsWith("#")) {
      event.preventDefault();
      location.hash = href;
    } else if (/^https?:/i.test(href)) {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
  });
})()</script>`;

function insertInHead(html: string, content: string): string {
  // After the doctype, or the page would render in quirks mode.
  const start = /<head(?:\s[^>]*)?>/i.exec(html) ?? /<!doctype[^>]*>/i.exec(html);
  const at = start === null ? 0 : start.index + start[0].length;
  return html.slice(0, at) + content + html.slice(at);
}

/** An artifact's page, ready for a frame or web view that gives it an opaque origin. */
export const artifactDocument = (html: string): string => insertInHead(html, ARTIFACT_RUNTIME);

export type ArtifactKind =
  | "page"
  | "document"
  | "sheet"
  | "slides"
  | "design"
  | "data"
  | "whiteboard"
  | "widget";

const KIND_BY_TYPE: ReadonlyArray<readonly [RegExp, ArtifactKind]> = [
  [/\bsheets?\b/i, "sheet"],
  [/\bslides?\b/i, "slides"],
  [/\bdesign\b/i, "design"],
  [/\bdata\b/i, "data"],
  [/\bwhiteboard\b/i, "whiteboard"],
  [/\bwidget\b/i, "widget"],
];

/** What to draw for an artifact. Anyone can publish a type, so an unknown one is a document. */
export function artifactKind(typeTitle: string | null): ArtifactKind {
  if (typeTitle === null) return "page";
  return KIND_BY_TYPE.find(([name]) => name.test(typeTitle))?.[1] ?? "document";
}

/** A preview for a web view, which shrinks a page this wide to fit its own width. */
export function artifactPreviewDocument(html: string, width: number): string {
  const page = html.replace(/<meta\b[^>]*\bname=["']?viewport\b[^>]*>/gi, "");
  return insertInHead(page, `<meta name="viewport" content="width=${width}">`);
}
