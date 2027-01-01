import { msg } from "gt-react-native";

import type { AndroidWorkspaceNavigationTab } from "./android-workspace-tabs";
import { isSharedSlotTab } from "./navigation-tab-order";

/** The bar's last item. It opens a menu instead of a page. */
export const MORE_TAB = "more";
export const MORE_TAB_TITLE = msg({
  context: "navigation tab, opens a menu with the remaining sections",
})`More`;
export type CompactNavigationTab = AndroidWorkspaceNavigationTab | typeof MORE_TAB;

const inMoreMenu = (tab: AndroidWorkspaceNavigationTab) =>
  tab === "settings" || isSharedSlotTab(tab);

/** The bar item that stands for a tab: More, for the ones its menu lists. */
export function compactNavigationTab(tab: AndroidWorkspaceNavigationTab): CompactNavigationTab {
  return inMoreMenu(tab) ? MORE_TAB : tab;
}

export function compactNavigationTabs(
  tabs: readonly AndroidWorkspaceNavigationTab[],
): readonly CompactNavigationTab[] {
  return [...tabs.filter((tab) => !inMoreMenu(tab)), MORE_TAB];
}
