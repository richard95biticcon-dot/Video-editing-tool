# Started, not connected

Two pieces of the Ads studio that were written but never put on a page. Nothing imports them, and they are not checked by `npm run typecheck`.

| File | What | Belongs in `apps/web/src/studios/ads/` |
| - | - | - |
| `post.ts` | The text beside the video for each place it is posted, written from the product facts without Claude | `craft/post.ts` |
| `writer-post.ts` | The same, written by Claude | `writer/post.ts` |
| `results.ts`, `results.test.ts` | Reads the table an ad account exports, says what it means and which ad to make next | `craft/results.ts`, `craft/results.test.ts` |

To finish them: move the files, show the texts beside each ad in `steps/Variants.tsx` (`sequence.posts` keeps them, the edit `set_sequence` writes
them, and the Clips studio already has such a page in `studios/clips/ClipPanel.tsx`), and add a "Results" button there that takes the CSV file.
