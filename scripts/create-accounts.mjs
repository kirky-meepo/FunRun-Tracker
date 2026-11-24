// npm run accounts: creates the demo and test accounts (password:
// TEST_ACCOUNTS_PASSWORD in .env) and fills in complete profiles. Idempotent.
// New accounts are runners; supabase/06_seed.sql promotes the organizers.
// Requires "Confirm email" to be off.

import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const password = process.env.TEST_ACCOUNTS_PASSWORD;

if (!url || !publishableKey || !password) {
  console.error(
    'Missing values in .env: EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY, and TEST_ACCOUNTS_PASSWORD are all required.'
  );
  process.exit(1);
}

// example.com is reserved, so no real mailbox is ever used.
const accounts = [
  // Demo accounts.
  { email: 'demo.organizer@example.com', fullName: 'Demo Organizer' },
  { email: 'demo.runner1@example.com', fullName: 'Juan Dela Cruz' },
  { email: 'demo.runner2@example.com', fullName: 'Maria Santos' },
  { email: 'demo.runner3@example.com', fullName: 'Jose Reyes' },
  { email: 'demo.runner4@example.com', fullName: 'Ana Garcia' },
  { email: 'demo.runner5@example.com', fullName: 'Mark Villanueva' },
  { email: 'demo.runner6@example.com', fullName: 'Kristine Ramos' },

  // Test accounts (npm run test:db).
  { email: 'test.organizer1@example.com', fullName: 'Test Organizer One' },
  { email: 'test.organizer2@example.com', fullName: 'Test Organizer Two' },
  { email: 'test.runner1@example.com', fullName: 'Test Runner One' },
  { email: 'test.runner2@example.com', fullName: 'Test Runner Two' },
  { email: 'test.runner3@example.com', fullName: 'Test Runner Three' },
];

let failures = 0;

for (const [index, account] of accounts.entries()) {
  // A separate client per account, with nothing saved to disk.
  const supabase = createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let result = await supabase.auth.signUp({
    email: account.email,
    password,
    options: { data: { full_name: account.fullName } },
  });
  let outcome = 'created';

  if (result.error?.code === 'user_already_exists') {
    result = await supabase.auth.signInWithPassword({ email: account.email, password });
    outcome = 'already existed';
  }

  if (result.error) {
    console.error(`FAILED           ${account.email}: ${result.error.message}`);
    failures += 1;
    continue;
  }

  if (!result.data.session) {
    console.error(
      `FAILED           ${account.email}: created, but not signed in. Turn off "Confirm email" and run this again.`
    );
    failures += 1;
    continue;
  }

  // Unique made-up numbers in the stored format (+639XXXXXXXXX).
  const number = String(index + 1).padStart(2, '0');
  const { error: profileError } = await supabase
    .from('profiles')
    .update({
      full_name: account.fullName,
      contact_number: `+6391755501${number}`,
      emergency_contact_name: 'Emergency Contact',
      emergency_contact_number: `+6391855501${number}`,
    })
    .eq('id', result.data.user.id);

  if (profileError) {
    console.error(`FAILED           ${account.email}: profile not saved: ${profileError.message}`);
    failures += 1;
  } else {
    console.log(`${outcome.padEnd(16)} ${account.email}`);
  }

  // Ends only this local session.
  await supabase.auth.signOut({ scope: 'local' });
}

if (failures > 0) {
  console.error(`\n${failures} account(s) failed.`);
  process.exit(1);
}

console.log('\nAll accounts are ready. Next: run supabase/06_seed.sql in the SQL editor.');
