// Raffle prizes (organizers): add prizes, draw winners on race day, redraw a
// no-show, and mark prizes as claimed. The pick is made by draw_prize() in the
// database; this screen only asks for it.
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Badge from '../../../../components/Badge';
import Button from '../../../../components/Button';
import Card from '../../../../components/Card';
import FadeIn from '../../../../components/FadeIn';
import { Check, Dices, Gift, Hash, Plus, Trash2, Trophy, Undo2 } from '../../../../components/icons';
import Notice from '../../../../components/Notice';
import Screen from '../../../../components/Screen';
import { EmptyView, ErrorView, LoadingView } from '../../../../components/StateViews';
import TextField from '../../../../components/TextField';
import { confirmAction } from '../../../../lib/confirm';
import { friendlyError } from '../../../../lib/errors';
import { fetchEvent } from '../../../../lib/events';
import { formatBib, plural } from '../../../../lib/format';
import { fetchParticipants } from '../../../../lib/participants';
import { addPrizes, deletePrize, drawPrize, fetchPrizes, setPrizeClaimed } from '../../../../lib/prizes';
import { colors, spacing, type } from '../../../../lib/theme';
import { useLoader } from '../../../../lib/useLoader';
import { LIMITS } from '../../../../lib/validation';

const MAX_QUANTITY = 20;

async function loadPage(eventId) {
  const [eventResult, participantsResult, prizesResult] = await Promise.all([
    fetchEvent(eventId),
    fetchParticipants(eventId),
    fetchPrizes(eventId),
  ]);
  if (eventResult.error) return eventResult;
  if (participantsResult.error) return { data: null, error: participantsResult.error };
  if (prizesResult.error) return { data: null, error: prizesResult.error };
  return {
    data: { event: eventResult.data, participants: participantsResult.data, prizes: prizesResult.data },
    error: null,
  };
}

// Why drawing is not possible yet (same rules as draw_prize), or null.
function drawBlockedReason(event) {
  if (event.status === 'cancelled') return 'This event was cancelled.';
  if (event.status !== 'closed' && event.status !== 'completed') {
    return 'Close registration first, then draw on race day.';
  }
  if (new Date(event.start_at).getTime() > Date.now()) return 'Drawing opens when the race starts.';
  return null;
}

// One prize. `busy` is the "<prize id>:<action>" of the request in progress.
function PrizeCard({ prize, canDraw, busy, onDraw, onRedraw, onClaim, onRemove }) {
  const drawn = prize.winner_bib !== null;
  const claimed = !!prize.claimed_at;
  const isBusy = (action) => busy === `${prize.prize_id}:${action}`;
  const locked = busy !== null;

  return (
    <Card>
      <View style={styles.prizeTop}>
        <View style={styles.prizeText}>
          <Text style={styles.prizeName}>{prize.name}</Text>
          {prize.sponsor ? <Text style={styles.sponsor}>Sponsored by {prize.sponsor}</Text> : null}
        </View>
        {claimed ? (
          <Badge label="Claimed" tone="success" />
        ) : (
          <Badge label={drawn ? 'Winner drawn' : 'Not drawn'} tone={drawn ? 'info' : 'neutral'} />
        )}
      </View>

      {drawn ? (
        <>
          <View style={styles.winner}>
            <Trophy size={20} color={colors.primaryStrong} />
            <Text style={styles.winnerText}>
              #{formatBib(prize.winner_bib)} {prize.winner_name || 'Runner'}
            </Text>
          </View>
          {prize.redraw_count > 0 ? (
            <Badge label={`Redrawn ${plural(prize.redraw_count, 'time')}`} tone="warning" />
          ) : null}
          <View style={styles.actions}>
            <Button
              title={claimed ? 'Undo claimed' : 'Mark as claimed'}
              icon={claimed ? Undo2 : Check}
              variant="secondary"
              onPress={() => onClaim(prize)}
              loading={isBusy('claim')}
              disabled={locked && !isBusy('claim')}
              style={styles.grow}
            />
            {!claimed ? (
              <Button
                title="Redraw"
                icon={Dices}
                variant="outline"
                onPress={() => onRedraw(prize)}
                loading={isBusy('draw')}
                disabled={!canDraw || (locked && !isBusy('draw'))}
                style={styles.grow}
              />
            ) : null}
          </View>
        </>
      ) : claimed ? (
        // The database keeps a claimed prize final, even after its winner deleted their account.
        <Text style={styles.sponsor}>The winner claimed this prize, then deleted their account.</Text>
      ) : (
        <View style={styles.actions}>
          <Button
            title="Draw winner"
            icon={Dices}
            onPress={() => onDraw(prize)}
            loading={isBusy('draw')}
            disabled={!canDraw || (locked && !isBusy('draw'))}
            style={styles.grow}
          />
          <Button
            title="Remove"
            icon={Trash2}
            variant="danger"
            onPress={() => onRemove(prize)}
            loading={isBusy('remove')}
            disabled={locked && !isBusy('remove')}
          />
        </View>
      )}
    </Card>
  );
}

export default function PrizesScreen() {
  const { id } = useLocalSearchParams();
  const load = useCallback(() => loadPage(id), [id]);
  const { data, error, loading, refreshing, refresh, reload } = useLoader(load);

  const [name, setName] = useState('');
  const [sponsor, setSponsor] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [result, setResult] = useState(null); // the winner just drawn
  const [busy, setBusy] = useState(null); // 'add' or '<prize id>:<action>'

  if (loading) return <LoadingView />;
  if (!data) return <ErrorView message={friendlyError(error)} onRetry={reload} />;

  const { event, participants, prizes } = data;
  const blockedReason = drawBlockedReason(event);
  // Same people draw_prize() accepts: registered, checked in, not unpaid.
  const checkedIn = participants.filter(
    (p) => p.status === 'registered' && p.checked_in_at && p.payment_status !== 'unpaid'
  ).length;

  function edit(setter) {
    return (value) => {
      setter(value);
      setErrors({});
      setMessage(null);
    };
  }

  // One request at a time. Reloads either way, so a prize another device
  // already changed shows its real state next to the error.
  async function run(key, request, onSuccess) {
    setBusy(key);
    const { data: row, error: requestError } = await request();
    setBusy(null);
    if (requestError) setMessage({ type: 'error', text: friendlyError(requestError) });
    else onSuccess?.(row);
    reload();
  }

  async function handleAdd() {
    setMessage(null);
    const count = Number(quantity);
    const found = {};
    if (!name.trim()) found.name = 'Enter the prize name.';
    if (!Number.isInteger(count) || count < 1 || count > MAX_QUANTITY) {
      found.quantity = `Enter a number from 1 to ${MAX_QUANTITY}.`;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    await run('add', () => addPrizes(event.id, name.trim(), sponsor.trim(), count), () => {
      setMessage({ type: 'success', text: `Added ${plural(count, 'prize')}: ${name.trim()}.` });
      setName('');
      setSponsor('');
      setQuantity('1');
    });
  }

  async function handleDraw(prize, redraw) {
    setMessage(null);
    setResult(null);
    if (redraw) {
      const ok = await confirmAction({
        title: `Redraw "${prize.name}"?`,
        message: `#${formatBib(prize.winner_bib)} ${prize.winner_name || 'The current winner'} is replaced by a new random winner. The current winner is skipped for every prize in this event.`,
        confirmLabel: 'Redraw',
        destructive: true,
      });
      if (!ok) return;
    }
    await run(`${prize.prize_id}:draw`, () => drawPrize(prize.prize_id, redraw), (row) => {
      const winner = participants.find((p) => p.id === row.winner_registration_id);
      if (winner) {
        setResult({ prizeName: prize.name, bib: winner.bib_number, name: winner.runner?.full_name || 'Runner' });
      } else {
        setMessage({ type: 'success', text: 'The winner was drawn.' });
      }
    });
  }

  async function handleClaim(prize) {
    setMessage(null);
    setResult(null);
    const claimed = !prize.claimed_at;
    await run(`${prize.prize_id}:claim`, () => setPrizeClaimed(prize.prize_id, claimed), () =>
      setMessage({ type: 'success', text: claimed ? 'Marked as claimed.' : 'Claim undone.' })
    );
  }

  async function handleRemove(prize) {
    setMessage(null);
    setResult(null);
    const ok = await confirmAction({
      title: `Remove "${prize.name}"?`,
      message: 'The prize is deleted from this event.',
      confirmLabel: 'Remove prize',
      destructive: true,
    });
    if (!ok) return;
    await run(`${prize.prize_id}:remove`, () => deletePrize(prize.prize_id), () =>
      setMessage({ type: 'success', text: 'Prize removed.' })
    );
  }

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <View>
        <Text style={styles.title}>{event.name}</Text>
        <Text style={styles.subtitle}>Raffle prizes</Text>
      </View>

      {message ? <Notice type={message.type} message={message.text} /> : null}

      {result ? (
        <FadeIn>
          <Card style={styles.resultCard}>
            <Text style={styles.resultLabel}>Winner of {result.prizeName}</Text>
            <Text style={styles.resultBib}>#{formatBib(result.bib)}</Text>
            <Text style={styles.resultName}>{result.name}</Text>
          </Card>
        </FadeIn>
      ) : null}

      <Card title="Raffle draw">
        <Text style={styles.text}>
          {plural(checkedIn, 'runner')} {checkedIn === 1 ? 'is' : 'are'} checked in.
          {checkedIn === 0 ? ' Use Scan > Race-day check-in first.' : ''}
        </Text>
        <Text style={styles.hint}>
          Only checked-in runners can win, and each runner wins one prize. The winner is picked at random by the
          database.
        </Text>
        {prizes.length > 0 && blockedReason ? <Notice type="info" message={blockedReason} /> : null}
      </Card>

      {prizes.length === 0 ? (
        <Card>
          <EmptyView icon={Gift} title="No prizes yet" message="Add the first prize below." />
        </Card>
      ) : (
        prizes.map((prize) => (
          <PrizeCard
            key={prize.prize_id}
            prize={prize}
            canDraw={!blockedReason}
            busy={busy}
            onDraw={(item) => handleDraw(item, false)}
            onRedraw={(item) => handleDraw(item, true)}
            onClaim={handleClaim}
            onRemove={handleRemove}
          />
        ))
      )}

      {event.status === 'cancelled' ? (
        <Notice type="warning" message="This event was cancelled, so prizes can no longer be added." />
      ) : (
        <Card title="Add a prize">
          <TextField
            label="Prize name"
            icon={Gift}
            value={name}
            onChangeText={edit(setName)}
            error={errors.name}
            placeholder="Smartphone"
            maxLength={LIMITS.prizeName}
            returnKeyType="next"
          />
          <TextField
            label="Sponsor (optional)"
            value={sponsor}
            onChangeText={edit(setSponsor)}
            placeholder="Name of the sponsor"
            maxLength={LIMITS.prizeSponsor}
            returnKeyType="next"
          />
          <TextField
            label="How many?"
            icon={Hash}
            value={quantity}
            onChangeText={edit((value) => setQuantity(value.replace(/\D/g, '').slice(0, 2)))}
            error={errors.quantity}
            hint={`1 to ${MAX_QUANTITY} identical prizes at once. An event can have up to 50 prizes.`}
            keyboardType="number-pad"
            returnKeyType="done"
            onSubmitEditing={handleAdd}
          />
          <Button
            title="Add"
            icon={Plus}
            onPress={handleAdd}
            loading={busy === 'add'}
            disabled={busy !== null && busy !== 'add'}
          />
        </Card>
      )}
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
  text: {
    ...type.body,
    color: colors.text,
  },
  hint: {
    ...type.caption,
    color: colors.textSecondary,
  },
  prizeTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  prizeText: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  prizeName: {
    ...type.heading,
    color: colors.text,
  },
  sponsor: {
    ...type.caption,
    color: colors.textSecondary,
  },
  winner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  winnerText: {
    ...type.bodyStrong,
    color: colors.text,
    flexShrink: 1,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  grow: {
    flexGrow: 1,
  },
  resultCard: {
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  resultLabel: {
    ...type.overline,
    color: colors.primaryStrong,
    textAlign: 'center',
  },
  resultBib: {
    ...type.numberXL,
    color: colors.primaryStrong,
  },
  resultName: {
    ...type.heading,
    color: colors.text,
    textAlign: 'center',
  },
});
