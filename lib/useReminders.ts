import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useApp } from './app';
import { checkMonthlyUnusedReminder, clearUserReminders, setReminders } from './notifications';

// Check on open/resume and hourly while active; no closed-app delivery guarantee.
export function useReminders() {
  const { userId, profile, loaded, supabase } = useApp();
  const enabled = profile?.notifications === true;
  const ready = loaded && profile?.onboarded === true;
  useEffect(() => {
    if (!ready) return;
    let active = true;
    let running = false;
    const check = async () => {
      if (!active || running) return;
      running = true;
      try {
        await setReminders(enabled, userId, false);
        if (enabled && active) await checkMonthlyUnusedReminder(userId, supabase, () => active);
      } catch (error) { console.warn('Could not check ShelfLife reminders', error); }
      finally { running = false; }
    };
    void check();
    const listener = AppState.addEventListener('change', (state) => { if (state === 'active') void check(); });
    const timer = setInterval(() => { if (AppState.currentState === 'active') void check(); }, 3600000);
    return () => { active = false; listener.remove(); clearInterval(timer); };
  }, [ready, enabled, userId, supabase]);
  useEffect(() => () => { void clearUserReminders(userId).catch((error) => console.warn('Could not clear account reminders', error)); }, [userId]);
}
