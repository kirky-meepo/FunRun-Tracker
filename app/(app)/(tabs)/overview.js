// Overview tab (organizer home): totals, items that need attention, upcoming
// races, and the latest registrations across the organizer's events.
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import DateBlock from '../../../components/DateBlock';
import FadeIn from '../../../components/FadeIn';
import {
  CalendarDays,
  ChevronRight,
  CircleCheck,
  Info,
  Pencil,
  Plus,
  ScanLine,
  Timer,
  TriangleAlert,
  UserPlus,
  Wallet,
} from '../../../components/icons';
import Notice from '../../../components/Notice';
import PageHeader from '../../../components/PageHeader';
import { initials } from '../../../components/ParticipantRow';
import Screen from '../../../components/Screen';
import SlotsBar from '../../../components/SlotsBar';
import { EmptyView, ErrorView, LoadingView } from '../../../components/StateViews';
import StatTile from '../../../components/StatTile';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { formatDate, formatPeso, plural, timeAgo } from '../../../lib/format';
import { fetchOrganizerOverview } from '../../../lib/overview';
import { eventBadge, registrationBadges } from '../../../lib/status';
import { colors, radius, sizes, spacing, type } from '../../../lib/theme';
import { useLoader } from '../../../lib/useLoader';

const LEVELS = {
  danger: { Icon: TriangleAlert, color: colors.danger, background: colors.dangerSoft },
  warning: { Icon: Wallet, color: colors.warning, background: colors.warningSoft },
  info: { Icon: Info, color: colors.info, background: colors.infoSoft },
  neutral: { Icon: Pencil, color: colors.textSecondary, background: colors.subtle },
};

function RowButton({ onPress, label, children }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ hovered, pressed }) => [styles.row, (hovered || pressed) && styles.rowHover]}
    >
      {children}
      <ChevronRight size={sizes.iconSmall} color={colors.textTertiary} />
    </Pressable>
  );
}

function AttentionRow({ item, onPress }) {
  const look = LEVELS[item.level];
  const { Icon } = look;
  return (
    <RowButton onPress={onPress} label={`${item.text}, ${item.event.name}`}>
      <View style={[styles.iconTile, { backgroundColor: look.background }]}>
        <Icon size={sizes.iconSmall} color={look.color} />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{item.text}</Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {item.event.name}
        </Text>
      </View>
      <Text style={styles.rowAction}>{item.action}</Text>
    </RowButton>
  );
}

function UpcomingRow({ item, onPress }) {
  const { event } = item;
  const badge = eventBadge(event.status);
  return (
    <RowButton onPress={onPress} label={event.name}>
      <DateBlock iso={event.start_at} size={48} />
      <View style={styles.rowText}>
        <View style={styles.titleLine}>
          <Text style={[styles.rowTitle, styles.flexShrink]} numberOfLines={1}>
            {event.name}
          </Text>
          <Badge label={badge.label} tone={badge.tone} />
        </View>
        <SlotsBar slotsLeft={item.slotLimit - item.registered} slotLimit={item.slotLimit} showText={false} />
        <Text style={styles.rowMeta}>
          {item.registered} of {plural(item.slotLimit, 'slot')} · {formatPeso(item.collected)} collected
          {item.unpaid > 0 ? ` · ${item.unpaid} unpaid` : ''}
        </Text>
      </View>
    </RowButton>
  );
}

function RecentRow({ registration, onPress }) {
  const name = registration.runner?.full_name || 'Runner';
  const badge = registrationBadges(registration, registration.event)[0];
  return (
    <RowButton onPress={onPress} label={`${name}, ${registration.event?.name}`}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initials(name)}</Text>
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {registration.category?.name} · {registration.event?.name} · {timeAgo(registration.created_at)}
        </Text>
      </View>
      <Badge label={badge.label} tone={badge.tone} style={styles.badge} />
    </RowButton>
  );
}

export default function OverviewScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const load = useCallback(() => fetchOrganizerOverview(user.id), [user.id]);
  const { data, error, loading, refreshing, refresh, reload } = useLoader(load);
  const firstName = (profile?.full_name || '').trim().split(' ')[0];

  const newEventButton = <Button title="New event" icon={Plus} onPress={() => router.push('/manage/new')} />;

  return (
    <Screen safeArea={['top']} width="wide" onRefresh={refresh} refreshing={refreshing}>
      <PageHeader
        title="Overview"
        subtitle={`${firstName ? `Hi, ${firstName}. ` : ''}Here is how your events are doing today, ${formatDate(new Date().toISOString())}.`}
        action={newEventButton}
      />

      {loading ? <LoadingView /> : null}
      {!loading && error && !data ? <ErrorView message={friendlyError(error)} onRetry={reload} /> : null}
      {error && data ? <Notice type="error" message={friendlyError(error)} /> : null}

      {data && data.eventCount === 0 ? (
        <EmptyView
          icon={CalendarDays}
          title="No events yet"
          message="Create your first fun run. Totals, payments, and registrations will show up here."
        >
          {newEventButton}
        </EmptyView>
      ) : null}

      {data && data.eventCount > 0 ? (
        <>
          <FadeIn style={styles.stats}>
            <StatTile
              label="Upcoming races"
              value={data.stats.upcomingRaces}
              sub={data.stats.drafts ? `+ ${plural(data.stats.drafts, 'draft')}` : 'No drafts'}
            />
            <StatTile
              label="Registered"
              value={data.stats.registered}
              sub={`of ${plural(data.stats.slotLimit, 'slot')} in upcoming races`}
            />
            <StatTile
              label="Collected"
              value={formatPeso(data.stats.collected)}
              sub={
                data.stats.unpaidCount
                  ? `${formatPeso(data.stats.pendingAmount)} unpaid (${data.stats.unpaidCount})`
                  : 'Nothing unpaid'
              }
            />
            <StatTile
              label="Kits claimed"
              value={data.stats.kitsClaimed}
              sub={`of ${data.stats.kitsToClaim} ready to claim`}
            />
          </FadeIn>

          <View style={styles.columns}>
            <View style={styles.mainColumn}>
              <FadeIn delay={60}>
                <Card title="Needs attention">
                  {data.attention.length === 0 ? (
                    <View style={styles.allGood}>
                      <CircleCheck size={sizes.iconSmall} color={colors.primary} />
                      <Text style={styles.rowMeta}>All caught up. Nothing needs your attention right now.</Text>
                    </View>
                  ) : (
                    <View>
                      {data.attention.map((item) => (
                        <AttentionRow key={item.key} item={item} onPress={() => router.push(item.href)} />
                      ))}
                    </View>
                  )}
                </Card>
              </FadeIn>

              <FadeIn delay={120}>
                <Card title="Upcoming races">
                  {data.upcoming.length === 0 ? (
                    <Text style={styles.rowMeta}>No upcoming races. Publish an event so runners can register.</Text>
                  ) : (
                    <View>
                      {data.upcoming.map((item) => (
                        <UpcomingRow
                          key={item.event.id}
                          item={item}
                          onPress={() => router.push(`/manage/${item.event.id}`)}
                        />
                      ))}
                    </View>
                  )}
                </Card>
              </FadeIn>
            </View>

            <View style={styles.sideColumn}>
              <FadeIn delay={180}>
                <Card title="Recent registrations">
                  {data.recent.length === 0 ? (
                    <View style={styles.allGood}>
                      <UserPlus size={sizes.iconSmall} color={colors.textSecondary} />
                      <Text style={styles.rowMeta}>New registrations will appear here.</Text>
                    </View>
                  ) : (
                    <View>
                      {data.recent.map((registration) => (
                        <RecentRow
                          key={registration.id}
                          registration={registration}
                          onPress={() =>
                            router.push(`/manage/${registration.event_id}/participant/${registration.id}`)
                          }
                        />
                      ))}
                    </View>
                  )}
                </Card>
              </FadeIn>

              <FadeIn delay={240}>
                <Card title="Quick actions">
                  <Button title="Scan tickets" icon={ScanLine} variant="secondary" onPress={() => router.push('/scan')} />
                  <Button title="Encode results" icon={Timer} variant="outline" onPress={() => router.push('/encode-results')} />
                  <Button title="All events" icon={CalendarDays} variant="outline" onPress={() => router.push('/organizer')} />
                </Card>
              </FadeIn>
            </View>
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  columns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xl,
    alignItems: 'flex-start',
  },
  // Two columns on wide screens, stacked on phones. flexShrink + minWidth let
  // a column shrink below its flexBasis.
  mainColumn: {
    flexGrow: 3,
    flexShrink: 1,
    flexBasis: 420,
    minWidth: 0,
    gap: spacing.xl,
  },
  sideColumn: {
    flexGrow: 2,
    flexShrink: 1,
    flexBasis: 300,
    minWidth: 0,
    gap: spacing.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    marginHorizontal: -spacing.sm,
    borderRadius: radius.lg,
  },
  rowHover: {
    backgroundColor: colors.subtle,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 4,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  flexShrink: {
    flexShrink: 1,
  },
  rowTitle: {
    ...type.bodyStrong,
    color: colors.text,
  },
  rowMeta: {
    ...type.caption,
    color: colors.textSecondary,
  },
  rowAction: {
    ...type.small,
    color: colors.primary,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...type.small,
    color: colors.primaryStrong,
  },
  badge: {
    alignSelf: 'center',
  },
  allGood: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
});
