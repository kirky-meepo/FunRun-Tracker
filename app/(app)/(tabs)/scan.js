// Scan tab (organizers, FR-16, FR-19): kit claiming and race-day check-in.
// Camera scanning on phones (TicketScanner), name/bib lookup everywhere.
// Both call scan_ticket(), which rejects unpaid, cancelled, other
// organizers', and already-scanned tickets.
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Badge from '../../../components/Badge';
import Button from '../../../components/Button';
import Card from '../../../components/Card';
import Chip from '../../../components/Chip';
import { CircleCheck, CircleX, ScanLine, Search } from '../../../components/icons';
import Notice from '../../../components/Notice';
import PageHeader from '../../../components/PageHeader';
import { initials } from '../../../components/ParticipantRow';
import Screen from '../../../components/Screen';
import Segmented from '../../../components/Segmented';
import { EmptyView, ErrorView, LoadingView } from '../../../components/StateViews';
import TextField from '../../../components/TextField';
import TicketScanner from '../../../components/TicketScanner';
import { useAuth } from '../../../lib/auth';
import { confirmAction } from '../../../lib/confirm';
import { friendlyError } from '../../../lib/errors';
import { fetchMyEvents } from '../../../lib/events';
import { formatBib, formatDate, formatTime } from '../../../lib/format';
import { fetchParticipants } from '../../../lib/participants';
import { isTicketToken, SCAN_MODES, scanTicket } from '../../../lib/scan';
import { colors, radius, sizes, spacing, type } from '../../../lib/theme';
import { useLoader } from '../../../lib/useLoader';

const HAS_CAMERA = Platform.OS !== 'web';

// Events open for scanning (published, closed, completed), nearest date first.
async function loadScanEvents(organizerId) {
  const { data, error } = await fetchMyEvents(organizerId);
  if (error) return { data: null, error };
  const now = Date.now();
  const events = data
    .filter((event) => ['published', 'closed', 'completed'].includes(event.status))
    .sort((a, b) => Math.abs(new Date(a.start_at) - now) - Math.abs(new Date(b.start_at) - now));
  return { data: events, error: null };
}

function matchesSearch(participant, query) {
  const text = query.trim().toLowerCase();
  if (!text) return true;
  const name = (participant.runner?.full_name || '').toLowerCase();
  return name.includes(text) || formatBib(participant.bib_number) === text.padStart(3, '0');
}

function statusBadge(participant, mode) {
  const done = mode === 'kit_claim' ? participant.kit_claimed_at : participant.checked_in_at;
  if (done) return { label: mode === 'kit_claim' ? 'Kit claimed' : 'Checked in', tone: 'success' };
  if (participant.payment_status === 'unpaid') return { label: 'Unpaid', tone: 'warning' };
  return { label: mode === 'kit_claim' ? 'Ready' : 'Not checked in', tone: 'neutral' };
}

// Result of one scan: runner details on success, the reason on failure.
function ScanResult({ result, mode, onDone, onOpenParticipant }) {
  if (result.ok) {
    const { data } = result;
    const time = mode === 'kit_claim' ? data.kit_claimed_at : data.checked_in_at;
    return (
      <View style={[styles.result, styles.resultOk]}>
        <View style={styles.resultTop}>
          <CircleCheck size={sizes.icon} color={colors.primaryStrong} />
          <Text style={[styles.resultTitle, { color: colors.primaryStrong }]}>
            {mode === 'kit_claim' ? 'Kit claimed' : 'Checked in'} at {formatTime(time)}
          </Text>
        </View>
        <Text style={styles.resultName}>{data.runner_name || 'Runner'}</Text>
        <Text style={styles.resultMeta}>
          Bib {formatBib(data.bib_number)} · {data.category_name} · Shirt {data.shirt_size}
        </Text>
        <Button title={HAS_CAMERA ? 'Scan the next ticket' : 'Done'} variant="secondary" onPress={onDone} />
      </View>
    );
  }
  return (
    <View style={[styles.result, styles.resultError]}>
      <View style={styles.resultTop}>
        <CircleX size={sizes.icon} color={colors.danger} />
        <Text style={[styles.resultTitle, { color: colors.danger }]}>Not recorded</Text>
      </View>
      <Text style={styles.resultMessage}>{result.message}</Text>
      {result.participant && result.message.toLowerCase().includes('payment') ? (
        <Button title="Record the payment" variant="outline" onPress={() => onOpenParticipant(result.participant)} />
      ) : null}
      <Button title={HAS_CAMERA ? 'Try another ticket' : 'OK'} variant="ghost" onPress={onDone} />
    </View>
  );
}

export default function ScanScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const load = useCallback(() => loadScanEvents(user.id), [user.id]);
  const { data: events, error, loading, reload } = useLoader(load);

  const [mode, setMode] = useState('kit_claim');
  const [eventId, setEventId] = useState(null);
  const [participants, setParticipants] = useState(null);
  const [listError, setListError] = useState(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // { ok, data | message, participant }

  const selectedEvent = events?.find((event) => event.id === eventId) || events?.[0] || null;
  const selectedId = selectedEvent?.id;

  const loadParticipants = useCallback(async (id) => {
    if (!id) return;
    const { data, error: fetchError } = await fetchParticipants(id);
    if (fetchError) {
      setListError(fetchError);
      return;
    }
    setParticipants(data);
    setListError(null);
  }, []);

  useEffect(() => {
    setParticipants(null);
    loadParticipants(selectedId);
  }, [selectedId, loadParticipants]);

  // On focus: reload the list and clear the previous result.
  useFocusEffect(
    useCallback(() => {
      setResult(null);
      loadParticipants(selectedId);
    }, [selectedId, loadParticipants])
  );

  async function submit(token, participant) {
    setBusy(true);
    const { data, error: scanError } = await scanTicket(token, mode);
    setBusy(false);
    setResult(scanError ? { ok: false, message: friendlyError(scanError), participant } : { ok: true, data, participant });
    loadParticipants(selectedId);
  }

  // The camera reports the same code several times a second, faster than
  // `busy` and `result` update. This lock stops a second request for one scan
  // and is released when the result is dismissed.
  const scanning = useRef(false);
  useEffect(() => {
    if (!result) scanning.current = false;
  }, [result]);

  function handleCameraScan(text) {
    if (scanning.current || busy || result) return;
    scanning.current = true;
    if (!isTicketToken(text)) {
      setResult({ ok: false, message: 'This QR code is not a FunRun Tracker ticket.' });
      return;
    }
    submit(text, null);
  }

  async function handlePick(participant) {
    const name = participant.runner?.full_name || 'this runner';
    const kit = mode === 'kit_claim';
    // Already done: answer right away instead of asking first.
    if (kit ? participant.kit_claimed_at : participant.checked_in_at) {
      setResult({
        ok: false,
        message: kit ? 'This kit was already claimed.' : 'This runner is already checked in.',
        participant,
      });
      return;
    }
    const ok = await confirmAction({
      title: kit ? `Give the race kit to ${name}?` : `Check in ${name}?`,
      message: `Bib ${formatBib(participant.bib_number)} · ${participant.category?.name} · Shirt ${participant.shirt_size}. ${
        kit ? 'This records the kit as claimed.' : 'This records the runner as checked in for race day.'
      }`,
      confirmLabel: kit ? 'Kit claimed' : 'Check in',
    });
    if (!ok) return;
    setResult(null);
    submit(participant.ticket_token, participant);
  }

  function openParticipant(participant) {
    router.push(`/manage/${selectedId}/participant/${participant.id}`);
  }

  const resultView = (shownResult) => (
    <ScanResult
      result={shownResult}
      mode={mode}
      onDone={() => setResult(null)}
      onOpenParticipant={openParticipant}
    />
  );

  const active = (participants || []).filter((participant) => participant.status === 'registered');
  const shown = active.filter((participant) => matchesSearch(participant, query));
  const done = active.filter((participant) => (mode === 'kit_claim' ? participant.kit_claimed_at : participant.checked_in_at));

  return (
    <Screen safeArea={['top']}>
      <PageHeader
        title="Scan tickets"
        subtitle={
          HAS_CAMERA
            ? "Scan a runner's QR ticket, or find them by name or bib number."
            : 'Find a runner by name or bib number. QR scanning works in the phone app.'
        }
      />

      {loading ? <LoadingView /> : null}
      {!loading && error && !events ? <ErrorView message={friendlyError(error)} onRetry={reload} /> : null}

      {events && events.length === 0 ? (
        <EmptyView
          icon={ScanLine}
          title="No events to scan for"
          message="Publish an event first. Its runners' tickets can then be scanned here."
        />
      ) : null}

      {events && events.length > 0 ? (
        <>
          <Segmented
            options={SCAN_MODES}
            value={mode}
            onChange={(value) => {
              setMode(value);
              setResult(null);
            }}
          />

          {HAS_CAMERA ? <TicketScanner paused={busy || !!result} onScan={handleCameraScan} /> : null}

          {/* Camera scan result (lookups show theirs under the runner's row). */}
          {result && !result.participant ? resultView(result) : null}

          <Card title="Find a runner">
            <View style={styles.chips}>
              {events.map((event) => (
                <Chip
                  key={event.id}
                  label={event.name}
                  selected={event.id === selectedId}
                  onPress={() => {
                    setEventId(event.id);
                    setResult(null);
                  }}
                />
              ))}
            </View>
            <TextField
              icon={Search}
              value={query}
              onChangeText={setQuery}
              placeholder="Name or bib number"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {listError ? <Notice type="error" message={friendlyError(listError)} /> : null}
            {participants === null && !listError ? <LoadingView /> : null}
            {participants ? (
              <Text style={styles.count}>
                {formatDate(selectedEvent.start_at)} · {done.length} of {active.length}{' '}
                {mode === 'kit_claim' ? 'kits claimed' : 'runners checked in'}
              </Text>
            ) : null}
            {participants && shown.length === 0 ? (
              <Text style={styles.count}>{active.length === 0 ? 'No runners registered yet.' : 'No runner matches.'}</Text>
            ) : null}
            <View>
              {shown.map((participant) => {
                const badge = statusBadge(participant, mode);
                return (
                  <View key={participant.id}>
                    <Pressable
                      onPress={() => handlePick(participant)}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel={`${participant.runner?.full_name}, bib ${formatBib(participant.bib_number)}, ${badge.label}`}
                      style={({ hovered, pressed }) => [styles.row, (hovered || pressed) && styles.rowHover]}
                    >
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{initials(participant.runner?.full_name)}</Text>
                      </View>
                      <View style={styles.rowText}>
                        <Text style={styles.rowName} numberOfLines={1}>
                          {participant.runner?.full_name || 'Runner'}
                        </Text>
                        <Text style={styles.rowMeta}>
                          Bib {formatBib(participant.bib_number)} · {participant.category?.name} · {participant.shirt_size}
                        </Text>
                      </View>
                      <Badge label={badge.label} tone={badge.tone} />
                    </Pressable>
                    {result?.participant?.id === participant.id ? resultView(result) : null}
                  </View>
                );
              })}
            </View>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  count: {
    ...type.caption,
    color: colors.textSecondary,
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
  rowText: {
    flex: 1,
    minWidth: 0,
  },
  rowName: {
    ...type.bodyStrong,
    color: colors.text,
  },
  rowMeta: {
    ...type.caption,
    color: colors.textSecondary,
  },
  result: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    marginBottom: spacing.sm,
  },
  resultOk: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  resultError: {
    backgroundColor: colors.dangerSoft,
    borderColor: colors.danger,
  },
  resultTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  resultTitle: {
    ...type.heading,
  },
  resultName: {
    ...type.title,
    color: colors.text,
  },
  resultMeta: {
    ...type.body,
    color: colors.textSecondary,
  },
  resultMessage: {
    ...type.body,
    color: colors.text,
  },
});
