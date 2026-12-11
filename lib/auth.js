// Auth context: session, profile, and account actions (log in, sign up, log
// out, profile, change/forgot password, delete account) via useAuth().
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from './supabase';
import { forgetAllTickets } from './tickets';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState(null);
  // True during password recovery: the code creates a session before the new
  // password is saved, so the root layout keeps the reset screen open.
  const [recovering, setRecovering] = useState(false);

  // Restores the saved session on start and follows every auth change.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
      // An expired or remotely ended session must not leave saved tickets for the next user.
      if (event === 'SIGNED_OUT') forgetAllTickets();
      setSession(newSession);
      setSessionChecked(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user?.id ?? null;

  const fetchProfile = useCallback(async () => {
    if (!userId) return { data: null, error: null };
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, contact_number, emergency_contact_name, emergency_contact_number, role')
      .eq('id', userId)
      .single();
    if (!error) {
      setProfile(data);
      setProfileError(null);
    }
    return { data, error };
  }, [userId]);

  // Load the profile whenever a different user logs in.
  useEffect(() => {
    setProfile(null);
    setProfileError(null);
    if (!userId) return;
    fetchProfile().then(({ error }) => {
      if (error) setProfileError(error);
    });
  }, [userId, fetchProfile]);

  const signIn = useCallback((email, password) => {
    setRecovering(false); // a normal log in always opens the app
    return supabase.auth.signInWithPassword({ email: email.trim(), password });
  }, []);

  // The handle_new_user trigger copies full_name into the profile.
  const signUp = useCallback(({ email, password, fullName }) => {
    return supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: fullName.trim() } },
    });
  }, []);

  // Logs out on this device only and removes its saved tickets.
  const signOut = useCallback(async () => {
    await forgetAllTickets();
    return supabase.auth.signOut({ scope: 'local' });
  }, []);

  // Only these four columns are updatable by users (03_security.sql).
  const updateProfile = useCallback(
    async (fields) => {
      const { data, error } = await supabase
        .from('profiles')
        .update(fields)
        .eq('id', userId)
        .select('id, full_name, contact_number, emergency_contact_name, emergency_contact_number, role')
        .single();
      if (!error) setProfile(data);
      return { error };
    },
    [userId]
  );

  // Verifies the current password before changing it.
  const changePassword = useCallback(
    async (currentPassword, newPassword) => {
      const email = session?.user?.email;
      const check = await supabase.auth.signInWithPassword({ email, password: currentPassword });
      if (check.error) {
        if (check.error.code === 'invalid_credentials') {
          return { error: { message: 'Your current password is not correct.' } };
        }
        return { error: check.error };
      }
      // Required by the "Require current password when changing password"
      // Auth setting.
      const { error } = await supabase.auth.updateUser({
        password: newPassword,
        current_password: currentPassword,
      });
      return { error };
    },
    [session]
  );

  // Password recovery: emails a 6-digit code (the template must include
  // {{ .Token }}). Unknown emails get the same response, so accounts cannot be
  // discovered this way.
  const sendResetCode = useCallback((email) => {
    return supabase.auth.resetPasswordForEmail(email.trim());
  }, []);

  // Verifies the one-time code, which signs the user in.
  const verifyResetCode = useCallback(async (email, code) => {
    setRecovering(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code, type: 'recovery' });
    if (error) setRecovering(false);
    return { error };
  }, []);

  // Saves the new password using the recovery session.
  const saveNewPassword = useCallback((password) => {
    return supabase.auth.updateUser({ password });
  }, []);

  // finishRecovery opens the app; cancelRecovery signs out again.
  const finishRecovery = useCallback(() => setRecovering(false), []);
  const cancelRecovery = useCallback(async () => {
    await supabase.auth.signOut({ scope: 'local' });
    setRecovering(false);
  }, []);

  // delete_my_account() removes the account and its data, then the local
  // session is cleared.
  const deleteAccount = useCallback(async () => {
    const { error } = await supabase.rpc('delete_my_account');
    if (error) return { error };
    await forgetAllTickets();
    await supabase.auth.signOut({ scope: 'local' });
    return { error: null };
  }, []);

  // Ready once the session is checked and, if logged in, the profile loaded.
  const ready = sessionChecked && (!userId || profile !== null || profileError !== null);

  const value = useMemo(
    () => ({
      ready,
      session,
      user: session?.user ?? null,
      profile,
      profileError,
      isOrganizer: profile?.role === 'organizer',
      refreshProfile: fetchProfile,
      signIn,
      signUp,
      signOut,
      updateProfile,
      changePassword,
      deleteAccount,
      recovering,
      sendResetCode,
      verifyResetCode,
      saveNewPassword,
      finishRecovery,
      cancelRecovery,
    }),
    [
      ready,
      session,
      profile,
      profileError,
      fetchProfile,
      signIn,
      signUp,
      signOut,
      updateProfile,
      changePassword,
      deleteAccount,
      recovering,
      sendResetCode,
      verifyResetCode,
      saveNewPassword,
      finishRecovery,
      cancelRecovery,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>.');
  return value;
}
