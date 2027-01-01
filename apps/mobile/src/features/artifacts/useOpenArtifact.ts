import { StackActions, useNavigation } from "@react-navigation/native";
import type { ArtifactSource } from "@t3tools/client-runtime/artifacts";
import { useGT } from "gt-react-native";
import { useRef, useState } from "react";

import { artifactEnvironment } from "../../state/artifacts";
import { useAtomQueryRunner } from "../../state/use-atom-query-runner";
import { openArtifactOnClaude } from "./openArtifactOnClaude";

/** Opens an artifact in the app, or on claude.ai when it only works there. */
export function useOpenArtifact(
  source: ArtifactSource | null,
  /** Takes the place of the sheet it was opened from. */
  options: { readonly replace?: boolean } = {},
) {
  const gt = useGT();
  const navigation = useNavigation();
  const read = useAtomQueryRunner(artifactEnvironment.read, { reportFailure: false });
  const [openingId, setOpeningId] = useState<string | null>(null);
  const latest = useRef<string | null>(null);
  const open = async (artifact: {
    readonly id: string;
    readonly url: string;
    readonly title: string | null;
    readonly typeTitle?: string | null;
  }) => {
    latest.current = artifact.id;
    if (source === null || artifact.typeTitle) {
      setOpeningId(null);
      await openArtifactOnClaude(artifact.url);
      return;
    }
    const { environmentId, instanceId } = source;
    setOpeningId(artifact.id);
    const result = await read({ environmentId, input: { instanceId, artifactId: artifact.id } });
    // Another row was tapped while this one loaded.
    if (latest.current !== artifact.id) return;
    setOpeningId(null);
    if (result._tag !== "Success" || result.value.kind !== "html") {
      await openArtifactOnClaude(artifact.url);
      return;
    }
    const params = {
      environmentId,
      instanceId,
      artifactId: artifact.id,
      title: artifact.title?.trim() || gt`Untitled`,
      url: artifact.url,
    };
    if (options.replace) navigation.dispatch(StackActions.replace("Artifact", params));
    else navigation.navigate("Artifact", params);
  };
  return { open, openingId };
}
