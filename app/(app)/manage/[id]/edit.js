// Edit event: the New event form, prefilled. Drafts, published, and closed
// events only.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback } from 'react';
import EventForm from '../../../../components/EventForm';
import { ErrorView, LoadingView } from '../../../../components/StateViews';
import { friendlyError } from '../../../../lib/errors';
import { fetchEvent, saveEvent } from '../../../../lib/events';
import { setFlash } from '../../../../lib/flash';
import { useLoader } from '../../../../lib/useLoader';

export default function EditEventScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const load = useCallback(() => fetchEvent(id), [id]);
  const { data: event, error, loading, reload } = useLoader(load);

  async function handleSave(values) {
    const { error: saveError, problems } = await saveEvent({ eventId: id, ...values });
    if (saveError) return friendlyError(saveError);
    if (problems.length) setFlash(`Saved, but: ${problems.join(' ')}`, 'warning');
    else setFlash('Changes saved.');
    if (router.canGoBack()) router.back();
    else router.replace(`/manage/${id}`);
    return null;
  }

  if (loading) return <LoadingView />;
  if (!event) return <ErrorView message={friendlyError(error)} onRetry={reload} />;
  return <EventForm event={event} submitLabel="Save changes" onSave={handleSave} />;
}
