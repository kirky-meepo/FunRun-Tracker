// Runner's optional team name on the registration page. The organizer can
// search and mark a whole team paid by it; an empty name removes it.
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { friendlyError } from '../lib/errors';
import { setTeamName } from '../lib/registrations';
import { colors, type } from '../lib/theme';
import { LIMITS } from '../lib/validation';
import Button from './Button';
import Card from './Card';
import { Users } from './icons';
import Notice from './Notice';
import TextField from './TextField';

export default function TeamCard({ registrationId, teamName, onSaved }) {
  const [value, setValue] = useState(teamName || '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const unchanged = value.trim() === (teamName || '');

  async function save() {
    setBusy(true);
    setMessage(null);
    const { error } = await setTeamName(registrationId, value);
    setBusy(false);
    if (error) {
      setMessage({ type: 'error', text: friendlyError(error) });
      return;
    }
    setMessage({ type: 'success', text: value.trim() ? 'Team name saved.' : 'Team name removed.' });
    onSaved?.();
  }

  return (
    <Card title="Team (optional)">
      <Text style={styles.hint}>
        Running with friends or family? Use the same team name and the organizer can find you together.
      </Text>
      <TextField
        icon={Users}
        value={value}
        onChangeText={setValue}
        placeholder="Team name"
        maxLength={LIMITS.teamName}
        autoCorrect={false}
      />
      {message ? <Notice type={message.type} message={message.text} /> : null}
      <Button title="Save team name" variant="secondary" onPress={save} loading={busy} disabled={unchanged} />
    </Card>
  );
}

const styles = StyleSheet.create({
  hint: {
    ...type.caption,
    color: colors.textSecondary,
  },
});
