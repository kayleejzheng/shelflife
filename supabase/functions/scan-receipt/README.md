# Deploy the ShelfLife backend

The app sends receipt photos to the `scan-receipt` Supabase Edge Function. The function calls the Gemini model configured in `index.ts` and returns food items, non-food and uncertain entries for review, and the purchase date when it can be determined.

Use a Supabase account with access to the target project. Run the commands from the repository root.

1. Sign in and link the project. Replace `YOUR_PROJECT_REF` with the target project's reference ID.

   ```sh
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   ```

2. Preview the pending migrations, then apply them to the linked project. The migrations include the purchase date and monthly reminder database changes.

   ```sh
   npx supabase db push --remote --dry-run
   npx supabase db push --remote
   ```

3. Create a Gemini API key in Google AI Studio. In the Supabase dashboard, add `GEMINI_API_KEY` under **Edge Functions → Secrets**. Keep the key in Supabase. Expo's `EXPO_PUBLIC_` variables are visible in the client bundle. [Supabase Edge Function secrets](https://supabase.com/docs/guides/functions/secrets)

4. Deploy the scanner and confirm the app points to the same Supabase project in `.env.local`.

   ```sh
   npx supabase functions deploy scan-receipt --project-ref YOUR_PROJECT_REF
   ```

After deployment, sign in and scan a receipt with both groceries and a household item. Check that the review separates the entries and that the selected groceries save to the pantry. If scanning fails, check the deployed function's logs and confirm the secret is set in the target project.
