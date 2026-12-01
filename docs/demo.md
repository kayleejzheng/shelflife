# ShelfLife sample data

The product no longer exposes a separate demo session. Login uses the real Supabase account. The server-side reset plan is documented in [the design audit](design-audit.md#backend-sample-reset).

Run `node scripts/reset-sample-data.cjs` to preview the planned sample household without changing any data. Applying requires admin access and explicit command flags. No account reset has been executed in this session.

Local fixtures and the adapter remain available to automated tests and the private development visual harness. They supply 20 pantry items, eight groceries, four recipes, a shared household, a pending join request, activity, and five months of food-use history. The app offers no Explore demo, Reset demo data, or Exit demo controls.

Run `npm test`, `npm run lint`, and `npx tsc --noEmit` for verification.
