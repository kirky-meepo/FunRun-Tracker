// Accounts tab (organizers): every signed-up account with name, email, join
// date, last log-in, and registrations in the organizer's own events.
// Data: list_accounts() in supabase/04_functions.sql (no phone numbers).
import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Badge from '../../../components/Badge';
import Card from '../../../components/Card';
import Chip from '../../../components/Chip';
import FadeIn from '../../../components/FadeIn';
import { ChevronRight, Search, Users } from '../../../components/icons';
import Notice from '../../../components/Notice';
import PageHeader from '../../../components/PageHeader';
import { initials } from '../../../components/ParticipantRow';
import Screen from '../../../components/Screen';
import StatTile from '../../../components/StatTile';
import { EmptyView, ErrorView, LoadingView } from '../../../components/StateViews';
import TextField from '../../../components/TextField';
import { fetchAccounts } from '../../../lib/accounts';
import { useAuth } from '../../../lib/auth';
import { friendlyError } from '../../../lib/errors';
import { formatBib, plural, timeAgo } from '../../../lib/format';
import { paymentBadge } from '../../../lib/status';
import { colors, radius, sizes, spacing, type } from '../../../lib/theme';
import { useLoader } from '../../../lib/useLoader';

const WEEK = 7 * 24 * 60 * 60 * 1000;

const isRunner = (account) => account.role === 'runner';
const isRegistered = (account) => isRunner(account) && account.registrations.length > 0;

const FILTERS = [
  { value: 'all', label: 'All', test: () => true },
  { value: 'registered', label: 'Registered', test: isRegistered },
  { value: 'not-registered', label: 'Not registered', test: (a) => isRunner(a) && !isRegistered(a) },
  { value: 'organizers', label: 'Organizers', test: (a) => a.role === 'organizer' },
];

function matchesSearch(account, query) {
  const text = query.trim().toLowerCase();
  if (!text) return true;
  return (account.full_name || '').toLowerCase().includes(text) || (account.email || '').toLowerCase().includes(text);
}

function accountBadge(account) {
  if (account.role === 'organizer') return { label: 'Organizer', tone: 'accent' };
  const count = account.registrations.length;
  if (count === 0) return { label: 'Not registered', tone: 'neutral' };
  return { label: count === 1 ? 'Registered' : `Registered (${count})`, tone: 'success' };
}

function AccountRow({ account, isMe, onOpenRegistration }) {
  const name = account.full_name?.trim() || 'No name yet';
  const badge = accountBadge(account);
  const lastLogIn = account.last_sign_in_at ? `Last log in ${timeAgo(account.last_sign_in_at)}` : 'Never logged in';

  return (
    <View style={styles.row}>
      <View style={[styles.avatar, account.role === 'organizer' && styles.avatarOrganizer]}>
        <Text style={[styles.avatarText, account.role === 'organizer' && styles.avatarTextOrganizer]}>
          {initials(account.full_name)}
        </Text>
      </View>

      <View style={styles.rowBody}>
        <View style={styles.rowText}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
            {isMe ? <Text style={styles.you}> (you)</Text> : null}
          </Text>
          {/* The database sends an email only for the organizer's own participants. */}
          {account.email ? (
            <Text style={styles.email} numberOfLines={1}>
              {account.email}
            </Text>
          ) : null}
          <Text style={styles.meta}>
            Joined {timeAgo(account.joined_at)} · {lastLogIn}
          </Text>
        </View>
        {/* Badge below the details so the email gets the full width on phones. */}
        <Badge label={badge.label} tone={badge.tone} style={styles.badge} />

        {account.registrations.map((registration) => (
          <Pressable
            key={registration.id}
            onPress={() => onOpenRegistration(registration)}
            accessibilityRole="button"
            accessibilityLabel={`${registration.event_name}, ${registration.category_name}, open participant page`}
            style={({ hovered, pressed }) => [styles.registration, (hovered || pressed) && styles.registrationHover]}
          >
            <Text style={styles.registrationText} numberOfLines={2}>
              <Text style={styles.registrationEvent}>{registration.event_name}</Text>
              {` · ${registration.category_name} · Bib ${formatBib(registration.bib_number)} · ${paymentBadge(registration.payment_status).label}`}
            </Text>
            <ChevronRight size={sizes.iconSmall} color={colors.textTertiary} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function AccountsScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const load = useCallback(() => fetchAccounts(), []);
  const { data, error, loading, refreshing, refresh, reload } = useLoader(load);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

  const accounts = data || [];
  const activeFilter = FILTERS.find((item) => item.value === filter);
  const shown = accounts.filter((account) => activeFilter.test(account) && matchesSearch(account, query));
  const runners = accounts.filter(isRunner);
  const registered = runners.filter(isRegistered);
  const newThisWeek = accounts.filter((account) => Date.now() - new Date(account.joined_at).getTime() < WEEK);

  return (
    <Screen safeArea={['top']} width="wide" onRefresh={refresh} refreshing={refreshing}>
      <PageHeader
        title="Accounts"
        subtitle="Everyone who has signed up for FunRun Tracker, and whether they are registered in one of your events."
      />

      {loading ? <LoadingView /> : null}
      {!loading && error && !data ? <ErrorView message={friendlyError(error)} onRetry={reload} /> : null}
      {error && data ? <Notice type="error" message={friendlyError(error)} /> : null}

      {data ? (
        <>
          <FadeIn style={styles.stats}>
            <StatTile
              label="Accounts"
              value={accounts.length}
              sub={`${plural(runners.length, 'runner')} · ${plural(accounts.length - runners.length, 'organizer')}`}
            />
            <StatTile label="Registered" value={registered.length} sub="runners in your events" />
            <StatTile label="Not registered" value={runners.length - registered.length} sub="signed up, no race yet" />
            <StatTile label="New this week" value={newThisWeek.length} sub="joined in the last 7 days" />
          </FadeIn>

          <FadeIn delay={60}>
            <Card>
              <TextField
                icon={Search}
                value={query}
                onChangeText={setQuery}
                placeholder="Search name or email"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <View style={styles.filters}>
                {FILTERS.map((item) => (
                  <Chip
                    key={item.value}
                    label={`${item.label} ${accounts.filter(item.test).length}`}
                    selected={filter === item.value}
                    onPress={() => setFilter(item.value)}
                  />
                ))}
              </View>

              {shown.length === 0 ? (
                <EmptyView
                  icon={Users}
                  title={accounts.length === 0 ? 'No accounts yet' : 'No matches'}
                  message={
                    accounts.length === 0
                      ? 'People appear here as soon as they sign up.'
                      : 'Try another name, email, or filter.'
                  }
                />
              ) : (
                <View>
                  {shown.map((account) => (
                    <AccountRow
                      key={account.id}
                      account={account}
                      isMe={account.id === user.id}
                      onOpenRegistration={(registration) =>
                        router.push(`/manage/${registration.event_id}/participant/${registration.id}`)
                      }
                    />
                  ))}
                </View>
              )}
            </Card>
          </FadeIn>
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
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarOrganizer: {
    backgroundColor: colors.accentSoft,
  },
  avatarText: {
    ...type.small,
    color: colors.primaryStrong,
  },
  avatarTextOrganizer: {
    color: colors.accentStrong,
  },
  // Lets long names and emails truncate instead of overflowing.
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: spacing.sm,
  },
  rowText: {
    gap: 2,
  },
  name: {
    ...type.bodyStrong,
    color: colors.text,
  },
  you: {
    ...type.caption,
    color: colors.textSecondary,
  },
  email: {
    ...type.caption,
    color: colors.textSecondary,
  },
  meta: {
    ...type.caption,
    color: colors.textTertiary,
  },
  badge: {
    alignSelf: 'flex-start',
  },
  registration: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.subtle,
  },
  registrationHover: {
    backgroundColor: colors.border,
  },
  registrationText: {
    ...type.caption,
    color: colors.textSecondary,
    flex: 1,
    minWidth: 0,
  },
  registrationEvent: {
    ...type.caption,
    color: colors.text,
    fontFamily: type.bodyStrong.fontFamily,
  },
});
