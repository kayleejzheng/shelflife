import type { Item } from './items';

export type BuddyState = 'happy' | 'soon' | 'expired' | 'cleanout' | 'low';
export type BuddyStatus = { state: BuddyState; title: string; detail: string; action: 'checkin' | 'meals' | 'suggestions' | 'grocery' | 'scan'; label: string };
// Product defaults for the static mockup's examples, kept here so the thresholds are adjustable.
export const BUDDY_RULES = { cleanoutCount: 5, lowCount: 3, soonDays: 2, checkDays: 7 };

export function selectBuddyStatus(items: Item[], userId: string, loaded: boolean, now = new Date()): BuddyStatus {
  const fallback: BuddyStatus = { state: 'happy', title: 'Your pantry, at a glance', detail: loaded ? 'A little care goes a long way' : 'Checking your pantry…', action: 'checkin', label: 'Check in' };
  if (!loaded) return fallback;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const days = (date: string | null) => {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const [year, month, day] = date.split('-').map(Number);
    const end = new Date(year, month - 1, day);
    if (end.getFullYear() !== year || end.getMonth() !== month - 1 || end.getDate() !== day) return null;
    return Math.round((end.getTime() - today) / 86_400_000);
  };
  const stock = items.filter((item) => (item.amount_left ?? 1) > 0);
  const expired = stock.filter((item) => { const d = days(item.expires_at); return d !== null && d < 0; });
  if (expired.length) return {
    state: expired.length >= BUDDY_RULES.cleanoutCount ? 'cleanout' : 'expired',
    title: `${expired.length} ${expired.length === 1 ? 'item' : 'items'} expired`,
    detail: expired.length >= BUDDY_RULES.cleanoutCount ? 'Time for a pantry clean-out' : `${expired.slice(0, 2).map((item) => item.name).join(' and ')} ${expired.length === 1 ? 'has' : 'have'} expired`,
    action: 'suggestions', label: 'Ideas',
  };
  const stale = stock.filter((item) => item.owner_id === userId && now.getTime() - new Date(item.checked_at ?? item.created_at).getTime() > BUDDY_RULES.checkDays * 86_400_000);
  if (stale.length) return { state: 'happy', title: 'Time for a quick check-in', detail: `${stale.length} ${stale.length === 1 ? 'item' : 'items'} not updated in a week`, action: 'checkin', label: 'Start' };
  const soon = stock.filter((item) => { const d = days(item.expires_at); return d !== null && d <= BUDDY_RULES.soonDays; })
    .sort((a, b) => a.expires_at!.localeCompare(b.expires_at!));
  if (soon.length) {
    const d = days(soon[0].expires_at)!;
    return { state: 'soon', title: `${soon[0].name} expiring soon`, detail: d === 0 ? 'Use today. Cook with what you have' : `${d} ${d === 1 ? 'day' : 'days'} left. Cook with what you have`, action: 'meals', label: 'Meals' };
  }
  if (stock.length <= BUDDY_RULES.lowCount) return { state: 'low', title: stock.length ? 'Pantry’s running low' : 'Let’s fill your pantry', detail: stock.length ? `Only ${stock.length} ${stock.length === 1 ? 'item' : 'items'} left` : 'Add your first grocery receipt', action: stock.length ? 'grocery' : 'scan', label: stock.length ? 'Shop' : 'Scan' };
  return { ...fallback, title: 'Pantry is up to date', detail: 'Check in anytime to keep it that way' };
}
