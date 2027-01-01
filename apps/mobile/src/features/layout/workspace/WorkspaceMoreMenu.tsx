import { useGT } from "gt-react-native";
import { useState } from "react";
import { View } from "react-native";

import { MenuPopup } from "../../../components/ui/MenuPopup";
import { useAndroidControlSizing } from "../../../components/ui/useAndroidControlSizing";
import type { AndroidWorkspaceNavigationTab } from "./android-workspace-tabs";
import { NAVIGATION_TAB_ICONS } from "./navigation-tabs";
import { useSelectWorkspaceTab } from "./useSelectWorkspaceTab";

/** Settings, issues and pull requests, in a menu that rises from the bar's last item. */
export function WorkspaceMoreMenu(props: {
  readonly tabCount: number;
  readonly selected: AndroidWorkspaceNavigationTab;
  readonly onSelect?: (() => void) | undefined;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const selectTab = useSelectWorkspaceTab();
  const { menuWidth } = useAndroidControlSizing();
  const [anchor, setAnchor] = useState<{ width: number; height: number } | null>(null);
  const items = [
    { id: "settings", title: gt`Settings`, image: "gearshape" },
    {
      id: "issues",
      title: gt({ context: "screen title, list of issues" })`Issues`,
      image: NAVIGATION_TAB_ICONS.issues,
    },
    { id: "pullRequests", title: gt`Pull requests`, image: NAVIGATION_TAB_ICONS.pullRequests },
  ] as const;
  return (
    <View
      pointerEvents="box-none"
      collapsable={false}
      className="absolute bottom-0 right-0 top-0"
      style={{ width: `${100 / props.tabCount}%` }}
      onLayout={({ nativeEvent }) => setAnchor(nativeEvent.layout)}
    >
      {anchor === null ? null : (
        <MenuPopup
          anchor={{ x: 0, y: 0, width: anchor.width, height: anchor.height }}
          menuWidth={menuWidth}
          actions={items.map((item) => ({
            ...item,
            state: item.id === props.selected ? "on" : "off",
          }))}
          parent={null}
          onPress={(action) => {
            props.onClose();
            const item = items.find((candidate) => candidate.id === action.id);
            if (!item) return;
            selectTab(item.id);
            props.onSelect?.();
          }}
          onBack={props.onClose}
          onClose={props.onClose}
        />
      )}
    </View>
  );
}
