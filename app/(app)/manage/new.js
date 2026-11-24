// New event: saves a draft and opens its event page.
import { useRouter } from 'expo-router';
import EventForm from '../../../components/EventForm';
import { friendlyError } from '../../../lib/errors';
import { saveEvent } from '../../../lib/events';
import { setFlash } from '../../../lib/flash';

export default function NewEventScreen() {
  const router = useRouter();

  async function handleSave(values) {
    const { data, error, problems } = await saveEvent({ eventId: null, ...values });
    if (error) return friendlyError(error);
    if (problems.length) setFlash(`The draft was saved, but: ${problems.join(' ')}`, 'warning');
    else setFlash('Draft saved. Publish it when you are ready for runners to register.');
    router.replace(`/manage/${data.id}`);
    return null;
  }

  return <EventForm isNew submitLabel="Save draft" onSave={handleSave} />;
}
