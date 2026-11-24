// Custom tab bars: BottomTabBar (phones, sliding pill) and SideTabBar
// (248px sidebar from 768px). Expo Router passes state, descriptors, emitter,
// and navigateToTab (no navigation object).
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { nativeDriver } from '../lib/animation';
import { colors, motion, radius, sizes, spacing, type } from '../lib/theme';
import Logo from './Logo';

const PILL_WIDTH = 56;
const PILL_HEIGHT = 32;

// Emits tabPress (cancelable), then switches tabs, like the built-in bar.
function pressTab({ emitter, navigateToTab }, route, focused) {
  const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
  if (!focused && !event.defaultPrevented) {
    navigateToTab(route.key);
  }
}

export function BottomTabBar(props) {
  const { state, descriptors } = props;
  const insets = useSafeAreaInsets();
  const [barWidth, setBarWidth] = useState(0);
  const position = useRef(new Animated.Value(state.index)).current;

  useEffect(() => {
    Animated.timing(position, {
      toValue: state.index,
      duration: motion.tab,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeDriver,
    }).start();
  }, [position, state.index]);

  const tabWidth = barWidth / state.routes.length;
  const pillX = Animated.multiply(position, tabWidth);

  return (
    <View
      style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}
      onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
    >
      {barWidth > 0 ? (
        <Animated.View
          style={[
            styles.pill,
            { left: (tabWidth - PILL_WIDTH) / 2, transform: [{ translateX: pillX }] },
          ]}
        />
      ) : null}

      {state.routes.map((route, index) => (
        <BottomTab
          key={route.key}
          options={descriptors[route.key].options}
          focused={state.index === index}
          onPress={() => pressTab(props, route, state.index === index)}
        />
      ))}
    </View>
  );
}

function BottomTab({ options, focused, onPress }) {
  const color = focused ? colors.primaryStrong : colors.textSecondary;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={options.title}
      style={styles.bottomTab}
    >
      <View style={styles.iconArea}>
        {options.tabBarIcon?.({ focused, color, size: sizes.iconSmall + 2 })}
      </View>
      <Text style={[styles.bottomLabel, { color }]} numberOfLines={1}>
        {options.tabBarLabel ?? options.title}
      </Text>
    </Pressable>
  );
}

export function SideTabBar(props) {
  const { state, descriptors } = props;
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.sideBar, { paddingTop: insets.top + spacing.xxl }]}>
      <View style={styles.sideLogo}>
        <Logo size="small" />
      </View>
      {state.routes.map((route, index) => (
        <SideTab
          key={route.key}
          options={descriptors[route.key].options}
          focused={state.index === index}
          onPress={() => pressTab(props, route, state.index === index)}
        />
      ))}
    </View>
  );
}

function SideTab({ options, focused, onPress }) {
  const color = focused ? colors.primaryStrong : colors.textSecondary;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={options.title}
      // `hovered` is only reported in the browser.
      style={({ hovered, pressed }) => [
        styles.sideTab,
        focused ? styles.sideTabActive : (hovered || pressed) && styles.sideTabHover,
      ]}
    >
      {options.tabBarIcon?.({ focused, color, size: sizes.iconSmall + 2 })}
      <Text style={[styles.sideLabel, { color }]} numberOfLines={1}>
        {options.title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bottomBar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  pill: {
    position: 'absolute',
    top: spacing.sm,
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  bottomTab: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  iconArea: {
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomLabel: {
    ...type.small,
  },
  sideBar: {
    width: sizes.sidebar,
    backgroundColor: colors.surface,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
  },
  sideLogo: {
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.xxl,
  },
  sideTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    height: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  sideTabActive: {
    backgroundColor: colors.primarySoft,
  },
  sideTabHover: {
    backgroundColor: colors.subtle,
  },
  sideLabel: {
    ...type.bodyStrong,
  },
});
