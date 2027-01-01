import { describe, expect, it } from "vite-plus/test";

import { compactNavigationTab, compactNavigationTabs } from "./more-tab";
import { NAVIGATION_TAB_ORDER, visibleNavigationTabs } from "./navigation-tab-order";

describe("Android navigation bar", () => {
  it("ends in More, which stands for settings, issues and pull requests", () => {
    for (const hidden of [["issues"], ["pullRequests"]]) {
      const tabs = [...visibleNavigationTabs(undefined, hidden), "settings" as const];
      expect(compactNavigationTabs(tabs)).toEqual(["threads", "artifacts", "usage", "more"]);
    }
    expect([...NAVIGATION_TAB_ORDER, "settings" as const].map(compactNavigationTab)).toEqual([
      "threads",
      "artifacts",
      "more",
      "more",
      "usage",
      "more",
    ]);
  });
});
