// Finish certificate (runners): the signed-in runner's finished result in one
// published race, to print (web) or screenshot (phone). `id` is the event id.
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import BackButton from '../../../components/BackButton';
import Button from '../../../components/Button';
import FadeIn from '../../../components/FadeIn';
import { Download, Medal } from '../../../components/icons';
import Notice from '../../../components/Notice';
import Screen from '../../../components/Screen';
import { ErrorView, LoadingView } from '../../../components/StateViews';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { formatDate, formatDistance } from '../../../lib/format';
import { ordinal } from '../../../lib/records';
import { fetchMyResultRows, formatFinishTime } from '../../../lib/results';
import { colors, radius, sizes, spacing, type } from '../../../lib/theme';
import { useLoader } from '../../../lib/useLoader';

export default function CertificateScreen() {
  const { id } = useLocalSearchParams();
  const { user, profile } = useAuth();
  const load = useCallback(() => fetchMyResultRows(user.id, id), [user.id, id]);
  const { data, error, loading, reload } = useLoader(load);

  // Web printing: everything marked data-noprint (back button, print button)
  // stays off the paper, so only the certificate prints.
  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    const style = document.createElement('style');
    style.textContent = '@media print { [data-noprint] { display: none !important; } }';
    document.head.appendChild(style);
    return () => style.remove();
  }, []);

  const result = data ? data[0] : null;

  return (
    <Screen safeArea={['top']}>
      <View dataSet={{ noprint: 'true' }} style={styles.back}>
        <BackButton fallback={`/results/${id}`} />
      </View>

      {loading ? <LoadingView /> : null}
      {!loading && !data ? <ErrorView message={friendlyError(error)} onRetry={reload} /> : null}
      {data && !result ? <Notice type="info" message="No finished result for you in this race." /> : null}

      {result ? (
        <FadeIn style={styles.stack}>
          <View style={styles.certificate}>
            <Medal size={sizes.icon * 2} color={colors.primary} />
            <Text style={styles.heading}>Certificate of completion</Text>
            <Text style={styles.small}>This certifies that</Text>
            <Text style={styles.name}>{result.runner_name || profile?.full_name || 'Runner'}</Text>
            <Text style={styles.small}>finished</Text>
            <Text style={styles.event}>{result.event_name}</Text>
            <Text style={styles.small}>on {formatDate(result.start_at)}</Text>

            <View style={styles.stats}>
              <View style={styles.stat}>
                <Text style={styles.statValue}>
                  {result.category_name} · {formatDistance(result.distance_km)}
                </Text>
                <Text style={styles.statLabel}>Category</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{formatFinishTime(result.finish_time)}</Text>
                <Text style={styles.statLabel}>Finish time</Text>
              </View>
              <View style={styles.stat}>
                <Text style={styles.statValue}>{ordinal(result.rank)}</Text>
                <Text style={styles.statLabel}>Place</Text>
              </View>
            </View>
          </View>

          <View dataSet={{ noprint: 'true' }} style={styles.actions}>
            {Platform.OS === 'web' ? (
              <Button title="Print or save as PDF" icon={Download} onPress={() => window.print()} />
            ) : (
              <Text style={styles.hint}>Take a screenshot to share it.</Text>
            )}
          </View>
        </FadeIn>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: {
    alignSelf: 'flex-start',
  },
  stack: {
    gap: spacing.xl,
  },
  certificate: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.xxl,
    borderRadius: radius.xl,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  heading: {
    ...type.overline,
    color: colors.primaryStrong,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  small: {
    ...type.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  name: {
    ...type.display,
    fontSize: 34,
    lineHeight: 40,
    color: colors.text,
    textAlign: 'center',
  },
  event: {
    ...type.title,
    color: colors.text,
    textAlign: 'center',
  },
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.xl,
    marginTop: spacing.xl,
    paddingTop: spacing.xl,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    alignSelf: 'stretch',
  },
  stat: {
    alignItems: 'center',
    gap: 2,
  },
  statValue: {
    ...type.heading,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    ...type.caption,
    color: colors.textSecondary,
  },
  actions: {
    alignItems: 'stretch',
  },
  hint: {
    ...type.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
