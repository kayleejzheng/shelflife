# ShelfLife design audit and implementation

Reference: the supplied Mockup 3, colors, typography, components, and icons PDFs. The PDFs are visual specifications; their instructional boilerplate does not authorize backend changes. The separate request to clear old accounts authorizes the maintenance operation, but executing it requires Supabase admin access.

## Screen mapping

| Mockup screens | Existing implementation | Changes in this pass |
| --- | --- | --- |
| Login and account creation | LoginScreen | Retain email authentication; remove Explore demo; shared heading font and colors corrected |
| Profile setup, preferences, Join and Create Jar | OnboardingScreen | Live heading font; supplied food tiles where applicable; existing backend operations preserved |
| Pantry, filters, expanded item | InventoryScreen | Name-specific original icon paths, real expiry colors, wheat cards, original mascot, existing search and filters |
| Check-in, swipe, amount, completion | CheckInScreen | Original item icons and expiry colors; existing gestures, stock updates, and completion retained |
| Grocery list, autocomplete, quantity sheet | GroceryScreen | Original item icons, category count pills, wheat input, mascot placement, existing list operations |
| Receipt entry, reading, review, edit | ScanScreen and ItemEditSheet | Original food symbols, expiry colors, compact entry buttons; cancellation fix retained |
| Meals and filters | MealsScreen | Live heading font, corrected shared palette; current filtering and favorites retained |
| Recipe, cooking, editor, saved confirmation | RecipeScreen, CookingScreen, RecipeEditorScreen | Original ingredient symbols where shown, shorter heading sizes for long recipe names, existing edits and cooking operations |
| Profile, review, suggestions | ProfileScreen, ReviewScreen, SuggestionsScreen | Correct shared typography and palette; review heading uses Playpen; live statistics retained |
| Jars, membership, settings, Add Jar | CircleScreen | Existing Jar terminology and underlying sharing retained; shared design corrections |
| Account settings and edit profile | SettingsScreen, EditProfileScreen | Playpen headings, original palette, cross-platform sage notification switch; product demo controls removed |

No existing business screen was removed. The mockup's separate recipe URL entry and imported-recipe review screens are not implemented in this repository. Its recipe import service is also absent. The current add-recipe path remains the working manual editor.

## Shared changes

- Use the actual static Playpen Sans Semibold font for live headings, including arbitrary recipe and Jar names. Nunito remains the body family. Archived outlined headings no longer determine live typography.
- Correct Kraft to #E2C99F, Mint to #D8E6CF, and Taupe to #9A8568. Add Bronze #7E5A1E for yellow status tiles. Existing background, input, wheat, terracotta, sage, and forest values agree with colors.pdf.
- Export 21 item symbols and four category fallback symbols directly from icons.pdf. These replace generic Material food icons. Preserve their filled vector outlines rather than approximating them with an icon library.
- Match item names before falling back to the stored category. Strawberries, spinach, bananas, cheese, yogurt, butter, bread, grains, oils, and other supplied items now have distinct artwork.
- Status tiles use peach/terracotta for two days or less, butter/bronze for three through seven days, mint/forest afterward, and linen/taupe for no expiry date. Ordinary grocery tiles use kraft/walnut. These thresholds reuse existing freshness behavior.
- Grocery category pills include item counts. Long recipe headers reduce font size, and cooking titles use 24 points to avoid unnecessary wrapping.
- Recipe, cooking, and receipt-review footer panels use the mockup's brown surface. Check-in becomes scrollable on short displays or with enlarged system text so its controls remain reachable.
- Use an accessible switch with the actual sage and ivory palette across web, iOS, and Android. Preserve the existing notification handler.

## Circles to Jars terminology

| Surface | Product terminology | Internal names retained |
| --- | --- | --- |
| Pantry shared-household link | Jar / start a jar | circle context property and circle route |
| Onboarding | Your jar, Jar name, invite code, people in your jars | circles insert, circle_preview, request_join |
| Shared household detail | Jars, Jar settings, Share invite code, Delete jar, Leave jar | CircleScreen, circles, circle_members |
| Membership and ingredient requests | Request to join, members, request an ingredient | circle_join_requests, approve_join, circle_requests |
| Profile and recipes | My Jars, From your jar, Jar filter | circle data property and recipe ownership |
| Reviews and suggestions | Your jar, jar-mates | stats.circle and existing aggregation |
| Known server errors | No jar with that code; already in this jar | jarMessage translates only known system messages |
| Activity and reminders | Existing activity keeps user-authored Jar names; reminders do not use Circle wording | circle_activity and existing notification scheduler |

Do not replace the substring “circle” indiscriminately: database identifiers, route names, SVG circles, icon identifiers, user-created names, and historical user-written activity have separate meanings. No database or RPC rename is required for this redesign.

## Mascot mapping

| State or pose | Original asset | Current condition and location |
| --- | --- | --- |
| Happy, full bag | bag-happy.png | Pantry loading/default and stale-stock check-in; original green card |
| Thinking | bag-soon.png | Pantry items expiring within two days, after higher-priority conditions; yellow card |
| Sad | bag-expired.png | Pantry with expired stock; peach card |
| Angry | bag-cleanout.png | Pantry with at least five expired items; blue card |
| Low bag | bag-low.png | At most three remaining in-stock items, after higher-priority conditions |
| Arms raised | bag-scan.png | Receipt entry illustration; not a claim about inventory health |
| Neutral mouth | bag-neutral.png | Original components.pdf image 38, exported with alpha; no triggering condition is specified in the mockup |
| Open happy mouth | bag-joyful.png | Original components.pdf image 34, exported with alpha; no triggering condition is specified in the mockup |
| Chef and celebration | chef.png and celebrate.png | Original Meals and completion artwork |

The static PDFs do not specify numeric mascot thresholds or transition animations. Existing defaults remain: many expired items, expired items, user's items not checked in seven days, items expiring within two days, low stock, healthy/default. Empty and loading stock cannot claim that food expired. Item counts exclude zero amounts. Do not assign invented conditions to the two additional poses.

The reusable Buddy component renders the illustration and associated status; lib/buddy.ts selects the state from inventory, ownership, checked_at, expires_at, amount_left, and the current date. No synthetic app animation is added.

## Navigation and database considerations

The existing tab shell and screen stack remain. No database schema changes or RPC renames were introduced. The camera polish adds the SDK-compatible expo-camera module and its config plugin. Local sample fixtures remain available to automated tests and the private visual QA harness; product login and settings no longer offer a separate demo session.

The checked-in scanner invokes scan-receipt, whose current provider is OCR.space. The notification module currently schedules daily and weekly reminders. Gemini, monthly reminder scheduling, recipe-link importing, Jar photo uploads, and configurable membership-access toggles shown or mentioned in the request are not implemented by the baseline repository. Adding those services or persistent settings is distinct from preserving the working frontend.

## Backend sample reset

scripts/reset-sample-data.cjs previews the proposed replacement without network writes. It prepares four profiles, one Jar, three memberships, a join request, ingredient requests and activity, 20 pantry items, five months of finished-food history, eight groceries, four recipes, and favorites. The primary real auth account is testing@gmail.com. Dates are generated at execution time.

The user requested deleting all prior accounts and data. Applying the reset requires a server-side SUPABASE_SERVICE_ROLE_KEY, the matching project URL, and both --apply and --reset-all-accounts. The script checks schema access before deletes, clears stored user avatars, clears app rows, replaces auth users, and inserts the sample household. It never runs automatically in the app and never exposes the service key to an EXPO_PUBLIC variable. Admin API operations are sequential, not a database transaction; an external failure can interrupt the reset.

The supplied login was rejected, creating the same email returned “User already registered,” and the Supabase plugin is disabled by the workspace administrator. No live account data has been modified. No service-role key is available in the current environment.

## Validation and remaining discrepancies

The automated suite covers the prior demo isolation and scan cancellation fixes, individual food-symbol matching, all exported symbols having actual paths, status colors, and the bundled font format. Lint and TypeScript are required alongside the suite.

Final checks passed: lint, TypeScript, all 28 tests, whitespace validation, and production JavaScript/Hermes exports for web, iOS, and Android. The production route manifest excludes the temporary visual preview route. The reset script passed syntax checking and its preview ran without writes; its admin operations remain unexecuted.

A private browser harness rendered 14 screens at 320, 390, and 430 pixel widths. The initial pass reported no browser exceptions or page-level horizontal overflow. Screenshots are in the ignored .expo/design-audit directory. This does not certify native camera behavior, notifications, live authentication, network mutations, keyboard interactions on a device, or every nested clipped label. The temporary Expo preview route is removed before production export.

The design cannot yet be described as a pixel-perfect complete implementation. Remaining differences include recipe import screens and service, meal/time filter metadata, configurable Jar access and photos, some generic non-food control icons, and design examples that depend on replacing backend account data. The two unassigned mascot poses need a product condition before automatic activation. The maintenance reset cannot run without admin access.

Recommended remaining order: establish admin access and seed the reviewed data; define and implement missing recipe/Jar settings services; compare all modal and keyboard states with the mockup using that real account; finish native iOS and Android interaction checks. No production push or deployment was performed.

## December 1 visual corrections

Meals and Grocery mascots now sit behind their search or input rows. Grocery uses the original receipt mascot image and bounds; the narrow layout reduces the title size and truncates the household subtitle before the illustration. Running low remains visible with a meaningful empty state, reads stock for the selected Jar members, and disables Add all when empty. The completed-item counter remains visible on an empty list; progress tracks use Sand #DCC595.

Suggestions now has a Kraft summary card using actual monthly waste counts and one divided Wheat card containing all suggestions. Each row uses a specific food symbol, a terracotta count label, concise advice, and a left-aligned action. Owner badges use Sage; Member badges use an Ivory surface and outlined Mocha text. Jar headers show the owner's existing profile photo inside the glass when available, otherwise Jar initials. The monthly badge averages members who logged food in that month and compares it with the previous month. The same original glass shading and highlights appear on the profile's monthly jars as well.

The custom receipt camera uses a live full-screen preview, back control, and green circular shutter. It waits for camera readiness, handles permission denial and startup errors, and offers the photo library. Captures enter the original resize, OCR, review, and save flow. A development app must be rebuilt for the new native module; Expo Go includes expo-camera. Physical-device capture has not been verified here.

Every seeded recipe is checked against a real bundled JPEG. The automated suite also covers the monthly Jar average and forwarding custom-camera captures to the OCR workflow. SDK compatibility checking recognizes expo-camera 58.0.14; it also reports existing Expo patch-level update recommendations elsewhere in the project, which were not applied as part of this visual change.

December 1 verification passed lint, TypeScript, all 28 tests, and web/iOS/Android production bundles. Browser checks covered Meals, Suggestions, Grocery, Jars, Profile, and the camera preview at 320, 390, and 430 pixel widths. A simulated camera captured a real image through CameraView without browser exceptions. This verifies the browser capture path; physical-device capture remains a separate check.

## Search mascot and glass detail review

Meals, Grocery, and receipt-entry illustrations use RestingBuddy. The original artwork's hand line (y=560 of 926) aligns with the top of the field/card, which masks the lower bag. At narrow widths the subtitle wraps to avoid the illustration. Member badge styling remains unchanged.

Suggestions uses the measured PDF sizes: 64-pixel icon tiles, 20-pixel summary heading, 16-pixel recommendation titles, 14-pixel body text, 11-pixel count labels, and 13-pixel button labels. The heading continues to use Playpen Sans Semibold and body text Nunito.

All JarGauge uses now share original glass, outline, lid, and reflection paths exported to assets/design/jar-glass.json. Monthly profile jars use the original 36.6-pixel outside width and 46-pixel glass-body height. The reflection uses the original ivory color at 55% opacity, above the shaded fill and Jar label. The default unfilled progress track is Caramel #B8915F, darkened from Sand at the user?s request.

Lint, TypeScript, and all 28 tests passed. Browser previews of Meals, Suggestions, Profile, and Jars at 320, 390, and 430 pixels reported no page overflow or runtime exceptions.

## Original Jar shading correction

The PDF uses an axial gradient rather than flat Sage. JarGauge now uses #A9C09A at the fill surface and #88A87F at the bottom, plus the original #FFFBF2 reflection at 55% opacity. These values come from the PDF shading functions and graphics state. This replaces the prior high-opacity white approximation. The monthly profile review, Jar detail header, check-in completion, and profile Jar entry share the same renderer.

Optional live filler data was not added: the previously supplied test-account login is still rejected, and no admin key is configured. Existing populated local fixtures remain available for visual QA.

Final verification for this correction: lint, TypeScript, all 28 tests, and iOS/Android/web production exports passed. Meals, Grocery, receipt entry, Profile, and Jar detail were rendered at 320, 390, and 430 pixels with no page overflow or browser runtime errors. The temporary preview route was removed before export. Native appearance still requires an on-device check.

## Translucent glass and monthly review follow-up

The opaque ivory interior was the remaining glass discrepancy. The shared renderer now uses 10% ivory over the existing surface, 88% shaded liquid, and the original 55% ivory reflection above its contents. Empty jars show the underlying card rather than a white cutout. The same renderer covers Profile history and My Jars, Jar detail, check-in completion, join previews in onboarding and Jars, and monthly-review member jars. The review variants have amber, terracotta, and sage liquid with corresponding lid colors.

All four monthly-review frames were measured again. Updates include separate close and month rows, 32-pixel side spacing at the design width, the 210-pixel score ring with square arc ends, 35-pixel headings, the 132-pixel usage count, food-specific 48-pixel illustrations, 76-pixel cards, 14 streak dots, member jars in place of round avatars and progress bars, and the rounded suggestions button. Sizes adapt at narrower widths, and the story content scrolls when necessary. Statistics, account data, and suggestions still use the existing computation. Streak text describes tossing food because that is what the existing streak calculation measures.

Browser checks covered all four slides, tap-forward and tap-back navigation, direct slide selection, Profile jars, Jar detail, and check-in completion at 320, 390, and 430 pixels. Every displayed jar in these views had both translucent glass and a reflection layer. No horizontal overflow, browser exceptions, or console errors remained. Lint, TypeScript, and all 28 existing tests passed. Native appearance requires a device check.

iOS, Android, and web production exports also passed for this follow-up. The temporary visual-preview route was removed and is absent from the production route manifest.
