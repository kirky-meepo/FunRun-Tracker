// Edit registration (FR-08): change category or shirt size before the
// deadline; the bib stays. update_registration() checks slots and payment.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import Button from '../../../../components/Button';
import Card from '../../../../components/Card';
import CategoryPicker from '../../../../components/CategoryPicker';
import { Check } from '../../../../components/icons';
import Notice from '../../../../components/Notice';
import Screen from '../../../../components/Screen';
import ShirtSizePicker from '../../../../components/ShirtSizePicker';
import { ErrorView, LoadingView } from '../../../../components/StateViews';
import { friendlyError } from '../../../../lib/errors';
import { fetchEvent } from '../../../../lib/events';
import { setFlash } from '../../../../lib/flash';
import { fetchRegistration, updateRegistration } from '../../../../lib/registrations';
import { canEditRegistration } from '../../../../lib/status';
import { useLoader } from '../../../../lib/useLoader';

async function loadEditPage(registrationId) {
  const registrationResult = await fetchRegistration(registrationId);
  if (registrationResult.error) return registrationResult;
  const eventResult = await fetchEvent(registrationResult.data.event_id);
  if (eventResult.error) return eventResult;
  return { data: { registration: registrationResult.data, event: eventResult.data }, error: null };
}

// Explains how the payment status changes, using the same rule as the database.
function paymentNote(registration, newCategory) {
  if (!newCategory || newCategory.category_id === registration.category_id) return '';
  const newFee = Number(newCategory.fee);
  if (newFee === 0) return 'This category is free, so no payment is needed.';
  if (registration.payment_status === 'not_required') {
    return 'This category has a fee, so your payment status will change to Unpaid.';
  }
  return '';
}

export default function EditRegistrationScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const load = useCallback(() => loadEditPage(id), [id]);
  const { data, error, loading, reload } = useLoader(load);

  const [categoryId, setCategoryId] = useState(null);
  const [shirtSize, setShirtSize] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  // Start from the current choices once they are loaded.
  useEffect(() => {
    if (data && categoryId === null) {
      setCategoryId(data.registration.category_id);
      setShirtSize(data.registration.shirt_size);
    }
  }, [data, categoryId]);

  if (loading) return <LoadingView />;
  if (!data) return <ErrorView message={friendlyError(error)} onRetry={reload} />;

  const { registration, event } = data;
  const editable = canEditRegistration(registration, registration.event);
  const unchanged = categoryId === registration.category_id && shirtSize === registration.shirt_size;
  const newCategory = event.categories.find((category) => category.category_id === categoryId);
  // The database refuses a paid runner's switch to a category with another fee.
  const paid = registration.payment_status === 'paid';
  const lockedIds = paid
    ? event.categories
        .filter(
          (category) =>
            category.category_id !== registration.category_id &&
            Number(category.fee) !== Number(registration.paid_amount)
        )
        .map((category) => category.category_id)
    : [];

  async function handleSave() {
    setMessage('');
    setBusy(true);
    const { error: saveError } = await updateRegistration(registration.id, categoryId, shirtSize);
    if (saveError) {
      setMessage(friendlyError(saveError));
      setBusy(false);
      reload();
      return;
    }
    setFlash('Your registration was updated.');
    if (router.canGoBack()) router.back();
    else router.replace(`/registration/${registration.id}`);
  }

  return (
    <Screen
      footer={
        <Button
          title="Save changes"
          icon={Check}
          onPress={handleSave}
          loading={busy}
          disabled={!editable || unchanged}
        />
      }
    >
      {!editable ? (
        <Notice type="error" message="This registration can no longer be changed (deadline passed, registration closed, or kit already claimed)." />
      ) : null}
      {paid && editable ? (
        <Notice
          type="info"
          message="You already paid for this category. To switch to a category with a different fee, ask the organizer to undo your payment first."
        />
      ) : null}
      <Notice type="error" message={message} />

      <Card title="Race category">
        <CategoryPicker
          categories={event.categories}
          value={categoryId}
          currentCategoryId={registration.category_id}
          lockedIds={lockedIds}
          onChange={(value) => {
            setCategoryId(value);
            setMessage('');
          }}
          onFullPress={() => setMessage('That category is full. Choose another category.')}
        />
      </Card>

      {paymentNote(registration, newCategory) ? <Notice type="info" message={paymentNote(registration, newCategory)} /> : null}

      <Card title="Shirt size">
        <ShirtSizePicker value={shirtSize} onChange={setShirtSize} />
      </Card>
    </Screen>
  );
}
