export const MONTHLY_FEATURE = 'monthly-unused';
export type ReminderTarget = { screen: 'pantry' | 'checkin'; userId?: string; month?: string };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function previousMonth(now = new Date()) {
  const date = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}
export function validMonth(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}
export function validPurchaseDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}
export function reminderTarget(data: Record<string, unknown>): ReminderTarget | null {
  if (data.feature === MONTHLY_FEATURE) {
    if (data.screen !== 'pantry' || !validMonth(data.month) || typeof data.userId !== 'string' || !data.userId) return null;
    return { screen: 'pantry', month: data.month, userId: data.userId };
  }
  if (data.screen !== 'pantry' && data.screen !== 'checkin') return null;
  return { screen: data.screen, ...(typeof data.userId === 'string' ? { userId: data.userId } : {}) };
}
export function monthlyContent(userId: string, month: string, count: number) {
  return {
    title: `Your ${MONTHS[Number(month.slice(5)) - 1]} groceries`,
    body: `You have ${count} ${count === 1 ? "grocery from last month that hasn't" : "groceries from last month that haven't"} been used yet. Take a look at your pantry!`,
    data: { feature: MONTHLY_FEATURE, screen: 'pantry', userId, month },
  };
}

type Claim = { outcome: string; month?: string; count?: number; notificationId?: string };
export type MonthlyDependencies = {
  permitted: () => Promise<boolean>;
  claim: (month: string, timezone: string) => Promise<Claim>;
  schedule: (identifier: string, content: ReturnType<typeof monthlyContent>) => Promise<unknown>;
  complete: (month: string, scheduled: boolean) => Promise<void>;
  read: (key: string) => Promise<string | null>;
  write: (key: string, value: string) => Promise<unknown>;
  current: () => boolean;
};

const running = new Map<string, Promise<string>>();
// The database claim is authoritative across devices. The local cache only saves reads.
export function processMonthlyReminder(userId: string, deps: MonthlyDependencies, now = new Date(), timezone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const month = previousMonth(now);
  const key = `shelflife.monthly-unused.v1.${userId}.${month}`;
  const existing = running.get(key);
  if (existing) return existing;
  const work = (async () => {
    if (!deps.current() || !await deps.permitted()) return 'disabled';
    if (await deps.read(key).catch(() => null) === 'processed') return 'already_processed';
    if (!deps.current()) return 'disabled';
    const claim = await deps.claim(month, timezone);
    if (claim.outcome === 'disabled') return 'disabled';
    if (!['claimed', 'empty', 'already_processed'].includes(claim.outcome)) throw new Error('Invalid monthly reminder response');
    if (claim.outcome === 'claimed' && (claim.month !== month || !Number.isInteger(claim.count) || claim.count! < 1 || claim.notificationId !== `shelflife.monthly-unused.${userId}.${month}`)) throw new Error('Invalid monthly reminder claim');
    // Claim before contacting the OS: favors no duplicates over retrying an ambiguous delivery.
    await deps.write(key, 'processed').catch(() => undefined);
    if (claim.outcome !== 'claimed') return claim.outcome;
    let scheduled = false;
    try {
      if (!deps.current() || !await deps.permitted()) return 'disabled';
      await deps.schedule(claim.notificationId!, monthlyContent(userId, month, claim.count!));
      scheduled = true;
      return 'scheduled';
    } finally {
      await deps.complete(month, scheduled).catch((error) => console.warn('Could not record monthly notification scheduling', error));
    }
  })();
  running.set(key, work);
  void work.finally(() => running.delete(key)).catch(() => undefined);
  return work;
}
