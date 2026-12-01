# Receipt scanning setup

Receipt images are sent from the app to the `scan-receipt` Supabase Edge Function. The function calls Gemini 3.8 Flash with the image and returns cleaned food items, non-food/uncertain review lines, and a validated purchase date. The Gemini key is server-only.

## Deploy

1. Create an API key in Google AI Studio.
2. Set it as a Supabase Edge Function secret (replace the placeholder locally; do not commit the key):

   ```sh
   npx supabase secrets set GEMINI_API_KEY=YOUR_KEY --project-ref YOUR_PROJECT_REF
   ```

3. Apply the new database migration, including the purchase-date and monthly-reminder columns/functions:

   ```sh
   npx supabase db push --project-ref YOUR_PROJECT_REF
   ```

4. Deploy the scanner Edge Function:

   ```sh
   npx supabase functions deploy scan-receipt --project-ref YOUR_PROJECT_REF
   ```

5. Remove the old `OCR_SPACE_KEY` Edge Function secret after confirming the deployment works.

The Gemini key belongs only in Supabase secrets. Never use an `EXPO_PUBLIC_` variable or put it in app code. The function limits image payload size, validates Gemini's structured output, treats uncertain lines as reviewable, and keeps a deterministic non-food keyword filter as a fallback.
