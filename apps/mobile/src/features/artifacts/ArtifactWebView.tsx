import { artifactDocument } from "@t3tools/client-runtime/artifacts";
import { useState } from "react";
import { View } from "react-native";
import { WebView } from "react-native-webview";

import { AppActivityIndicator } from "../../components/ui/AppActivityIndicator";
import { tryOpenWebLink } from "../../lib/openExternalUrl";
import { webViewDecelerationRate } from "../../lib/webViewDecelerationRate";

const isDocument = (url: string) => /^(?:about:|data:)/i.test(url);

/**
 * Runs a page somebody may have shared, so it gets nothing of the app: no base URL (its origin is
 * opaque), no message bridge, no files, and its links leave for the browser.
 */
export function ArtifactWebView(props: { readonly html: string; readonly title: string }) {
  const [loaded, setLoaded] = useState(false);
  const [generation, setGeneration] = useState(0);
  const restart = () => setGeneration((value) => Math.min(value + 1, 1));
  return (
    <View className="flex-1 bg-screen">
      <WebView<object>
        key={generation}
        source={{ html: artifactDocument(props.html) }}
        accessibilityLabel={props.title}
        style={{ flex: 1, backgroundColor: "transparent" }}
        originWhitelist={["*"]}
        allowFileAccess={false}
        allowsInlineMediaPlayback
        decelerationRate={webViewDecelerationRate}
        onShouldStartLoadWithRequest={(request) => {
          if (request.isTopFrame === false || isDocument(request.url)) return true;
          void tryOpenWebLink(request.url);
          return false;
        }}
        onOpenWindow={(event) => void tryOpenWebLink(event.nativeEvent.targetUrl)}
        onLoadEnd={() => setLoaded(true)}
        onContentProcessDidTerminate={restart}
        onRenderProcessGone={restart}
      />
      {loaded ? null : (
        <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
          <AppActivityIndicator />
        </View>
      )}
    </View>
  );
}
