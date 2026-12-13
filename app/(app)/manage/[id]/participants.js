// Participants (FR-11): search by name, bib, or slip number, filter by
// payment, and release all overdue unpaid slots.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Button from '../../../../components/Button';
import Card from '../../../../components/Card';
import Chip from '../../../../components/Chip';
import { Ban, Check, Download, Search, Users } from '../../../../components/icons';
import Notice from '../../../../components/Notice';
import ParticipantRow from '../../../../components/ParticipantRow';
import Screen from '../../../../components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../../../components/StateViews';
import TextField from '../../../../components/TextField';
import { confirmAction } from '../../../../lib/confirm';
import { friendlyError } from '../../../../lib/errors';
import { fetchEvent } from '../../../../lib/events';
import { csvFilename, participantsCsv, shareCsv } from '../../../../lib/exportCsv';
import { formatBib, formatMoney, plural, slipReference } from '../../../../lib/format';
import { fetchParticipants, releaseOverdueRegistrations, setPaymentStatus } from '../../../../lib/participants';
import { isPaymentOverdue } from '../../../../lib/status';
import { teamForQuery } from '../../../../lib/teams';
import { colors, spacing, type } from '../../../../lib/theme';
import { useLoader } from '../../../../lib/useLoader';

const FILTERS = [
  { value: 'all', label: 'All', test: () => true },
  { value: 'unpaid', label: 'Unpaid', test: (p) => p.status === 'registered' && p.payment_status === 'unpaid' },
  { value: 'overdue', label: 'Overdue', test: (p) => isPaymentOverdue(p) },
  { value: 'paid', label: 'Paid', test: (p) => p.status === 'registered' && p.payment_status === 'paid' },
  { value: 'free', label: 'Free', test: (p) => p.status === 'registered' && p.payment_status === 'not_required' },
  { value: 'cancelled', label: 'Cancelled', test: (p) => p.status === 'cancelled' },
];

// Name, team, bib ("4" or "004"), or slip number ("FR-1A2B3C4D" or part of it).
function matchesSearch(participant, query) {
  const text = query.trim().toLowerCase();
  if (!text) return true;
  const name = (participant.runner?.full_name || '').toLowerCase();
  const team = (participant.team_name || '').toLowerCase();
  const bib = formatBib(participant.bib_number);
  const slip = slipReference(participant.id).toLowerCase();
  return (
    name.includes(text) ||
    team.includes(text) ||
    bib === text.padStart(3, '0') ||
    slip.includes(text.replace(/\s/g, ''))
  );
}

async function loadPage(eventId) {
  const [eventResult, participantsResult] = await Promise.all([fetchEvent(eventId), fetchParticipants(eventId)]);
  if (eventResult.error) return eventResult;
  if (participantsResult.error) return { data: null, error: participantsResult.error };
  return { data: { event: eventResult.data, participants: participantsResult.data }, error: null };
}

export default function ParticipantsScreen() {
  // ?filter=overdue|unpaid|... preselects a filter (linked from Overview).
  const { id, filter: startFilter } = useLocalSearchParams();
  const router = useRouter();
  const load = useCallback(() => loadPage(id), [id]);
  const { data, error, loading, refreshing, refresh, reload } = useLoader(load);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState(
    FILTERS.some((item) => item.value === startFilter) ? startFilter : 'all'
  );
  const [message, setMessage] = useState(null);
  const [releasing, setReleasing] = useState(false);
  const [markingTeam, setMarkingTeam] = useState(false);

  if (loading) return <LoadingView />;
  if (!data) return <ErrorView message={friendlyError(error)} onRetry={reload} />;

  const { event, participants } = data;
  const activeFilter = FILTERS.find((item) => item.value === filter);
  const shown = participants.filter((p) => activeFilter.test(p) && matchesSearch(p, query));
  const registeredCount = participants.filter((p) => p.status === 'registered').length;
  const overdue = participants.filter(isPaymentOverdue);
  const canRelease = (event.status === 'published' || event.status === 'closed') && overdue.length > 0;

  async function handleReleaseAll() {
    setMessage(null);
    const ok = await confirmAction({
      title: `Release ${plural(overdue.length, 'overdue slot')}?`,
      message:
        'These runners did not pay by their due date. Their registrations are cancelled and the slots go back to other runners. They will see that the organizer released the slot.',
      confirmLabel: 'Release slots',
      destructive: true,
    });
    if (!ok) return;
    setReleasing(true);
    const { data: count, error: releaseError } = await releaseOverdueRegistrations(event.id);
    setReleasing(false);
    if (releaseError) {
      setMessage({ type: 'error', text: friendlyError(releaseError) });
      return;
    }
    setMessage({ type: 'success', text: `${plural(count, 'slot')} released.` });
    reload();
  }

  // The search text is a team name: offer to mark every unpaid member paid.
  // One call per runner, so the same rules apply as for a single payment.
  const team = teamForQuery(participants, query);
  const canMarkTeam = team && team.unpaid.length > 0 && (event.status === 'published' || event.status === 'closed');

  async function handleMarkTeamPaid() {
    setMessage(null);
    // Team names are typed by the runners, so the organizer checks who is in it.
    const names = team.unpaid
      .slice(0, 12)
      .map((m) => `${m.runner?.full_name || 'Runner'} (bib ${formatBib(m.bib_number)}) ${formatMoney(m.category?.fee)}`);
    if (team.unpaid.length > names.length) names.push(`and ${team.unpaid.length - names.length} more`);
    const ok = await confirmAction({
      title: `Mark ${plural(team.unpaid.length, 'runner')} of ${team.name} as paid?`,
      message: `You received ${formatMoney(team.unpaidTotal)} in total:\n${names.join('\n')}`,
      confirmLabel: 'Mark paid',
    });
    if (!ok) return;
    setMarkingTeam(true);
    let failed = 0;
    for (const member of team.unpaid) {
      const { error: payError } = await setPaymentStatus(member.id, 'paid', null, member.category_id);
      if (payError) failed += 1;
    }
    setMarkingTeam(false);
    setMessage(
      failed === 0
        ? { type: 'success', text: `${plural(team.unpaid.length, 'runner')} of ${team.name} marked as paid.` }
        : {
            type: 'error',
            text: `${plural(team.unpaid.length - failed, 'runner')} marked as paid, ${failed} not. Open the others one by one to see why.`,
          }
    );
    reload();
  }

  async function handleExport() {
    setMessage(null);
    try {
      await shareCsv(csvFilename(event.name), participantsCsv(participants));
    } catch {
      setMessage({ type: 'error', text: 'The list could not be exported. Please try again.' });
    }
  }

  return (
    <Screen width="wide" onRefresh={refresh} refreshing={refreshing}>
      <View>
        <Text style={styles.title}>{event.name}</Text>
        <Text style={styles.subtitle}>{plural(registeredCount, 'runner')} registered</Text>
      </View>

      {message ? <Notice type={message.type} message={message.text} /> : null}

      {canRelease ? (
        <Notice
          type="warning"
          message={`${plural(overdue.length, 'runner')} did not pay by the due date. You can release their slots for other runners.`}
        >
          <Button
            title={`Release ${plural(overdue.length, 'overdue slot')}`}
            icon={Ban}
            variant="danger"
            onPress={handleReleaseAll}
            loading={releasing}
          />
        </Notice>
      ) : null}

      <View style={styles.exportBlock}>
        <Button
          title="Export list (CSV)"
          icon={Download}
          variant="outline"
          onPress={handleExport}
          disabled={registeredCount === 0}
        />
        <Text style={styles.exportNote}>The file has personal data. Delete it after race day.</Text>
      </View>

      <Card>
        <TextField
          icon={Search}
          value={query}
          onChangeText={setQuery}
          placeholder="Search name, team, bib number, or slip number (FR-...)"
          autoCapitalize="none"
          autoCorrect={false}
        />
        {team ? (
          <Notice
            type="info"
            title={team.name}
            message={
              team.unpaid.length === 0
                ? `${plural(team.members.length, 'runner')}, all paid.`
                : `${plural(team.members.length, 'runner')}, ${team.unpaid.length} unpaid (${formatMoney(team.unpaidTotal)}).`
            }
          >
            {canMarkTeam ? (
              <Button
                title={`Mark team paid (${formatMoney(team.unpaidTotal)})`}
                icon={Check}
                variant="secondary"
                onPress={handleMarkTeamPaid}
                loading={markingTeam}
              />
            ) : null}
          </Notice>
        ) : null}
        <View style={styles.filters}>
          {FILTERS.map((item) => (
            <Chip
              key={item.value}
              label={`${item.label} ${participants.filter(item.test).length}`}
              selected={filter === item.value}
              onPress={() => setFilter(item.value)}
            />
          ))}
        </View>

        {shown.length === 0 ? (
          <EmptyView
            icon={Users}
            title={participants.length === 0 ? 'No participants yet' : 'No matches'}
            message={
              participants.length === 0
                ? 'Runners appear here as soon as they register.'
                : 'Try another name, bib number, or filter.'
            }
          />
        ) : (
          <View>
            {shown.map((participant) => (
              <ParticipantRow
                key={participant.id}
                participant={participant}
                onPress={() => router.push(`/manage/${event.id}/participant/${participant.id}`)}
              />
            ))}
          </View>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    ...type.title,
    color: colors.text,
  },
  subtitle: {
    ...type.caption,
    color: colors.textSecondary,
    marginTop: 4,
  },
  exportBlock: {
    gap: spacing.sm,
  },
  exportNote: {
    ...type.caption,
    color: colors.textSecondary,
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
