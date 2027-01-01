import { msg } from "gt-i18n";

export const OPTIONAL_NAVIGATION_ENTRIES = [
  "pullRequests",
  "issues",
  "artifacts",
  "usage",
] as const;

export const NAVIGATION_ENTRY_LABELS = {
  pullRequests: msg("Pull requests"),
  issues: msg({ context: "sidebar link to the list of issues" })`Issues`,
  artifacts: msg({ context: "sidebar link to the list of Claude artifacts" })`Artifacts`,
  usage: msg("Usage"),
};
