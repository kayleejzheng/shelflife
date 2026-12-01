import { createFixtures, DEMO_JAR, DEMO_USER, DemoRow } from './fixtures';

type Result = { data: DemoRow[] | DemoRow | null; error: { message: string } | null };
type Filter = (row: DemoRow) => boolean;
const failure = (message: string): Result => ({ data: null, error: { message } });

// A small local adapter for the queries this app actually uses. No network fallback.
export function createDemoStore(now = new Date()) {
  const tables = createFixtures(now);
  let sequence = 0;
  const stamp = () => new Date().toISOString();
  const newId = () => `demo-new-${++sequence}`;
  const defaults = (table: string, payload: DemoRow): DemoRow => ({
    id: newId(), created_at: stamp(),
    ...(table === 'items' ? { owner_id: DEMO_USER, status: 'in_stock', quantity: 1, unit: null, amount_left: 1, checked_at: stamp(), finished_at: null, expires_at: null, category: null } : {}),
    ...(table === 'grocery_items' ? { added_by: DEMO_USER, circle_id: DEMO_JAR, checked: false } : {}),
    ...(table === 'recipes' ? { owner_id: DEMO_USER, servings: 2, ingredients: [], amounts: [], steps: [], diet_tags: [] } : {}),
    ...(table === 'recipe_favorites' ? { user_id: DEMO_USER } : {}),
    ...(table === 'circle_requests' ? { requester_id: DEMO_USER, status: 'open' } : {}),
    ...(table === 'circle_activity' ? { actor_id: DEMO_USER } : {}),
    ...(table === 'circles' ? { created_by: DEMO_USER, invite_code: 'MAPLE4' } : {}),
    ...payload,
  });

  function from(table: string) {
    const filters: Filter[] = [];
    const orders: { field: string; ascending: boolean }[] = [];
    let limit = Infinity;
    let single: 'one' | 'maybe' | null = null;
    let operation: 'read' | 'insert' | 'upsert' | 'update' | 'delete' = 'read';
    let payload: DemoRow[] = [];
    let columns = '*';
    let returning = false;
    let execution: Promise<Result> | undefined;

    function execute(): Result {
      if (!Object.hasOwn(tables, table)) return failure(`The demo does not support table ${table}.`);
      const matches = (row: DemoRow) => filters.every((test) => test(row));
      let rows = tables[table].filter(matches);
      if (operation === 'insert' || operation === 'upsert') {
        rows = payload.map((value) => {
          const existing = operation === 'upsert' ? tables[table].find((row) => value.id ? row.id === value.id : table === 'recipe_favorites' && row.recipe_id === value.recipe_id && row.user_id === (value.user_id ?? DEMO_USER)) : undefined;
          if (existing) { Object.assign(existing, value); return existing; }
          const row = defaults(table, value);
          tables[table].push(row);
          if (table === 'circles') tables.circle_members.push({ circle_id: row.id, user_id: DEMO_USER });
          return row;
        });
      } else if (operation === 'update') {
        rows.forEach((row) => Object.assign(row, payload[0]));
      } else if (operation === 'delete') {
        tables[table] = tables[table].filter((row) => !matches(row));
        if (table === 'circles') {
          for (const related of ['circle_members', 'circle_join_requests', 'circle_requests', 'circle_activity', 'grocery_items']) {
            tables[related] = tables[related].filter((row) => !rows.some((jar) => row.circle_id === jar.id));
          }
        }
      }
      if (operation !== 'read' && !returning) return { data: null, error: null };
      rows = [...rows].sort((a, b) => {
        for (const { field, ascending } of orders) {
          const x = a[field], y = b[field];
          const order = x === y ? 0 : x == null ? 1 : y == null ? -1 : x < y ? -1 : 1;
          if (order) return ascending ? order : -order;
        }
        return 0;
      }).slice(0, limit);
      if (single && (rows.length > 1 || (single === 'one' && !rows.length))) return failure('This demo record could not be found.');
      const selected = rows.map((row) => columns === '*' ? { ...row } : Object.fromEntries(columns.split(',').map((key) => [key.trim(), row[key.trim()]])));
      // Clone arrays too: screens must not mutate the store through query results.
      return { data: JSON.parse(JSON.stringify(single ? selected[0] ?? null : selected)), error: null };
    }
    const query = {
      select(value = '*') { columns = value; returning = true; return query; },
      eq(field: string, value: unknown) { filters.push((row) => row[field] === value); return query; },
      neq(field: string, value: unknown) { filters.push((row) => row[field] !== value); return query; },
      in(field: string, values: unknown[]) { filters.push((row) => values.includes(row[field])); return query; },
      lte(field: string, value: number) { filters.push((row) => row[field] != null && Number(row[field]) <= value); return query; },
      gte(field: string, value: string) { filters.push((row) => row[field] != null && String(row[field]) >= value); return query; },
      order(field: string, options?: { ascending?: boolean }) { orders.push({ field, ascending: options?.ascending ?? true }); return query; },
      limit(value: number) { limit = value; return query; },
      single() { single = 'one'; return query; },
      maybeSingle() { single = 'maybe'; return query; },
      insert(value: DemoRow | DemoRow[]) { operation = 'insert'; payload = Array.isArray(value) ? value : [value]; return query; },
      upsert(value: DemoRow | DemoRow[]) { operation = 'upsert'; payload = Array.isArray(value) ? value : [value]; return query; },
      update(value: DemoRow) { operation = 'update'; payload = [value]; return query; },
      delete() { operation = 'delete'; return query; },
      then<TResult1 = Result, TResult2 = never>(resolve?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null, reject?: ((error: unknown) => TResult2 | PromiseLike<TResult2>) | null): Promise<TResult1 | TResult2> {
        execution ??= Promise.resolve().then(execute);
        return execution.then(resolve, reject);
      },
    };
    return query;
  }

  async function rpc(name: string, args: Record<string, unknown> = {}) {
    if (name === 'circle_preview' || name === 'request_join') {
      const jar = tables.circles.find((row) => row.invite_code === args.code);
      if (!jar) return { data: null, error: { message: 'No jar found with that code.' } };
      if (name === 'circle_preview') return { data: [{ name: jar.name, member_count: tables.circle_members.filter((member) => member.circle_id === jar.id).length }], error: null };
      const joined = tables.circle_members.some((member) => member.circle_id === jar.id && member.user_id === DEMO_USER);
      if (joined) return { data: null, error: { message: 'You are already in this jar.' } };
      tables.circle_join_requests.push({ id: newId(), circle_id: jar.id, user_id: DEMO_USER, status: 'pending', created_at: stamp() });
      return { data: jar.name, error: null };
    }
    if (name === 'approve_join') {
      const request = tables.circle_join_requests.find((row) => row.id === args.request_id && row.status === 'pending');
      if (!request) return failure('This join request is no longer pending.');
      request.status = 'approved';
      if (!tables.circle_members.some((row) => row.circle_id === request.circle_id && row.user_id === request.user_id)) tables.circle_members.push({ circle_id: request.circle_id, user_id: request.user_id });
      return { data: null, error: null };
    }
    if (name === 'remove_member') {
      if (args.member === DEMO_USER) return failure('The owner cannot remove themselves.');
      tables.circle_members = tables.circle_members.filter((row) => row.circle_id !== args.c || row.user_id !== args.member);
      return { data: null, error: null };
    }
    return failure(`The demo does not support ${name}.`);
  }
  return { from, rpc };
}
