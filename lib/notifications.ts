import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { getSupabaseClient } from './supabase';
import { isDemoMode } from './demo/mode';
import { processMonthlyReminder, reminderTarget, ReminderTarget } from './monthlyReminder';

const CHANNEL = 'shelflife-reminders';
const DAILY_BODY = "Check what's expiring in your pantry before dinner.";
const WEEKLY_BODY = 'Swipe through your pantry so it stays up to date. It takes a minute.';
if (Platform.OS !== 'web') Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function notificationPermission(request = false) {
  if (Platform.OS === 'web' || isDemoMode()) return false;
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'ShelfLife reminders', importance: Notifications.AndroidImportance.DEFAULT });
  let permission = await Notifications.getPermissionsAsync();
  const allowed = () => permission.granted || permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  if (!allowed() && request && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  return allowed();
}

type Request = Pick<Notifications.NotificationRequest, 'identifier' | 'content'>;
function legacyReminder(request: Request) {
  const { title, body, data } = request.content;
  return !data?.feature && !data?.userId && ((title === 'ShelfLife' && body === DAILY_BODY && data?.screen === 'pantry') ||
    (title === 'Time for a quick check-in' && body === WEEKLY_BODY && data?.screen === 'checkin'));
}
function managedReminder(request: Request) {
  return /^shelflife\.(daily|weekly|monthly-unused)\./.test(request.identifier) || legacyReminder(request);
}
function owned(request: Request, userId: string) {
  return request.content.data?.userId === userId || legacyReminder(request);
}

export async function clearUserReminders(userId: string) {
  if (Platform.OS === 'web' || isDemoMode()) return;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(scheduled.filter((entry) => managedReminder(entry) && owned(entry, userId)).map((entry) => Notifications.cancelScheduledNotificationAsync(entry.identifier)));
  const presented = await Notifications.getPresentedNotificationsAsync();
  await Promise.all(presented.filter((entry) => managedReminder(entry.request) && owned(entry.request, userId)).map((entry) => Notifications.dismissNotificationAsync(entry.request.identifier)));
}

// Touch only ShelfLife's known reminders, keeping unrelated scheduled notifications.
export async function setReminders(on: boolean, userId: string, requestPermission = true): Promise<boolean> {
  if (Platform.OS === 'web' || isDemoMode()) return !on;
  if (!on) { await clearUserReminders(userId); return true; }
  if (!await notificationPermission(requestPermission)) return false;
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const obsolete = scheduled.filter((entry) => managedReminder(entry) && (legacyReminder(entry) || !owned(entry, userId)));
  await Promise.all(obsolete.map((entry) => Notifications.cancelScheduledNotificationAsync(entry.identifier)));
  const existing = new Set(scheduled.filter((entry) => !obsolete.includes(entry)).map((entry) => entry.identifier));
  const daily = `shelflife.daily.${userId}`;
  const weekly = `shelflife.weekly.${userId}`;
  if (!existing.has(daily)) await Notifications.scheduleNotificationAsync({
    identifier: daily,
    content: { title: 'ShelfLife', body: DAILY_BODY, data: { screen: 'pantry', userId, feature: 'daily' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 17, minute: 30, channelId: CHANNEL },
  });
  if (!existing.has(weekly)) await Notifications.scheduleNotificationAsync({
    identifier: weekly,
    content: { title: 'Time for a quick check-in', body: WEEKLY_BODY, data: { screen: 'checkin', userId, feature: 'weekly' } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: 1, hour: 11, minute: 0, channelId: CHANNEL },
  });
  return true;
}

export function checkMonthlyUnusedReminder(userId: string, client: ReturnType<typeof getSupabaseClient>, current: () => boolean) {
  if (Platform.OS === 'web' || isDemoMode()) return Promise.resolve('disabled');
  return processMonthlyReminder(userId, {
    current,
    permitted: () => notificationPermission(false),
    read: (key) => AsyncStorage.getItem(key),
    write: (key, value) => AsyncStorage.setItem(key, value),
    claim: async (month, timezone) => {
      const { data, error } = await client.rpc('claim_monthly_unused_reminder', { p_month: `${month}-01`, p_timezone: timezone });
      if (error) throw error;
      return data;
    },
    schedule: (identifier, content) => Notifications.scheduleNotificationAsync({ identifier, content, trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null }),
    complete: async (month, scheduled) => {
      const { error } = await client.rpc('complete_monthly_unused_reminder', { p_month: `${month}-01`, p_scheduled: scheduled });
      if (error) throw error;
    },
  });
}

const seen = new Set<string>();
// Subscribe after auth is restored. Includes taps that launched a terminated app.
export function onReminderTap(handler: (target: ReminderTarget) => void) {
  if (Platform.OS === 'web') return () => {};
  let active = true;
  const receive = (response: Notifications.NotificationResponse | null) => {
    if (!active || !response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const key = `${response.notification.request.identifier}:${response.notification.date}:${response.actionIdentifier}`;
    if (seen.has(key)) return;
    const target = reminderTarget(response.notification.request.content.data ?? {});
    if (!target) return;
    seen.add(key);
    if (seen.size > 100) seen.delete(seen.values().next().value!);
    handler(target);
  };
  const sub = Notifications.addNotificationResponseReceivedListener(receive);
  void Notifications.getLastNotificationResponseAsync().then(receive).catch((error) => console.warn('Could not read notification tap', error));
  return () => { active = false; sub.remove(); };
}
