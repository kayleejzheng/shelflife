// Fictional household data. Dates are generated on entry so demo food stays useful.
export type DemoRow = Record<string, unknown>;
export type DemoTables = Record<string, DemoRow[]>;
export const DEMO_USER = 'demo-alex';
export const DEMO_JAR = 'demo-maple';

export function createFixtures(now = new Date()): DemoTables {
  let sequence = 0;
  const id = () => `seed-${++sequence}`;
  const timestamp = (days: number) => new Date(now.getTime() + days * 86400000).toISOString();
  const date = (days: number) => {
    const value = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  };
  const people = [DEMO_USER, 'demo-maya', 'demo-jordan'];
  const food = (name: string, category: string, quantity: number, unit: string, expiry: number, amount = 1, owner = DEMO_USER, stale = false): DemoRow => ({
    id: id(), name, category, quantity, unit, expires_at: date(expiry), amount_left: amount, owner_id: owner,
    status: 'in_stock', created_at: timestamp(-6), checked_at: timestamp(stale ? -9 : -1), finished_at: null,
  });
  const stock = [
    food('Strawberries', 'Produce', 1, 'pack', 1, 1, DEMO_USER, true),
    food('Baby spinach', 'Produce', 1, 'bag', 2, 0.75, DEMO_USER, true),
    food('Greek yogurt', 'Dairy', 1, 'tub', 5, 0.5, DEMO_USER, true),
    food('Sourdough bread', 'Bakery', 1, 'loaf', 3, 0.5, 'demo-maya'),
    food('Eggs', 'Dairy', 12, 'each', 14, 0.75),
    food('Cheddar', 'Dairy', 1, 'block', 18, 0.5),
    food('Butter', 'Dairy', 1, 'pack', 24, 0.2),
    food('Oat milk', 'Dairy', 1, 'carton', 6, 0.25),
    food('Brown rice', 'Grains', 1, 'bag', 180, 0.25),
    food('Pasta', 'Grains', 2, 'box', 240),
    food('Olive oil', 'Pantry', 1, 'bottle', 180, 0.75),
    food('Feta', 'Dairy', 1, 'tub', 8, 1, 'demo-maya'),
    food('Walnuts', 'Pantry', 1, 'bag', 60),
    food('Tomatoes', 'Produce', 4, 'each', 5, 1, 'demo-jordan'),
    food('Onion', 'Produce', 2, 'each', 14),
    food('Garlic', 'Produce', 1, 'bulb', 30),
    food('Basil', 'Produce', 1, 'bunch', 4, 1, 'demo-maya'),
    food('Lemons', 'Produce', 3, 'each', 10),
    food('Broccoli', 'Produce', 1, 'head', 6, 1, 'demo-jordan'),
    food('Salt', 'Pantry', 1, 'jar', 365),
  ];
  const finished: DemoRow[] = [];
  [32, 34, 36, 39, 42].forEach((used, month) => {
    const year = now.getFullYear();
    const targetMonth = now.getMonth() - 4 + month;
    const lastDay = month === 4 ? now.getDate() : new Date(year, targetMonth + 1, 0).getDate();
    for (let index = 0; index < 50; index++) {
      const status = index < used ? 'used' : 'wasted';
      const dayLimit = status === 'wasted' && month === 4 ? Math.max(1, lastDay - 6) : lastDay;
      const ended = new Date(year, targetMonth, 1 + (index * 7 % dayLimit), 12);
      if (ended > now) ended.setTime(now.getTime());
      const name = status === 'used' ? ['Apples', 'Eggs', 'Tomatoes', 'Pasta'][index % 4] : ['Baby spinach', 'Bread', 'Strawberries'][index % 3];
      finished.push({ id: id(), name, category: name === 'Bread' ? 'Bakery' : name === 'Eggs' ? 'Dairy' : name === 'Pasta' ? 'Grains' : 'Produce',
        status, owner_id: DEMO_USER, quantity: 1, unit: 'pack', amount_left: 0, expires_at: null,
        finished_at: ended.toISOString(), created_at: new Date(ended.getTime() - 7 * 86400000).toISOString(), checked_at: ended.toISOString() });
      if (index < 18) finished.push({ ...finished[finished.length - 1], id: id(), owner_id: people[1 + index % 2] });
    }
  });
  const recipe = (recipeId: string, name: string, owner: string | null, ingredients: string[], amounts: string[], steps: string[], servings: number): DemoRow => ({
    id: recipeId, name, owner_id: owner, ingredients, amounts, steps, servings, diet_tags: ['vegetarian'],
  });
  return {
    profiles: ['Alex Chen', 'Maya Patel', 'Jordan Brooks', 'Sam Rivera'].map((name, index) => ({ id: [...people, 'demo-sam'][index], display_name: name, avatar_url: null, phone: null, dietary: index ? [] : ['Vegetarian'], avoid: null, notifications: false, onboarded: true })),
    circles: [{ id: DEMO_JAR, name: 'Maple Street kitchen', invite_code: 'MAPLE4', created_by: DEMO_USER, kind: 'Roommates' }],
    circle_members: people.map((user_id) => ({ circle_id: DEMO_JAR, user_id })),
    circle_join_requests: [{ id: 'join-sam', circle_id: DEMO_JAR, user_id: 'demo-sam', status: 'pending', created_at: timestamp(-0.02) }],
    circle_requests: [{ id: 'request-eggs', circle_id: DEMO_JAR, requester_id: 'demo-maya', item_name: '2 eggs', status: 'open', created_at: timestamp(-0.01) }],
    circle_activity: [
      { id: id(), circle_id: DEMO_JAR, actor_id: 'demo-maya', message: 'Maya added tomatoes and basil for dinner', created_at: timestamp(-0.04) },
      { id: id(), circle_id: DEMO_JAR, actor_id: 'demo-jordan', message: 'Jordan checked off oat milk', created_at: timestamp(-0.1) },
      { id: id(), circle_id: DEMO_JAR, actor_id: DEMO_USER, message: 'Alex cooked a cheddar omelet', created_at: timestamp(-1) },
    ],
    items: [...stock, ...finished],
    grocery_items: [
      ['Avocados', '2 each', 'Produce'], ['Bell peppers', '3 each', 'Produce'], ['Carrots', '1 bag', 'Produce'],
      ['Cream', '1 carton', 'Dairy'], ['Oat milk', '2 cartons', 'Dairy'], ['Sourdough bread', '1 loaf', 'Bakery'],
      ['Vegetable broth', '1 carton', 'Pantry'], ['Balsamic vinegar', '1 bottle', 'Pantry'],
    ].map(([name, quantity, category], index) => ({ id: id(), name, quantity, category, circle_id: DEMO_JAR, checked: index === 4, added_by: people[index % 3], created_at: timestamp(-2 + index / 24) })),
    recipes: [
      recipe('demo-salad', 'Strawberry spinach salad', null, ['Strawberries', 'Baby spinach', 'Feta', 'Walnuts', 'Olive oil', 'Balsamic vinegar', 'Salt'], ['250 g', '100 g', '50 g', '30 g', '2 tbsp', '1 tbsp', '1 pinch'], ['Rinse and slice the strawberries. Wash and dry the spinach.', 'Whisk the olive oil, balsamic vinegar and salt together.', 'Toss the spinach with the dressing. Add strawberries, crumbled feta and walnuts.'], 2),
      recipe('demo-omelet', 'Cheddar omelet', DEMO_USER, ['Eggs', 'Cheddar', 'Butter', 'Oat milk', 'Salt'], ['3', '30 g', '1 tbsp', '2 tbsp', '1 pinch'], ['Whisk the eggs, oat milk and salt in a bowl.', 'Melt the butter in a nonstick pan over medium heat. Add the eggs.', 'When nearly set, sprinkle over the cheddar, fold and cook for one more minute.'], 1),
      recipe('demo-soup', "Mom's tomato soup", 'demo-maya', ['Tomatoes', 'Onion', 'Garlic', 'Butter', 'Cream', 'Vegetable broth', 'Basil', 'Salt', 'Olive oil'], ['800 g', '1', '2 cloves', '1 tbsp', '100 ml', '500 ml', '1 handful', '1 pinch', '1 tbsp'], ['Chop the onion and garlic. Soften in butter and olive oil for 5 minutes.', 'Add chopped tomatoes and broth. Simmer for 20 minutes.', 'Blend until smooth, stir in the cream and season. Top with basil.'], 4),
      recipe('demo-stir-fry', 'Veggie stir fry', null, ['Broccoli', 'Bell pepper', 'Carrot', 'Onion', 'Garlic', 'Soy sauce', 'Brown rice', 'Olive oil'], ['1 head', '1', '2', '1', '2 cloves', '2 tbsp', '150 g', '1 tbsp'], ['Cook the rice according to the packet instructions.', 'Slice the vegetables and mince the garlic.', 'Heat the oil in a wok. Stir-fry the vegetables for 6–8 minutes.', 'Add the soy sauce and serve over the rice.'], 2),
    ],
    recipe_favorites: [{ recipe_id: 'demo-salad', user_id: DEMO_USER }, { recipe_id: 'demo-soup', user_id: DEMO_USER }],
  };
}
