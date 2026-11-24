// Enter results (organizers, FR-12): save a time, DNF, or DNS by bib; tap a
// runner to correct or remove it; publish or hide the leaderboard.
// save_result() and publish_results() enforce the rules in the database.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Badge from '../../../../components/Badge';
import Button from '../../../../components/Button';
import Card from '../../../../components/Card';
import Chip from '../../../../components/Chip';
import FadeIn from '../../../../components/FadeIn';
import { Check, EyeOff, Hash, Send, Timer, Trash2, Trophy } from '../../../../components/icons';
import Notice from '../../../../components/Notice';
import Screen from '../../../../components/Screen';
import { ErrorView, LoadingView } from '../../../../components/StateViews';
import TextField from '../../../../components/TextField';
import { confirmAction } from '../../../../lib/confirm';
import { friendlyError } from '../../../../lib/errors';
import { fetchEvent } from '../../../../lib/events';
import { formatBib, plural } from '../../../../lib/format';
import { fetchParticipants } from '../../../../lib/participants';
import {
  deleteResult,
  fetchEventResults,
  formatFinishTime,
  parseFinishTime,
  publishResults,
  RESULT_STATUSES,
  resultLabel,
  saveResult,
} from '../../../../lib/results';
import { eventBadge } from '../../../../lib/status';
import { colors, radius, spacing, type } from '../../../../lib/theme';
import { useLoader } from '../../../../lib/useLoader';

async function loadPage(eventId) {
  const [eventResult, participantsResult, resultsResult] = await Promise.all([
    fetchEvent(eventId),
    fetchParticipants(eventId),
    fetchEventResults(eventId),
  ]);
  if (eventResult.error) return eventResult;
  if (participantsResult.error) return { data: null, error: participantsResult.error };
  if (resultsResult.error) return { data: null, error: resultsResult.error };
  return {
    data: { event: eventResult.data, participants: participantsResult.data, results: resultsResult.data },
    error: null,
  };
}

// One category's runners: finishers by time (equal times share a place),
// then DNF, DNS, and runners without a result yet.
function rankCategory(rows) {
  const order = { finished: 0, did_not_finish: 1, did_not_start: 2 };
  const sorted = [...rows].sort((a, b) => {
    const left = a.result ? order[a.result.result_status] : 3;
    const right = b.result ? order[b.result.result_status] : 3;
    if (left !== right) return left - right;
    if (left === 0 && a.result.finish_time !== b.result.finish_time) {
      return a.result.finish_time < b.result.finish_time ? -1 : 1;
    }
    return a.participant.bib_number - b.participant.bib_number;
  });
  let place = 0;
  let previousTime = null;
  return sorted.map((row, index) => {
    if (row.result?.result_status === 'finished') {
      if (row.result.finish_time !== previousTime) place = index + 1;
      previousTime = row.result.finish_time;
      return { ...row, place };
    }
    return { ...row, place: null };
  });
}

export default function EnterResultsScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const load = useCallback(() => loadPage(id), [id]);
  const { data, error, loading, refreshing, refresh, reload } = useLoader(load);
  const bibRef = useRef(null);
  const timeRef = useRef(null);

  const [bib, setBib] = useState('');
  const [resultStatus, setResultStatus] = useState('finished');
  const [time, setTime] = useState('');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(null); // 'save', 'remove', 'publish'

  if (loading) return <LoadingView />;
  if (!data) return <ErrorView message={friendlyError(error)} onRetry={reload} />;

  const { event, participants, results } = data;
  const canEnter = event.status === 'closed' || event.status === 'completed';
  const status = eventBadge(event.status);
  const resultFor = (registrationId) => results.find((result) => result.registration_id === registrationId);
  const active = participants.filter((participant) => participant.status === 'registered');
  const withResults = active.filter((participant) => resultFor(participant.id));

  // The runner matching the bib number field.
  const bibNumber = /^\d+$/.test(bib.trim()) ? Number(bib.trim()) : null;
  const bibRunner = bibNumber ? participants.find((p) => p.bib_number === bibNumber && p.status === 'registered') : null;
  const bibCancelled = bibNumber && !bibRunner && participants.some((p) => p.bib_number === bibNumber);
  const existing = bibRunner ? resultFor(bibRunner.id) : null;
  let bibHint = 'Type the number on the runner\'s bib, for example 1 or 001.';
  if (bibRunner) {
    bibHint = `${bibRunner.runner?.full_name || 'Runner'} · ${bibRunner.category?.name}`;
    if (existing) {
      bibHint += ` · saved: ${existing.result_status === 'finished' ? formatFinishTime(existing.finish_time) : resultLabel(existing.result_status)}`;
    }
  }

  function edit(setter) {
    return (value) => {
      setter(value);
      setErrors({});
      setMessage(null);
    };
  }

  function pick(participant) {
    const result = resultFor(participant.id);
    setBib(String(participant.bib_number));
    setResultStatus(result?.result_status || 'finished');
    setTime(result?.result_status === 'finished' ? formatFinishTime(result.finish_time) : '');
    setErrors({});
    setMessage(null);
    if (!result || result.result_status === 'finished') timeRef.current?.focus();
  }

  async function handleSave() {
    setMessage(null);
    const found = {};
    if (!bibNumber) found.bib = 'Enter a bib number.';
    else if (bibCancelled) found.bib = `Bib ${formatBib(bibNumber)} belongs to a cancelled registration.`;
    else if (!bibRunner) found.bib = `No runner has bib ${formatBib(bibNumber)} in this event.`;
    const finishTime = resultStatus === 'finished' ? parseFinishTime(time) : null;
    if (resultStatus === 'finished' && !finishTime) {
      found.time = 'Enter the time as minutes:seconds (27:45) or hours:minutes:seconds (1:02:03).';
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy('save');
    const { error: saveError } = await saveResult(event.id, bibNumber, resultStatus, finishTime);
    setBusy(null);
    if (saveError) {
      setMessage({ type: 'error', text: friendlyError(saveError) });
      return;
    }
    const shown = resultStatus === 'finished' ? formatFinishTime(finishTime) : resultLabel(resultStatus);
    setMessage({
      type: 'success',
      text: `Saved: bib ${formatBib(bibNumber)} · ${bibRunner.runner?.full_name || 'Runner'} · ${shown}`,
    });
    setBib('');
    setTime('');
    setResultStatus('finished');
    reload();
    bibRef.current?.focus();
  }

  async function handleRemove() {
    if (!existing) return;
    const ok = await confirmAction({
      title: `Remove the result of bib ${formatBib(bibNumber)}?`,
      message: `${bibRunner.runner?.full_name || 'This runner'} will have no result until you enter one again.`,
      confirmLabel: 'Remove result',
      destructive: true,
    });
    if (!ok) return;
    setBusy('remove');
    const { error: removeError } = await deleteResult(existing.id);
    setBusy(null);
    if (removeError) {
      setMessage({ type: 'error', text: friendlyError(removeError) });
      return;
    }
    setMessage({ type: 'success', text: `Removed the result of bib ${formatBib(bibNumber)}.` });
    setBib('');
    setTime('');
    reload();
  }

  async function handlePublish(publish) {
    setMessage(null);
    const missing = active.length - withResults.length;
    const ok = await confirmAction(
      publish
        ? {
            title: 'Publish the results?',
            message:
              (missing > 0 ? `${plural(missing, 'runner')} still ${missing === 1 ? 'has' : 'have'} no result. ` : '') +
              'Runners will see the leaderboard. You can still correct results afterward.',
            confirmLabel: 'Publish results',
          }
        : {
            title: 'Hide the results?',
            message: 'Runners will no longer see the leaderboard until you publish again.',
            confirmLabel: 'Hide results',
          }
    );
    if (!ok) return;
    setBusy('publish');
    const { error: publishError } = await publishResults(event.id, publish);
    setBusy(null);
    if (publishError) {
      setMessage({ type: 'error', text: friendlyError(publishError) });
      return;
    }
    setMessage({
      type: 'success',
      text: publish ? 'Results published. Runners can now see the leaderboard.' : 'Results hidden from runners.',
    });
    reload();
  }

  // The runners of each category, in the order of the current results.
  const categories = event.categories
    .map((category) => ({
      ...category,
      rows: rankCategory(
        active
          .filter((participant) => participant.category_id === category.category_id)
          .map((participant) => ({ participant, result: resultFor(participant.id) }))
      ),
    }))
    .filter((category) => category.rows.length > 0);

  return (
    <Screen width="wide" onRefresh={refresh} refreshing={refreshing}>
      <View style={styles.header}>
        <Text style={styles.title}>{event.name}</Text>
        <View style={styles.badges}>
          <Badge label={status.label} tone={status.tone} />
          <Badge
            label={event.results_published ? 'Results published' : 'Not published yet'}
            tone={event.results_published ? 'success' : 'warning'}
          />
        </View>
      </View>

      {!canEnter ? (
        <Notice
          type="warning"
          message="Results can be entered after you close registration or mark the race as finished."
        >
          <Button title="Open the event" variant="outline" onPress={() => router.push(`/manage/${event.id}`)} />
        </Notice>
      ) : null}

      {message ? <Notice type={message.type} message={message.text} /> : null}

      <View style={styles.columns}>
        <View style={styles.formColumn}>
          <FadeIn>
            <Card title="Enter a result">
              <TextField
                ref={bibRef}
                label="Bib number"
                icon={Hash}
                value={bib}
                onChangeText={edit((value) => setBib(value.replace(/\D/g, '').slice(0, 5)))}
                error={errors.bib}
                hint={bibHint}
                placeholder="001"
                keyboardType="number-pad"
                returnKeyType="next"
                onSubmitEditing={() => timeRef.current?.focus()}
                editable={canEnter}
              />
              <View style={styles.chips}>
                {RESULT_STATUSES.map((item) => (
                  <Chip
                    key={item.value}
                    label={item.label}
                    selected={resultStatus === item.value}
                    onPress={edit(() => setResultStatus(item.value))}
                    disabled={!canEnter}
                  />
                ))}
              </View>
              {resultStatus === 'finished' ? (
                <TextField
                  ref={timeRef}
                  label="Finish time"
                  icon={Timer}
                  value={time}
                  onChangeText={edit((value) => setTime(value.replace(/[^\d:]/g, '').slice(0, 8)))}
                  error={errors.time}
                  hint="Minutes:seconds (27:45) or hours:minutes:seconds (1:02:03)."
                  placeholder="27:45"
                  keyboardType="numbers-and-punctuation"
                  returnKeyType="done"
                  onSubmitEditing={handleSave}
                  editable={canEnter}
                />
              ) : null}
              <Button
                title={existing ? 'Update result' : 'Save result'}
                icon={Check}
                onPress={handleSave}
                loading={busy === 'save'}
                disabled={!canEnter || (busy !== null && busy !== 'save')}
              />
              {existing ? (
                <Button
                  title="Remove result"
                  icon={Trash2}
                  variant="danger"
                  onPress={handleRemove}
                  loading={busy === 'remove'}
                  disabled={busy !== null && busy !== 'remove'}
                />
              ) : null}
            </Card>
          </FadeIn>

          <FadeIn delay={60}>
            <Card title="Publish">
              <Text style={styles.text}>
                {withResults.length} of {plural(active.length, 'runner')} have a result.{' '}
                {event.results_published
                  ? 'Runners can see the leaderboard. Corrections show up right away.'
                  : 'Runners see the leaderboard only after you publish.'}
              </Text>
              {event.results_published ? (
                <>
                  <Button
                    title="View leaderboard"
                    icon={Trophy}
                    variant="secondary"
                    onPress={() => router.push(`/results/${event.id}`)}
                  />
                  <Button
                    title="Hide results"
                    icon={EyeOff}
                    variant="outline"
                    onPress={() => handlePublish(false)}
                    loading={busy === 'publish'}
                    disabled={busy !== null && busy !== 'publish'}
                  />
                </>
              ) : (
                <Button
                  title="Publish results"
                  icon={Send}
                  onPress={() => handlePublish(true)}
                  loading={busy === 'publish'}
                  disabled={!canEnter || withResults.length === 0 || (busy !== null && busy !== 'publish')}
                />
              )}
            </Card>
          </FadeIn>
        </View>

        <View style={styles.listColumn}>
          <FadeIn delay={120}>
            <Card title="Runners">
              {categories.length === 0 ? (
                <Text style={styles.text}>No active registrations in this event.</Text>
              ) : null}
              {categories.map((category) => (
                <View key={category.category_id} style={styles.category}>
                  <Text style={styles.categoryName}>{category.name}</Text>
                  {category.rows.map(({ participant, result, place }) => (
                    <Pressable
                      key={participant.id}
                      onPress={() => pick(participant)}
                      disabled={!canEnter}
                      accessibilityRole="button"
                      accessibilityLabel={`Bib ${formatBib(participant.bib_number)}, ${participant.runner?.full_name}, edit result`}
                      style={({ hovered, pressed }) => [
                        styles.row,
                        (hovered || pressed) && styles.rowHover,
                        bibRunner?.id === participant.id && styles.rowSelected,
                      ]}
                    >
                      <Text style={styles.place}>{place ?? '–'}</Text>
                      <View style={styles.rowText}>
                        <Text style={styles.rowName} numberOfLines={1}>
                          {participant.runner?.full_name || 'Runner'}
                        </Text>
                        <Text style={styles.rowMeta}>Bib {formatBib(participant.bib_number)}</Text>
                      </View>
                      {result ? (
                        result.result_status === 'finished' ? (
                          <Text style={styles.time}>{formatFinishTime(result.finish_time)}</Text>
                        ) : (
                          <Badge label={resultLabel(result.result_status, { short: true })} tone="neutral" />
                        )
                      ) : (
                        <Text style={styles.noResult}>No result</Text>
                      )}
                    </Pressable>
                  ))}
                </View>
              ))}
            </Card>
          </FadeIn>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.sm,
  },
  title: {
    ...type.title,
    color: colors.text,
  },
  badges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  // Side by side on wide screens, stacked on phones (the form first).
  columns: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xl,
    alignItems: 'flex-start',
  },
  formColumn: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 320,
    minWidth: 0,
    gap: spacing.xl,
  },
  listColumn: {
    flexGrow: 2,
    flexShrink: 1,
    flexBasis: 420,
    minWidth: 0,
    gap: spacing.xl,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  text: {
    ...type.body,
    color: colors.textSecondary,
  },
  category: {
    gap: spacing.xs,
  },
  categoryName: {
    ...type.overline,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    marginHorizontal: -spacing.sm,
    borderRadius: radius.md,
  },
  rowHover: {
    backgroundColor: colors.subtle,
  },
  rowSelected: {
    backgroundColor: colors.primarySoft,
  },
  place: {
    ...type.bodyStrong,
    color: colors.textSecondary,
    width: 28,
    textAlign: 'center',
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
  time: {
    ...type.bodyStrong,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  noResult: {
    ...type.caption,
    color: colors.textTertiary,
  },
});
