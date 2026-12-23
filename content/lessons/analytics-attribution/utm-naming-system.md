---
id: "analytics-attribution/utm-naming-system"
title: "UTM Discipline: A Naming System That Keeps Your Traffic Sources Readable"
track: "analytics-attribution"
module: 2
order: 3
level: "beginner"
summary: "Set up a fixed UTM vocabulary, a shared link sheet and one monthly health number so your source reports stay readable as the team grows."
objectives:
  - "Define a closed vocabulary for source and medium and a date-coded pattern for campaign names"
  - "Build a shared link sheet that produces correctly tagged links without anyone typing parameters by hand"
  - "Track the share of sessions and orders landing in direct or unassigned to see whether the system is holding"
builds_on:
  - "Established practice: UTM campaign parameters, a convention inherited from Urchin, the analytics software Google acquired"
tags: ["utm-parameters", "campaign-tagging", "traffic-sources", "data-hygiene", "analytics-foundations"]
updated: "2026-12"
---

## The Core Idea

Source reports are only as good as the labels people type into links. One person writes `Facebook`, another `fb`, a third `facebook.com`, and your analytics tool obediently reports three separate sources. A naming system fixes the labels in advance and removes the typing, so the question "where did these buyers come from?" has one answer.

## The Baseline

UTM parameters are short tags added to the end of a link. When someone clicks, the analytics tool on the destination site reads the tags and records where the visit came from. The name comes from Urchin, the analytics software Google acquired and built its own analytics product on; UTM stands for Urchin Tracking Module. Most analytics tools read the convention.

There are five standard parameters:

| Parameter | Answers | Example |
| --- | --- | --- |
| `utm_source` | Who sent the visitor? | `newsletter` |
| `utm_medium` | What kind of channel was it? | `email` |
| `utm_campaign` | Which promotion or initiative? | `202703_launch_rug-course` |
| `utm_content` | Which version or placement? | `header-button` |
| `utm_term` | Which keyword or audience? | `beginner-weavers` |

Standard advice is to tag every link you control that points to your site from somewhere else: emails, social posts, ads, QR codes. Without tags, much of that traffic is filed under direct, the bucket for visits whose origin the tool cannot identify.

## The Upgrade

Tagging as a habit breaks as soon as a second person joins in, because nothing stops them inventing new spellings. Turn the habit into a system with five rules and one number.

### Rule 1: a closed vocabulary for source and medium

- **Medium** is the type of channel. Keep it short: `email`, `cpc`, `paid-social`, `organic-social`, `referral`, `affiliate`, `sms`, `qr`. Check how your analytics tool groups mediums into its default channels and choose values it recognizes, or your paid traffic may be filed under "other".
- **Source** is the specific sender: `instagram`, `google`, `newsletter`, `youtube`, or a partner's name.

### Rule 2: lowercase, hyphens, no spaces

Many analytics tools treat `Email` and `email` as different values. Lowercase only. Hyphens inside a word group, underscores between the parts of a campaign name.

### Rule 3: date-coded campaign names

Use one pattern for every campaign:

```text
yyyymm_objective_short-name
202703_launch_rug-course
202704_evergreen_free-pattern
```

The date prefix sorts reports in time order and stops a reused name from blending two years of results.

### Rule 4: links come from the sheet, never from memory

Keep a shared spreadsheet with dropdowns for source and medium, text fields for the rest, and a formula that assembles the final link. Every link ever issued stays as a row, with who made it and when.

### Rule 5: never tag internal links

A UTM on a link from one page of your site to another can tell the analytics tool that the visitor has just arrived from that source. The visitor's real origin, the ad or email that brought them, can be replaced by your own homepage banner. Use your tool's internal promotion or event tracking for on-site banners instead.

### The health metric

Once a month, record two figures:

```text
Unreadable session share = (direct + unassigned sessions) / all sessions
Unreadable order share   = (direct + unassigned orders)   / all orders
```

Unassigned (some tools call it "other") holds visits whose tags the tool could not match to a channel. Direct will never reach zero; people do type your address or use bookmarks. Watch the trend, not an outside benchmark. A falling or steady share means the system is holding. A jump means someone sent untagged links, a redirect is stripping the tags, or a new channel was launched outside the sheet.

## How to Apply It

1. **Export your current source and medium report** and count the distinct spellings of the same thing.
2. **Write the vocabulary:** one list for medium, one for source, and the campaign pattern. Keep it to a single tab.
3. **Build the link sheet.** Columns: date, creator, destination URL, source (dropdown), medium (dropdown), campaign, content, term, final link (formula), where it was used.
4. **Add a lowercase function** to the formula so capital letters cannot slip through.
5. **Search your site and email templates for internal links carrying UTMs** and strip them.
6. **Test one link per channel.** Click it, confirm the tags survive any redirect, and confirm the visit shows under the expected source and medium.
7. **Record the two health figures** today, and again on the first working day of each month.

## Worked Example

*Hypothetical business; numbers are illustrative.* Loomhouse Studio sells online weaving courses. Three people publish links: the founder Ines, a part-time social manager, and a freelance email writer. In February, the source report shows eleven rows that are all Instagram or the newsletter under different spellings, and the health figures are poor: 41 percent of sessions and 38 percent of orders sit in direct or unassigned.

Ines looks for the cause before blaming the platforms. She finds three:

- The weekly newsletter has no tags at all, so its clicks from email apps arrive with no referrer, the note a browser passes along saying which site a click came from.
- A link-in-bio tool redirects through a page that drops the parameters.
- The homepage banner for the spring course carries `utm_source=homepage`, which overwrites the true source of anyone who clicks it.

She writes a vocabulary of eight mediums and nine sources, builds the sheet, and removes the banner tag. The newsletter's main button becomes:

```text
https://loomhouse.example/rug-course?utm_source=newsletter&utm_medium=email&utm_campaign=202703_launch_rug-course&utm_content=main-button
```

She swaps the bio tool's setting so it passes parameters through, and tests each link.

By the end of April the eleven rows have collapsed into two, and the unreadable share is 24 percent of sessions and 21 percent of orders. The newsletter, previously invisible, is credited with a visible share of course sales.

## Common Mistakes

- **Free-text fields in the builder.** If people can type a medium, they will invent one. Use dropdowns.
- **Putting personal data in tags.** Never place an email address or name in a UTM; it lands in your analytics data and in browser histories.
- **Tagging and forgetting the redirect.** Link shorteners and bio tools sometimes drop parameters. Test the full click path.
- **Expecting UTMs to settle attribution.** They label the click that arrived. They do not see views, word of mouth or a later visit on another device.

## Action Step

Open your analytics source and medium report for the last 30 days. Write down the number of distinct rows that refer to the same real source under different spellings, and calculate your unreadable session share. Then draft your medium list, eight values or fewer, on one page.

## Quiz

### Q1. Your report shows `Instagram / social`, `instagram / paid-social`, `ig / Social` and `instagram.com / referral`. What is the root fix?
- [ ] Merge the rows by hand in a spreadsheet each month
- [ ] Stop tagging Instagram links so the tool can classify them itself
- [x] A closed vocabulary and a shared link sheet with dropdowns
- [ ] Ask each team member to be more careful when typing tags

**Why:** The spellings exist because people type values freely. A fixed list and a builder remove the opportunity; manual clean-up and good intentions do not last.

### Q2. A marketer adds `utm_source=blog&utm_medium=banner` to a banner on the company's own blog that links to the pricing page. What is the likely effect?
- [x] Visitors who click it can lose their original source, so the ad or email that brought them stops getting credit
- [ ] The banner's clicks will be ignored by the analytics tool
- [ ] Nothing changes, because internal tags are filtered out automatically
- [ ] Pricing page conversion rate will be double counted

**Why:** A UTM signals a new arrival from that source. On an internal link it can replace the real origin with your own site, which is why on-site promotions need event tracking instead.

### Q3. Your unreadable order share rises from 22 percent to 35 percent in one month while total orders are flat. What should you check first?
- [ ] Whether brand awareness has surged
- [ ] Whether the vocabulary needs more medium values to cover the new traffic
- [ ] Whether to stop reporting on direct traffic
- [x] Whether recent links went out untagged or a redirect strips tags

**Why:** A sudden jump with flat sales points to a tagging failure, not a change in buyer behavior. Look for untagged links or stripped parameters before drawing any marketing conclusion.
