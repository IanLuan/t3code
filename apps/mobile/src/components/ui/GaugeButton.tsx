import { Platform, Pressable, View } from "react-native";
import { Circle, Svg } from "react-native-svg";

import type { AppBarAction, AppBarGauge } from "./AppBar.types";
import { AppText } from "./AppText";
import { useAndroidControlSizing } from "./useAndroidControlSizing";
import { useControlTheme } from "./useControlTheme";

const STROKE = 3;

/** An app bar action that shows a level: a ring filled to the percent written inside it. */
export function GaugeButton(
  props: Pick<AppBarAction, "accessibilityLabel" | "onPress"> & { readonly gauge: AppBarGauge },
) {
  const { scale, buttonSize } = useAndroidControlSizing();
  const { colors } = useControlTheme();
  const { percent, tone } = props.gauge;
  const size = Math.round(32 * scale);
  const radius = (size - STROKE) / 2;
  const length = 2 * Math.PI * radius;
  const center = { cx: size / 2, cy: size / 2, r: radius, strokeWidth: STROKE, fill: "none" };
  const target = Platform.OS === "android" ? buttonSize : 36;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel}
      onPress={props.onPress}
      android_ripple={{
        borderless: true,
        radius: target / 2,
        color: colors["--color-subtle-strong"],
      }}
      className="items-center justify-center ios:active:opacity-60"
      style={{ width: target, height: target }}
    >
      <Svg width={size} height={size} accessible={false}>
        <Circle {...center} stroke={colors["--color-subtle-strong"]} />
        {percent > 0 ? (
          <Circle
            {...center}
            stroke={
              tone === "danger"
                ? "#ef4444"
                : tone === "warning"
                  ? "#f59e0b"
                  : colors["--color-primary"]
            }
            strokeDasharray={[(length * Math.min(100, percent)) / 100, length]}
            strokeLinecap="round"
            // From twelve o'clock.
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
        <AppText
          allowFontScaling={false}
          className="font-t3-bold tabular-nums text-header-foreground"
          style={{ fontSize: (percent >= 100 ? 10 : 12) * scale, lineHeight: 15 * scale }}
        >
          {percent}
        </AppText>
      </View>
    </Pressable>
  );
}
