// Loading, error, and empty states for screens that load data from the network.
import { CloudOff, Leaf, RefreshCw } from './icons';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { colors, spacing, type } from '../lib/theme';
import Button from './Button';
import FadeIn from './FadeIn';
import Logo from './Logo';

// Startup splash: logo tile and spinner (no text while fonts load).
export function SplashView() {
  return (
    <View style={[styles.center, styles.fullScreen]}>
      <FadeIn style={styles.inner}>
        <Logo showName={false} />
        <ActivityIndicator color={colors.primary} />
      </FadeIn>
    </View>
  );
}

export function LoadingView({ text }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={colors.primary} />
      {text ? <Text style={styles.muted}>{text}</Text> : null}
    </View>
  );
}

export function ErrorView({ message, onRetry, secondaryLabel, onSecondary, fullScreen = false }) {
  return (
    <View style={[styles.center, fullScreen && styles.fullScreen]}>
      <FadeIn style={styles.inner}>
        <View style={styles.iconCircle}>
          <CloudOff size={28} color={colors.textSecondary} />
        </View>
        <Text style={styles.title}>Something went wrong</Text>
        {message ? <Text style={styles.muted}>{message}</Text> : null}
        {onRetry ? <Button title="Try again" icon={RefreshCw} onPress={onRetry} /> : null}
        {onSecondary ? <Button title={secondaryLabel} variant="ghost" onPress={onSecondary} /> : null}
      </FadeIn>
    </View>
  );
}

// `icon` is an icon from components/icons.js.
export function EmptyView({ icon: Icon = Leaf, title, message, children }) {
  return (
    <View style={styles.center}>
      <FadeIn style={styles.inner}>
        <View style={[styles.iconCircle, styles.iconCircleBrand]}>
          <Icon size={28} color={colors.primary} />
        </View>
        {title ? <Text style={styles.title}>{title}</Text> : null}
        {message ? <Text style={styles.muted}>{message}</Text> : null}
        {children}
      </FadeIn>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.screen,
    gap: spacing.md,
  },
  fullScreen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  inner: {
    alignItems: 'center',
    gap: spacing.md,
    maxWidth: 360,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconCircleBrand: {
    backgroundColor: colors.primarySoft,
  },
  title: {
    ...type.heading,
    color: colors.text,
    textAlign: 'center',
  },
  muted: {
    ...type.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
