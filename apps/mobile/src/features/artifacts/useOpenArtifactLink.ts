import { useNavigation } from "@react-navigation/native";
import { artifactLinkId, threadArtifactSource } from "@t3tools/client-runtime/artifacts";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";

import { appAtomRegistry } from "../../state/atom-registry";
import { environmentPresentations } from "../../state/presentation";
import { serverEnvironment } from "../../state/server";
import { openArtifactOnClaude } from "./openArtifactOnClaude";

/**
 * Opens a link to a Claude artifact without leaving for the Claude app, which Android gives every
 * claude.ai link to. Returns false for any other link.
 */
export function useOpenArtifactLink(from: {
  readonly environmentId: EnvironmentId | null;
  readonly threadId: ThreadId | null;
  readonly instanceId: ProviderInstanceId | null;
}) {
  const navigation = useNavigation();
  return (url: string): boolean => {
    const artifactId = artifactLinkId(url);
    if (artifactId === null) return false;
    const { environmentId, threadId, instanceId } = from;
    // Read at press time so a connection change does not hand every link a new handler.
    const presentation =
      environmentId &&
      appAtomRegistry.get(environmentPresentations.presentationsAtom).get(environmentId);
    const source =
      environmentId && presentation
        ? threadArtifactSource(
            [
              {
                ...presentation,
                environmentId,
                label: presentation.entry.target.label,
                providers: appAtomRegistry.get(serverEnvironment.providersValueAtom(environmentId)),
              },
            ],
            environmentId,
            instanceId,
          )
        : null;
    if (source === null) {
      void openArtifactOnClaude(url);
      return true;
    }
    navigation.navigate("Artifact", {
      environmentId: source.environmentId,
      instanceId: source.instanceId,
      artifactId,
      url,
      title: null,
      fromLink: { threadId },
    });
    return true;
  };
}
