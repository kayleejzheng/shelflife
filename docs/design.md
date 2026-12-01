# Design notes

ShelfLife's visual assets come from the supplied Figma and design system PDFs. The [asset provenance file](../assets/design/provenance.json) records the sources for bundled design exports.

| Area | Source in the app |
| --- | --- |
| Colors and typography | `lib/theme.ts` defines the palette and fonts. Headings use Playpen Sans and body text uses Nunito. |
| Food icons | `lib/foodIcons.ts` matches item names to the vectors in `assets/design/food-symbols.json` and falls back to category icons. Pantry tiles can use the item's expiration status for color. |
| Mascot | `components/Buddy.tsx` renders the pantry mascot. `lib/buddy.ts` selects a state from pantry freshness, stock, and check-in history. `components/RestingBuddy.tsx` handles the mascot placement on Meals, Grocery List, and receipt entry. |
| Jar illustrations | `components/JarGauge.tsx` draws the shared glass shape, fill, and reflections from `assets/design/jar-glass.json`. |
| Food pattern | The shared `Pattern` component in `components/ui.tsx` uses the bundled pattern. The monthly review supplies a tint for its dark background. |

## Jars in the app and database

Jars are shared households in the app. `screens/CircleScreen.tsx` handles the Jar view, invitations, and membership. Supabase identifiers such as `circles` and `circle_members` back the feature.
