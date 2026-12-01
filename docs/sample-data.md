# Sample data and visual previews

ShelfLife sign-in uses Supabase. Local sample fixtures live in `lib/demo/fixtures.ts` and provide pantry items, groceries, recipes, a shared Jar, and monthly food history for automated tests and the `dev/DesignPreview.tsx` visual harness. The harness is kept outside `src/app/`.

## Preview the backend reset

From the repository root, run the script without flags to print the proposed table counts. This preview makes no database writes.

```sh
node scripts/reset-sample-data.cjs
```

The script's apply mode is an admin operation for the specific ShelfLife project identified in the script. It deletes **all existing auth accounts and app records**, removes user avatars, and inserts the sample household. The operations run sequentially, so a failure can leave the project partially reset. The script requires a service-role key and two explicit flags to apply changes. Keep admin credentials out of Expo environment variables.
