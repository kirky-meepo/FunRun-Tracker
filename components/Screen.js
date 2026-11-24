import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, maxContentWidth, maxFormWidth, spacing } from '../lib/theme';

// Screen wrapper: background, scrolling, centered column with 24px padding.
// width 'form' | 'wide'; safeArea edges; footer pinned at the bottom;
// onRefresh/refreshing for pull-to-refresh.
export default function Screen({
  children,
  width = 'form',
  scroll = true,
  safeArea = [],
  footer,
  onRefresh,
  refreshing = false,
  contentStyle,
}) {
  const maxWidth = width === 'wide' ? maxContentWidth : maxFormWidth;
  const column = <View style={[styles.column, { maxWidth }, contentStyle]}>{children}</View>;

  return (
    <SafeAreaView style={styles.page} edges={safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'web' ? undefined : 'padding'}
      >
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            refreshControl={
              onRefresh ? (
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={onRefresh}
                  tintColor={colors.primary}
                  colors={[colors.primary]}
                />
              ) : undefined
            }
          >
            {column}
          </ScrollView>
        ) : (
          <View style={[styles.flex, styles.scrollContent]}>{column}</View>
        )}

        {footer ? (
          <View style={styles.footer}>
            <View style={[styles.footerInner, { maxWidth }]}>{footer}</View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: spacing.xxl,
    paddingBottom: spacing.xxxl,
  },
  column: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: spacing.screen,
    gap: spacing.xl,
  },
  footer: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: spacing.md,
  },
  footerInner: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: spacing.screen,
  },
});
