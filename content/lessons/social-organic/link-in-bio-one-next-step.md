---
id: "social-organic/link-in-bio-one-next-step"
title: "One Link, One Next Step: Fix the Path From Profile to Signup"
track: "social-organic"
module: 2
order: 4
level: "beginner"
summary: "Cut your profile link to one primary action, check the message matches from post to bio to page, and tag links so you can read signup rate by platform."
objectives:
  - "Apply a one-primary-action rule to a link-in-bio page"
  - "Run a message-match check across post, bio and destination page"
  - "Tag profile links per platform and calculate click-to-signup rate by source"
builds_on:
  - "Steve Krug — Don't Make Me Think: a page should be self-evident"
  - "Established analytics practice: campaign-tagged links (UTM parameters)"
tags: ["link-in-bio", "message-match", "utm-tracking", "conversion", "email-signup"]
updated: "2026-12"
---

## The Core Idea

Someone who taps the link on your profile has already done the hard part: they read a post, visited your profile, and wanted more. Most profiles then hand them a menu and ask them to work out what to do. Give them one obvious next step, make it match what brought them there, and measure how many finish it.

## The Baseline

Steve Krug's *Don't Make Me Think* is a book about web usability, and its central rule is in the title. A good page is self-evident: a visitor can look at it and know what it is and what to do without stopping to reason it out. Every small question a page raises ("Where do I start? Is this clickable? Which of these is the one I want?") adds a little effort, and enough of those and people leave. Krug's advice is to remove the questions: make the important thing obvious, cut what competes with it, and use the words visitors expect.

## The Upgrade

The link-in-bio page is where this principle gets broken most often on social. Because a profile usually allows very few links, people use a link-menu tool and add everything: newsletter, shop, podcast, booking page, latest video, three other social accounts, a discount code. Ten equal buttons is ten questions. Here is the principle turned into three checks for this specific step.

### Check 1: the one-primary-action rule

Decide the single action you most want from a profile visitor this quarter. For most accounts in this track it is an email signup. Then:

- If you can, link straight to the page where that action happens and skip the menu entirely.
- If you need a menu, the primary action goes first, looks different from everything else (larger, filled, or with a short line of benefit copy), and the label says what the visitor gets.
- At most two secondary links below it, visually quieter. Everything else comes off. Links to your other social profiles are the first to go: you worked to get this person off a feed.

The test: cover the page with your hand, reveal it for two seconds, and ask a friend where they would tap.

### Check 2: message match

Message match means the promise stays the same, in the same words, at every step. A visitor arrives with a phrase in their head. If the next screen uses a different phrase, they wonder whether they are in the right place.

Lay the three steps side by side:

| Step | What to compare |
| --- | --- |
| Post or bio call to action (the line that asks the reader to do something) | The exact name of the thing and its benefit |
| Link label | Same name, same benefit |
| Destination headline and button | Same name, same benefit, and the form visible without hunting |

If the post says "the 5-day starter guide", the label should not say "Newsletter" and the page should not say "Join our community".

### Check 3: tagged links per platform

A click count on the menu tells you people tapped. It does not tell you who signed up. To see that, give each platform its own version of the link using UTM parameters, the standard tags most analytics and email tools read:

```text
https://yoursite.example/guide?utm_source=instagram&utm_medium=social&utm_campaign=bio
https://yoursite.example/guide?utm_source=linkedin&utm_medium=social&utm_campaign=bio
https://yoursite.example/guide?utm_source=x&utm_medium=social&utm_campaign=bio
```

Then calculate, per platform:

```text
click-to-signup rate = signups from that source / clicks from that source
```

Be honest about the limits. Privacy settings, in-app browsers and people who sign up later on another device mean some signups will not carry the tag. Treat the numbers as a comparison between platforms, not an exact count. Two readings matter:

- **Plenty of clicks, low rate:** the destination page or the message match is the problem.
- **Good rate, few clicks:** the page works; the bio, pin or link label is not sending enough people.

## How to Apply It

1. **Name the primary action** in one sentence: "A profile visitor should ___."
2. **List every link currently offered** and delete all but the primary and at most two others.
3. **Rewrite the primary label** to state the benefit, using the same words as your bio and pinned post.
4. **Open the destination on a phone.** Confirm the headline repeats the promise and the form is on the first screen.
5. **Create one tagged link per platform** and place each on its own profile.
6. **After 30 days, calculate click-to-signup rate per source** and fix the weaker side of the path.

## Worked Example

*Hypothetical business; numbers are illustrative.* Mateus runs Crumb & Clock, an online sourdough school with a paid six-week course. His free offer is a seven-day starter email course. He posts on Instagram and LinkedIn.

His link menu has nine buttons: course, blog, YouTube, flour discount, podcast guest spot, gift cards, "Newsletter", contact, and a tip jar. In a month the menu gets 410 taps and his list grows by 23, and he cannot tell where those came from.

He applies the three checks:

- **Primary action:** start the seven-day starter course. That becomes a large filled button reading "Free: bake your first loaf in 7 days". Below it, two quiet text links: the paid course and contact. Six buttons go.
- **Message match:** his bio said "Sourdough tips", the button said "Newsletter" and the page headline said "Stay in touch". All three now use "your first loaf in 7 days".
- **Tags:** separate links for Instagram and LinkedIn.

Thirty days later:

| Source | Clicks | Signups | Rate |
| --- | --- | --- | --- |
| Instagram | 290 | 87 | 30% |
| LinkedIn | 60 | 27 | 45% |

He expected LinkedIn to be a waste of time. It converts better per click but sends few people, so the fix there is upstream: he adds the "first loaf in 7 days" line to his LinkedIn headline and featured area. Instagram's volume is fine, so he tests a shorter form on the page instead.

## Common Mistakes

- **Treating the menu as a sitemap.** It is a signpost. Everything else can live on your website.
- **A label that names the format.** "Newsletter" says what it is. "One bread fix every Sunday" says why to want it.
- **Sending people to a homepage.** The homepage raises the same questions the menu did. Link to the page with the form.
- **One untagged link everywhere.** You lose the source. Tag per platform from day one.

## Action Step

Open your profile link on your phone and count the options. Write your one primary action, remove or demote everything else until there are three links or fewer, and rewrite the top label to match the wording in your bio. Then build one tagged link for your primary platform and swap it in.

## Quiz

### Q1. Your tagged LinkedIn link shows 500 clicks and 15 signups in a month. Where is the problem most likely to be?
- [ ] The bio and pin, which are not sending enough people
- [x] The destination page, or its match with the promise
- [ ] LinkedIn's audience is wrong for you
- [ ] The UTM tags are malformed

**Why:** Clicks are plentiful, so the profile is doing its job. A 3% rate points at what happens after the tap: the page, the form or a mismatched promise.

### Q2. Your post promises "the client onboarding checklist". Which link label keeps message match?
- [ ] "Free templates and resources for freelancers"
- [ ] "Join my weekly newsletter"
- [ ] "See how we can work together"
- [x] "Get the client onboarding checklist"

**Why:** The visitor arrives holding that exact phrase. Repeating it confirms they are in the right place without making them think.

### Q3. You need to keep a link menu because you also sell a product. What is the right setup?
- [ ] List every page alphabetically so nothing is favoured
- [ ] Put the newest link at the top each week
- [x] One visually dominant primary action, then at most two quieter secondary links
- [ ] Use identical buttons so the page looks tidy

**Why:** Equal buttons force a choice. A clear visual hierarchy makes the next step self-evident while still leaving a path to the product.
