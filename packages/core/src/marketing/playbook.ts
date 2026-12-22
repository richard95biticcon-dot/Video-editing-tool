/** A performance range to judge a result against. Compare with the account's own history first. */
export interface Benchmark {
  metric: string;
  good: string;
  great: string;
  source: string;
}

/**
 * Figures practitioners publish. None are platform-published targets. Sources disagree on TikTok, and definitions of
 * hold rate vary, so each metric spells out its formula.
 */
export const BENCHMARKS: Benchmark[] = [
  {
    metric: 'Hook rate on Meta (3-second plays / impressions)',
    good: '25%, the average across 88,329 sales videos in the first half of 2026',
    great: '35% or more',
    source: 'Average: https://billo.app/creative-insider/data-insights/hook-rate-benchmarks-h1-2026/ Target of 30 to 40%: https://motionapp.com/blog/key-creative-performance-metrics',
  },
  {
    metric: 'Hold rate on Meta (ThruPlays / 3-second plays)',
    good: 'About 25%. Under 15%, the body is the problem',
    great: '35% or more',
    source: 'Practitioner estimate, no published method: https://taylorsicard.com/blog/meta-ads-creative-benchmarks-2026',
  },
  {
    metric: 'Hook rate on TikTok (2-second views / impressions)',
    good: '30 to 35%. Another source calls 50 to 60% good, so trust your own account average first',
    great: '40% or more, or 65% by the stricter source',
    source: 'https://tikadtools.com/blog/tiktok-ads-hooks/ and https://growth-onomics.com/ultimate-tiktok-ads-metrics-guide/',
  },
  {
    metric: 'Stayed to watch on YouTube Shorts (viewed / viewed + swiped away)',
    good: '70 to 79%',
    great: '80% or more',
    source: 'Creator-reported, not from YouTube: https://1of10.com/blog/youtube-shorts-analytics/',
  },
  {
    metric: 'Creatives that become clear winners (10x the account median spend)',
    good: 'About 1 in 20, the average across 578,750 Meta creatives',
    great: 'About 1 in 11, reached by the largest accounts',
    source: 'https://motionapp.com/library/research/creative-benchmarks-2026/winners-are-rare',
  },
  {
    metric: 'Speaking pace (words per second)',
    good: '2.5 for narration. The trade range is 2.2 to 2.8',
    great: 'About 3 for a creator talking to camera, our own estimate between the two sources. Real conversation averages 3.3, so treat that as the ceiling',
    source: 'https://www.voices.com/blog/ and https://www.ldc.upenn.edu/sites/default/files/interspeech2006-towards-integrated-understanding.pdf',
  },
];

/** Short guidance handed to the AI writer as grounding. Each string stays under 200 words so several fit in one prompt. */
export const PLAYBOOK = {
  hookCraft: `Give the three layers different jobs. The voice makes the claim or opens the question. The on-screen text adds what the voice leaves out: who it is for, the stakes, the number, the date. The first frame shows evidence. If you can delete a layer and lose nothing, rewrite it.
Start mid-thought. Cut greetings, names, "so today" and anything before the first strong word. Get the problem, the product or the result on screen within 3 seconds.
Write it the way someone says it to a friend across a table: contractions, one idea, about 12 words at most. Read it aloud.
Be specific. "Eleven chargers, zero work" beats "a cluttered drawer". Use an odd number, a time of day, a named mess.
Open one loop and close it within about 10 seconds. A promise the video does not keep costs more than a weak hook.
Never claim an experience nobody had. In clip mode, a hook is something you find in the transcript, not something you write.`,

  angleCraft: `The angle is the argument; the hook is only its first sentence. Choose the angle first.
Write it as one sentence a buyer could repeat to someone else. If it needs "and also", it is two angles and two ads.
Take the raw material from customers: reviews, support emails, comments, especially the three-star ones. Keep their words. Look for the moment they went looking, what they tried first and what nearly stopped them.
Match it to awareness. Name the scene for people who do not know they have a problem. Show the difference to people comparing. Remove risk for people who already want it.
Every angle needs proof you can film. If the best proof is an adjective, find a test, a receipt, a date or a person.
Make angles that differ in kind. Cost, time, trust and identity are different reasons to buy. Five versions of "saves time" are one angle.
Say who it is not for. It sharpens everybody else's interest.`,

  scriptCraft: `Budget words before writing. Narration runs at about 2.5 words a second, a creator talking to camera at about 3. Plan for no more than 3.3. Leave about a fifth of the runtime without speech so the picture can work: a 30-second ad is 60 to 70 spoken words.
Write for the ear. A short sentence, a longer one, then a very short one. Always use contractions. Put the word that matters last.
Give every line a job: move the story, prove something or answer a doubt. Cut any line the picture already says.
Use concrete nouns and ordinary verbs. Replace "high quality" with the thing that makes it good. Say numbers as people do: "forty bucks", "six minutes".
Leave one or two human edges, such as a self-correction or a half laugh. Not ten.
Say the price or the ask once, plainly.
Read it aloud with a timer before generating a voice. If it runs long, delete a sentence. Do not speed up the read.`,

  bodyCraft: `Give a new reason to stay every few seconds: a new fact, a closer look, a reveal or a turn. Save the second-strongest point for the end.
Show, then say. Let the action start about half a second before the line that explains it.
Pay off part of the hook early, by about second 5. Do not repeat it in different words.
Answer the biggest doubt out loud before the halfway point, in the doubter's own words.
Keep the product in sight while you talk about it. Use several scenes instead of one long talking shot; in TikTok's own analysis, varied scenes came with 38% more conversions.
Make proof physical: a timer, a receipt, a second person, a test that could have failed. One strong proof beats three badges.
Admit a limit. "It won't fix a cracked one" makes the rest believable.
When it runs long, cut the middle first. The hook, the demo and the ask stay.`,

  ctaCraft: `Ask for one thing, and make it the next step this viewer would take anyway. Cold viewers look, comparing viewers check, ready viewers buy.
Say what happens after the tap: "it asks four questions", "your size is already picked". Removing that small unknown does more than a louder button.
Give a reason in the same breath: a guarantee, a date, a starter size.
Keep the voice the script already has. If it turns into an announcer in the last 4 seconds, rewrite it.
Keep the product on screen and moving during the ask. Put the words inside the safe area, and match them to the platform's own button.
Use a deadline, a stock count or a discount only when it is true and the landing page shows the same figure.
Do not ask for likes, tags or one-word comments for their own sake. Meta demotes that as engagement bait.
End a clip on the last strong word. A question people can disagree about, or a line that loops back to the start, beats "follow for more".`,

  visualCraft: `Decide what frame one proves. Something should already be happening in it: a pour, a cut, a face mid-word.
Plan one 9:16 master. Keep faces, product and words between about 15% and 65% of the way down, with extra room on the right for the app's buttons.
Change something on purpose: shot size, place, speed or person. No study supports a fixed number of seconds per cut, so cut when the point has landed.
Mix sources. Film people, claims and results. Generate settings, textures, metaphors and impossible angles.
Write a generation prompt like a call sheet: subject, action, setting, light, lens, one camera move, then "vertical framing with clear space for text". One action per shot. Add words in the editor, never in the prompt.
Use the real product photo as the reference, and reject any shot where the label, shape or color drifts.
Never generate a customer, a doctor or a result. That is a fake testimonial, and the FTC fines it.`,

  captionCraft: `Caption every spoken word. LinkedIn says almost 80% of its viewers watch without sound, and nobody knows in advance who else will.
Show 2 to 5 words at a time on one or two lines, timed to the voice. Break where the speaker would breathe. Keep "not" with its verb and a number with its unit.
Leave each caption up for at least 0.8 seconds.
Place captions just below the middle, ending above 65% of the way down. The rest is under buttons and text on Reels, Shorts and TikTok.
Highlight one word at a time, the one you would stress aloud.
Put contrast first: heavy type with an outline or a solid box, readable at arm's length in daylight.
Keep the headline separate from the captions. It sits higher, holds for 2 to 3 seconds, has 9 words at most and says something the voice does not.
Check names, prices and product terms by hand. A misspelled product name looks fake.`,

  soundCraft: `Get the voice right first: close, dry, no room echo. Cut breaths only where they distract.
Start sound on frame one. A real noise from the scene, such as a click, a pour or a knife, beats a whoosh.
Pick music for the pace of the speech, and never let it start over the first line. A common mix keeps it 18 to 20 dB under the voice and lets it rise in the gaps.
Drop the music out for one beat before the most important line. Silence is the cheapest emphasis there is.
Use effects to mark a cut or a reveal. Three to five in 30 seconds is plenty.
Keep the natural sound under a demo. It proves the thing is real.
Export at about -14 LUFS with peaks under -1 dBTP. That is the common target, not a published platform rule.
License the track for paid use. A trending sound that is cleared for organic posts is usually not cleared for ads.
Check it muted, then with your eyes closed. It should work both ways.`,

  testingCraft: `Change one thing at a time, or the result teaches you nothing. To test hooks, lock the body, voice, offer and ask.
Test mechanisms before wording. Round one: four to six hooks from different families on one angle, such as proof, confession, demo and price. Round two: three wordings of the winner. Round three: a new first frame under the winning line.
Write down what you expect: "a demo opening beats a question, because buyers doubt it works".
Read the number that matches the change. Hook rate judges the first 3 seconds, hold rate the body, clicks the ask. Cost per purchase decides. A high hook rate with poor sales means the hook pulled in the wrong people.
Give each version the same budget, audience and dates. Treat small gaps as noise.
Expect most to lose. About 1 creative in 20 became a clear winner in Motion's 2026 data, so plan for volume.
When results fade, replace the hook before you replace the angle.
Name files by angle, hook, body, ask and format, so results can be grouped later.`,

  awarenessGuide: `Unaware: they do not know there is a problem. Open on a scene they recognize, name the problem by about second 5, bring in the product late, and leave out the price.
Problem aware: they feel it and do not know what helps. Describe it better than they could, then show that a fix exists.
Solution aware: they know the options and are comparing. Show the difference in one test, and say why the last thing they tried failed.
Product aware: they know you and are not sure. Use proof, reviews, the guarantee and the detail they missed.
Most aware: they want it and need a nudge. Lead with the offer, the news or the date.
Move people one step per ad, not four. Colder viewers need more time: roughly 30 to 60 seconds for the first two stages, 15 to 30 in the middle, 6 to 15 for the last.
When unsure, write for problem aware. Broad targeting mixes every stage, so let the first line sort them.`,

  BENCHMARKS,
};
