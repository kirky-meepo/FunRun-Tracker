// Event page (organizers): details, registrations per category, and status
// actions. Transitions match the check_event_update trigger: draft ->
// published -> closed/completed/cancelled; closed -> published/completed/
// cancelled; completed and cancelled are final.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Announcements from '../../../../components/Announcements';
import Badge from '../../../../components/Badge';
import Button from '../../../../components/Button';
import Card from '../../../../components/Card';
import DateBlock from '../../../../components/DateBlock';
import FadeIn from '../../../../components/FadeIn';
import {
  Ban,
  CalendarClock,
  CalendarDays,
  Flag,
  Gift,
  Lock,
  LockOpen,
  MapPin,
  Pencil,
  Route,
  Send,
  Timer,
  Trash2,
  Users,
} from '../../../../components/icons';
import InfoRow from '../../../../components/InfoRow';
import Notice from '../../../../components/Notice';
import Screen from '../../../../components/Screen';
import ShirtCounts from '../../../../components/ShirtCounts';
import SlotsBar from '../../../../components/SlotsBar';
import { ErrorView, LoadingView } from '../../../../components/StateViews';
import StatTile from '../../../../components/StatTile';
import VenueMap from '../../../../components/VenueMap';
import WeatherCard from '../../../../components/WeatherCard';
import { confirmAction } from '../../../../lib/confirm';
import { friendlyError } from '../../../../lib/errors';
import { deleteEvent, fetchEvent, setEventStatus } from '../../../../lib/events';
import { setFlash, useFlash } from '../../../../lib/flash';
import { deadlineText, formatDateTime, formatDistance, formatMoney, plural } from '../../../../lib/format';
import { fetchParticipants } from '../../../../lib/participants';
import { eventBadge, isPaymentOverdue } from '../../../../lib/status';
import { colors, spacing, type } from '../../../../lib/theme';
import { useLoader } from '../../../../lib/useLoader';
import { showsWeather } from '../../../../lib/weather';

async function loadDashboard(eventId) {
  const [eventResult, participantsResult] = await Promise.all([fetchEvent(eventId), fetchParticipants(eventId)]);
  if (eventResult.error) return eventResult;
  if (participantsResult.error) return { data: null, error: participantsResult.error };
  return { data: { event: eventResult.data, participants: participantsResult.data }, error: null };
}

// Every status change the organizer can make, with its confirmation text.
const ACTIONS = {
  publish: {
    status: 'published',
    label: 'Publish event',
    icon: Send,
    variant: 'primary',
    question: 'Publish this event?',
    explain: 'Runners will see it in the events list and can register until the deadline.',
    done: 'Event published. Runners can now register.',
    needsOpenDeadline: true,
  },
  close: {
    status: 'closed',
    label: 'Close registration',
    icon: Lock,
    variant: 'outline',
    question: 'Close registration?',
    explain: 'New runners can no longer register, and runners can no longer change their category. You can reopen it later.',
    done: 'Registration closed.',
  },
  reopen: {
    status: 'published',
    label: 'Reopen registration',
    icon: LockOpen,
    variant: 'outline',
    question: 'Reopen registration?',
    explain: 'Runners can register again until the deadline.',
    done: 'Registration reopened.',
    needsOpenDeadline: true,
  },
  complete: {
    status: 'completed',
    label: 'Mark race as finished',
    icon: Flag,
    variant: 'outline',
    question: 'Mark this race as finished?',
    explain: 'Do this after race day. It cannot be undone.',
    done: 'The race is marked as finished.',
  },
  cancel: {
    status: 'cancelled',
    label: 'Cancel event',
    icon: Ban,
    variant: 'danger',
    question: 'Cancel this event?',
    explain: 'Runners who registered will see "Event cancelled", and nobody can register. This cannot be undone.',
    done: 'Event cancelled.',
    destructive: true,
  },
};

const ACTIONS_BY_STATUS = {
  draft: ['publish'],
  published: ['close', 'complete', 'cancel'],
  closed: ['reopen', 'complete', 'cancel'],
  completed: [],
  cancelled: [],
};

const EDITABLE = ['draft', 'published', 'closed'];

export default function ManageEventScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const flash = useFlash();
  const load = useCallback(() => loadDashboard(id), [id]);
  const { data, error, loading, refreshing, refresh, reload } = useLoader(load);
  const [message, setMessage] = useState(null);
  const [busyAction, setBusyAction] = useState(null);

  if (loading) return <LoadingView />;
  if (!data) return <ErrorView message={friendlyError(error)} onRetry={reload} />;

  const { event, participants } = data;
  const active = participants.filter((p) => p.status === 'registered');
  const unpaidCount = active.filter((p) => p.payment_status === 'unpaid').length;
  const overdueCount = participants.filter(isPaymentOverdue).length;
  const categories = event.categories;
  const registered = categories.reduce((sum, category) => sum + category.active_registrations, 0);
  const slotLimit = categories.reduce((sum, category) => sum + category.slot_limit, 0);
  const slotsLeft = categories.reduce((sum, category) => sum + Math.max(0, category.slots_left), 0);
  const status = eventBadge(event.status);
  const deadlinePassed = new Date(event.registration_deadline).getTime() <= Date.now();

  async function runAction(key) {
    const action = ACTIONS[key];
    setMessage(null);
    if (action.needsOpenDeadline && deadlinePassed) {
      setMessage({ type: 'error', text: 'The registration deadline has passed. Edit the event to set a new deadline first.' });
      return;
    }
    const ok = await confirmAction({
      title: action.question,
      message: action.explain,
      confirmLabel: action.label,
      destructive: action.destructive,
    });
    if (!ok) return;
    setBusyAction(key);
    const { error: actionError } = await setEventStatus(event.id, action.status);
    setBusyAction(null);
    setMessage(actionError ? { type: 'error', text: friendlyError(actionError) } : { type: 'success', text: action.done });
    if (!actionError) reload();
  }

  async function handleDelete() {
    setMessage(null);
    const ok = await confirmAction({
      title: 'Delete this draft?',
      message: 'The draft and its race categories are deleted for good.',
      confirmLabel: 'Delete draft',
      destructive: true,
    });
    if (!ok) return;
    setBusyAction('delete');
    const { error: deleteError } = await deleteEvent(event.id);
    if (deleteError) {
      setBusyAction(null);
      setMessage({ type: 'error', text: friendlyError(deleteError) });
      return;
    }
    setFlash('Draft deleted.');
    router.replace('/organizer');
  }

  const notice = message || flash;

  return (
    <Screen width="wide" onRefresh={refresh} refreshing={refreshing}>
      {notice ? <Notice type={notice.type} message={notice.text} /> : null}

      <FadeIn style={styles.header}>
        <DateBlock iso={event.start_at} size={64} />
        <View style={styles.headerText}>
          <Text style={styles.title}>{event.name}</Text>
          <Badge label={status.label} tone={status.tone} />
        </View>
      </FadeIn>

      {event.status === 'completed' ? (
        <Notice
          type="info"
          message={
            event.results_published
              ? 'This race is finished and its results are published.'
              : 'This race is finished. Enter the finish times, then publish the results.'
          }
        >
          <Button
            title={event.results_published ? 'Results and leaderboard' : 'Enter results'}
            icon={Timer}
            variant="secondary"
            onPress={() => router.push(`/manage/${event.id}/results`)}
          />
        </Notice>
      ) : null}
      {event.status === 'cancelled' ? (
        <Notice type="error" message='This event was cancelled. Runners who registered see "Event cancelled".' />
      ) : null}
      {event.status === 'draft' && categories.length === 0 ? (
        <Notice type="warning" message="Add at least one race category before publishing." />
      ) : null}

      <View style={styles.stats}>
        <StatTile label="Registered" value={registered} sub={`of ${plural(slotLimit, 'slot')}`} />
        <StatTile label="Slots left" value={slotsLeft} sub={plural(categories.length, 'category', 'categories')} />
      </View>

      <View style={styles.columns}>
        <View style={styles.mainColumn}>
          {event.status !== 'draft' ? (
            <Card title="Participants">
              <Text style={styles.description}>
                {plural(active.length, 'runner')} registered
                {unpaidCount > 0 ? ` · ${unpaidCount} unpaid` : ''}
                {overdueCount > 0 ? ` · ${overdueCount} overdue` : ''}
              </Text>
              {overdueCount > 0 ? (
                <Notice
                  type="warning"
                  message={`${plural(overdueCount, 'runner')} did not pay by the due date. Open the list to release their slots.`}
                />
              ) : null}
              <Button
                title="View participants and payments"
                icon={Users}
                variant="secondary"
                onPress={() => router.push(`/manage/${event.id}/participants`)}
              />
            </Card>
          ) : null}

          {event.status !== 'draft' && event.status !== 'cancelled' ? (
            <Announcements eventId={event.id} canPost />
          ) : null}

          {event.status !== 'cancelled' ? (
            <Card title="Prizes">
              <Button
                title="Prizes and raffle"
                icon={Gift}
                variant="secondary"
                onPress={() => router.push(`/manage/${event.id}/prizes`)}
              />
            </Card>
          ) : null}

          <Card title="Details">
            <InfoRow icon={CalendarDays} text={formatDateTime(event.start_at)} />
            <InfoRow icon={MapPin} text={event.venue_name} subtext={event.venue_address} />
            <InfoRow icon={CalendarClock} text={deadlineText(event.registration_deadline)} />
            {event.description ? <Text style={styles.description}>{event.description}</Text> : null}
          </Card>

          <VenueMap event={event} />

          {/* Read-only; the form (Edit event) changes these. */}
          <Card title="Finish, payment and race day">
            <InfoRow
              icon={Flag}
              text={event.finish_name ? `Finish line: ${event.finish_name}` : 'Finish at the start line'}
              subtext={event.finish_address}
            />
            <InfoRow icon={MapPin} text={plural(event.stations?.length || 0, 'station')} />
            <View style={styles.infoBlock}>
              <Text style={styles.infoLabel}>How to pay</Text>
              <Text style={styles.description}>{event.payment_instructions || 'Not set. Add it with Edit event.'}</Text>
            </View>
            <View style={styles.infoBlock}>
              <Text style={styles.infoLabel}>Race-day info</Text>
              <Text style={styles.description}>{event.race_day_info || 'Not set. Add it with Edit event.'}</Text>
            </View>
          </Card>

          {showsWeather(event) ? <WeatherCard event={event} /> : null}

          <Card title="Race categories">
            {categories.length === 0 ? <Text style={styles.description}>No categories yet.</Text> : null}
            {categories.map((category) => (
              <View key={category.category_id} style={styles.category}>
                <View style={styles.categoryTop}>
                  <Text style={styles.categoryName}>
                    {category.name} · {formatDistance(category.distance_km)}
                  </Text>
                  <Text style={styles.categoryFee}>{formatMoney(category.fee)}</Text>
                </View>
                <SlotsBar slotsLeft={category.slots_left} slotLimit={category.slot_limit} />
                <Text style={styles.categoryMeta}>
                  {plural(category.active_registrations, 'runner')} registered ·{' '}
                  {category.route ? `route ${formatDistance(category.route.distance_km)}` : 'no route yet'}
                </Text>
                {EDITABLE.includes(event.status) ? (
                  <Button
                    title={category.route ? 'Edit route' : 'Set route'}
                    icon={Route}
                    variant="outline"
                    onPress={() => router.push(`/manage/${event.id}/route/${category.category_id}`)}
                  />
                ) : null}
              </View>
            ))}
          </Card>

          {active.length > 0 ? <ShirtCounts categories={categories} participants={participants} /> : null}
        </View>

        <View style={styles.sideColumn}>
          {EDITABLE.includes(event.status) ? (
            <Card title="Manage">
              {ACTIONS_BY_STATUS[event.status].map((key) => {
                const action = ACTIONS[key];
                return (
                  <Button
                    key={key}
                    title={action.label}
                    icon={action.icon}
                    variant={action.variant}
                    onPress={() => runAction(key)}
                    loading={busyAction === key}
                    disabled={busyAction !== null && busyAction !== key}
                  />
                );
              })}
              {event.status === 'closed' ? (
                <Button
                  title="Enter results"
                  icon={Timer}
                  variant="secondary"
                  onPress={() => router.push(`/manage/${event.id}/results`)}
                  disabled={busyAction !== null}
                />
              ) : null}
              <Button
                title="Edit event"
                icon={Pencil}
                variant="secondary"
                onPress={() => router.push(`/manage/${event.id}/edit`)}
                disabled={busyAction !== null}
              />
              {event.status === 'draft' ? (
                <Button
                  title="Delete draft"
                  icon={Trash2}
                  variant="danger"
                  onPress={handleDelete}
                  loading={busyAction === 'delete'}
                  disabled={busyAction !== null && busyAction !== 'delete'}
                />
              ) : null}
            </Card>
          ) : null}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
  },
  headerText: {
    flex: 1,
    gap: spacing.sm,
  },
  title: {
    ...type.display,
    color: colors.text,
  },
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
  // Two columns on wide screens, stacked on phones (flexShrink + minWidth).
  mainColumn: {
    flexGrow: 2,
    flexShrink: 1,
    flexBasis: 360,
    minWidth: 0,
    gap: spacing.xl,
  },
  sideColumn: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 280,
    minWidth: 0,
    gap: spacing.xl,
  },
  description: {
    ...type.body,
    color: colors.textSecondary,
  },
  infoBlock: {
    gap: 2,
  },
  infoLabel: {
    ...type.caption,
    color: colors.text,
  },
  category: {
    gap: spacing.sm,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  categoryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  categoryName: {
    ...type.bodyStrong,
    color: colors.text,
  },
  categoryFee: {
    ...type.bodyStrong,
    color: colors.text,
  },
  categoryMeta: {
    ...type.caption,
    color: colors.textSecondary,
  },
});
