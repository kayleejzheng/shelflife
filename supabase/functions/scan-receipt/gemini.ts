import { validPurchaseDate } from '../../../lib/monthlyReminder.ts';

const NON_FOOD = /(gift\s*card|payment|tender|refund|coupon|discount|saving|you saved|reward|points|member|bag fee|paper bag|plastic bag|deposit|approval|approved|\bauth\b|\bref\b|\b(visa|mastercard|amex|debit|credit|card|cash|change|tax|tip|balance|bag)\b|detergent|shampoo|soap|toothpaste|toilet paper|paper towel|cleaner|bleach|diapers|pet food|dog food|cat food|\bwipes?\b|napkin|tissue)/i;
const CATEGORIES = new Set(['Produce', 'Dairy', 'Meat & fish', 'Bakery', 'Grains', 'Frozen', 'Snacks', 'Drinks', 'Pantry', 'Other']);
const WEIGHT_SUFFIX = /\s+\d+(?:\.\d+)?\s*(?:lb|lbs|oz|ounce|ounces|kg|g|gram|grams|ml|l|liter|litre|ct|count|pk|pack)\.?$/i;

type GeminiLine = { raw_name?: unknown; name?: unknown; classification?: unknown; category?: unknown };
type GeminiResult = { purchased_at?: unknown; items?: unknown };

/** Convert model output into the stable response expected by ScanScreen. */
export function parseGeminiReceipt(output: string) {
  let parsed: GeminiResult;
  try {
    parsed = JSON.parse(output);
  } catch {
    throw new Error('Gemini returned invalid receipt data.');
  }

  if (!Array.isArray(parsed.items)) throw new Error('Gemini returned no item list.');
  const items: Array<{ name: string; rawName: string; is_food: true; category: string }> = [];
  const skipped: Array<{ name: string; reason: 'Non-food' | 'Not sure'; suggestion?: string }> = [];

  for (const value of parsed.items.slice(0, 150) as GeminiLine[]) {
    if (typeof value.raw_name !== 'string' || typeof value.name !== 'string') continue;
    const rawName = value.raw_name.trim().slice(0, 120);
    const name = value.name.trim().replace(WEIGHT_SUFFIX, '').replace(/\s+\d{4,}$/, '').slice(0, 80);
    if (!rawName || !name || rawName.replace(/[^a-z]/gi, '').length < 3) continue;

    // Keep a deterministic safety net even when the model says a clear non-food
    // line is edible. Unclear results stay reviewable instead of being discarded.
    if (value.classification === 'non_food' || NON_FOOD.test(rawName) || NON_FOOD.test(name)) {
      skipped.push({ name: rawName, reason: 'Non-food' });
    } else if (value.classification === 'food') {
      items.push({ name, rawName, is_food: true, category: CATEGORIES.has(String(value.category)) ? String(value.category) : 'Other' });
    } else {
      skipped.push({ name: rawName, reason: 'Not sure', suggestion: name });
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const purchasedAt = typeof parsed.purchased_at === 'string' && validPurchaseDate(parsed.purchased_at) && parsed.purchased_at <= today
    ? parsed.purchased_at
    : null;
  return { items, skipped, purchased_at: purchasedAt };
}
