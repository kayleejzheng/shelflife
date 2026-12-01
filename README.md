# ShelfLife

ShelfLife helps households keep track of the food they buy, share grocery lists, and see what gets used or wasted.

- **Pantry** — Track groceries, quantities, and expiration dates. Use stock check-ins to mark items as used, wasted, or still on hand.
- **Receipt scanning** — Take a photo or choose one from your library. Review the food, non-food, and uncertain entries Gemini extracts before saving items to the pantry.
- **Jars and grocery lists** — Share a pantry and shopping list with household members. Create a Jar or request to join one with an invite code.
- **Meals and insights** — Browse and save recipes, review monthly food use, and get suggestions for reducing waste.
- **Reminders** — Get daily expiration and weekly check-in reminders on mobile. The monthly unused-food check runs when you open or return to the app with reminders enabled, so it may arrive after the first day of the month.

## Run locally

Use Node.js 22.13+ on the 22.x LTS line or Node.js 24.3+ on the 24.x LTS line, with npm. You'll also need access to a Supabase project with the ShelfLife migrations applied.

1. Install the locked dependencies from the repository root.

   ```sh
   npm ci
   ```

2. Copy [`.env.example`](.env.example) to `.env.local` in the repository root. Set `EXPO_PUBLIC_SUPABASE_URL` to your project URL and `EXPO_PUBLIC_SUPABASE_KEY` to its **publishable** key. Both values are bundled into the app. Keep Gemini and Supabase admin keys on the server. [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys)

3. Start Expo and open the app on a device or simulator. Use `npm run web` for a browser preview. Check reminder delivery on a mobile device.

   ```sh
   npm start
   ```

Sign in or create an account through the app. For a new backend or an update to an existing one, follow the [Supabase deployment guide](supabase/functions/scan-receipt/README.md) to apply migrations, set the Gemini secret, and deploy `scan-receipt`.

## Project layout

| Path | What lives there |
| --- | --- |
| `src/app/` | Expo Router entry point and app shell |
| `screens/` and `components/` | App screens and shared UI |
| `lib/` | Supabase client, pantry data, receipt helpers, and reminders |
| `assets/` | Artwork, fonts, and app icons |
| `supabase/` | Edge Functions, database migrations, and local configuration |
| `tests/` | Automated tests for scanning, reminders, and other app logic |

The app uses TypeScript, React Native, [Expo SDK 58](https://docs.expo.dev/versions/v58.0.0/), and Supabase. Jars are called `circles` in some source and database identifiers. See the [design notes](docs/design.md) and [sample data guide](docs/sample-data.md) for more context.

## Checks

```sh
npm run lint
npx tsc --noEmit
npm test
```

## License

[MIT](LICENSE)
