import type { ExpoConfig } from "expo/config";

/**
 * This fork's own Android app. It installs beside the official one, and never takes T3 Code's
 * over-the-air updates: those would replace this app's JavaScript with upstream's.
 */
export function withFork(config: ExpoConfig): ExpoConfig {
  if (process.env.T3CODE_FORK_BUILD !== "1") return config;
  const { intentFilters: _officialLinks, ...android } = config.android ?? {};
  return {
    ...config,
    name: "T3 Artefatos",
    scheme: "t3artefatos",
    updates: { enabled: false },
    android: {
      ...android,
      package: "io.github.ianluan.t3artefatos",
      versionCode: Number(process.env.T3CODE_FORK_VERSION_CODE ?? 1),
    },
  };
}
