// "Announcements" card. Runners (registered) see the list and nothing when it
// is empty; the organizer (canPost) also writes and deletes. It loads its own
// data, so a screen only needs <Announcements eventId={...} />. Shown in the
// app only: nothing is sent to phones.
import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { deleteAnnouncement, fetchAnnouncements, postAnnouncement } from '../lib/announcements';
import { confirmAction } from '../lib/confirm';
import { friendlyError } from '../lib/errors';
import { formatDateTime } from '../lib/format';
import { colors, radius, spacing, type } from '../lib/theme';
import { useLoader } from '../lib/useLoader';
import Button from './Button';
import Card from './Card';
import { Megaphone, Send, Trash2 } from './icons';
import Notice from './Notice';
import TextField from './TextField';

const MAX_LENGTH = 500;

export default function Announcements({ eventId, canPost = false }) {
  const load = useCallback(() => fetchAnnouncements(eventId), [eventId]);
  const { data, reload } = useLoader(load);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const items = data || [];

  if (!canPost && items.length === 0) return null;

  async function post() {
    setMessage(null);
    setBusy(true);
    const { error } = await postAnnouncement(eventId, text.trim());
    setBusy(false);
    if (error) {
      setMessage({ type: 'error', text: friendlyError(error) });
      return;
    }
    setText('');
    reload();
  }

  async function remove(item) {
    setMessage(null);
    const ok = await confirmAction({
      title: 'Delete this announcement?',
      message: 'Runners will no longer see it.',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await deleteAnnouncement(item.id);
    if (error) setMessage({ type: 'error', text: friendlyError(error) });
    else reload();
  }

  return (
    <Card title="Announcements">
      {canPost ? (
        <View style={styles.form}>
          <TextField
            icon={Megaphone}
            value={text}
            onChangeText={setText}
            placeholder="Message for the registered runners"
            maxLength={MAX_LENGTH}
            multiline
            hint={`Runners see it in the app. ${text.length}/${MAX_LENGTH}`}
          />
          <Button title="Post announcement" icon={Send} onPress={post} loading={busy} disabled={!text.trim()} />
        </View>
      ) : null}
      {message ? <Notice type={message.type} message={message.text} /> : null}
      {items.map((item) => (
        <View key={item.id} style={styles.item}>
          <View style={styles.itemText}>
            <Text style={styles.when}>{formatDateTime(item.created_at)}</Text>
            <Text style={styles.body}>{item.body}</Text>
          </View>
          {canPost ? (
            <Button title="Delete" icon={Trash2} variant="outline" onPress={() => remove(item)} />
          ) : null}
        </View>
      ))}
      {canPost && items.length === 0 ? (
        <Text style={styles.when}>No announcements yet. Use this for a delay, a route change, or weather news.</Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: spacing.md,
  },
  item: {
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.canvas,
  },
  itemText: {
    gap: 2,
  },
  when: {
    ...type.caption,
    color: colors.textSecondary,
  },
  body: {
    ...type.body,
    color: colors.text,
  },
});
