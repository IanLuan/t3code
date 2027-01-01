import * as WebBrowser from "expo-web-browser";

import { tryOpenExternalUrl } from "../../lib/openExternalUrl";

/**
 * Opens claude.ai in a browser tab over the app, so Back returns here. Google refuses sign-in
 * inside an embedded web view, and the browser already holds the user's session.
 */
export async function openArtifactOnClaude(url: string): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(url, { createTask: false, showTitle: true });
  } catch {
    // No browser on the device supports in-app tabs.
    await tryOpenExternalUrl(url);
  }
}
