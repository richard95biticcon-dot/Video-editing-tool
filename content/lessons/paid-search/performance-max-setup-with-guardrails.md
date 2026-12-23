---
id: "paid-search/performance-max-setup-with-guardrails"
title: "Set Up Performance Max With Guardrails Instead of Blind Trust"
track: "paid-search"
module: 7
order: 3
level: "advanced"
summary: "Work through a seven-point guardrail checklist and a regret review before launch, so a Performance Max campaign can only spend where you would have approved."
objectives:
  - "Check goals, exclusions, structure and automation settings against a pre-launch guardrail checklist"
  - "Decide which automatic features to limit and which steering inputs to supply for a given business"
  - "Run a regret review that turns every unwanted spending path into a guardrail or a recorded accepted risk"
builds_on:
  - "Google Ads documentation: Performance Max as a goal-based campaign serving across Google inventory from one campaign"
tags: ["performance-max", "campaign-setup", "brand-exclusions", "automation-guardrails", "conversion-goals"]
updated: "2026-12"
---

## The Core Idea

Performance Max will pursue the goal you give it through any route you leave open. It has no sense of which routes you would be embarrassed to pay for. The setup flow lets you launch with nearly every route open, so the judgment has to come from you, in writing, before the first dollar is spent.

## The Baseline

Google's documentation describes Performance Max as a goal-based campaign type. From a single campaign it can serve across search results, Shopping listings, video, display, maps, email and feed placements. You supply conversion goals, a budget, optionally a bidding target, creative assets (headlines, descriptions, images, video), a product feed if you sell products, and audience signals: hints about who your customers are. The system then decides which person sees which ad on which surface.

That description is accurate, and the approach can work well when the goal is trustworthy. The weakness is in what the setup flow treats as optional. You can launch without excluding your own brand name, without limiting which pages it sends people to, and with goals that count actions worth nothing. Each of those is a quiet way for the campaign to hit its number while missing your intent.

## The Upgrade

Two tools: a guardrail checklist, then a regret review. Feature names and locations change, so confirm the current options in your account; the seven questions stay the same.

### The guardrail checklist

| # | Guardrail | What to confirm before launch |
| --- | --- | --- |
| 1 | **Goals and values** | Only actions that represent real business outcomes are set as goals for this campaign. Each has a value you can defend. Soft actions such as page views are observed, not optimized. |
| 2 | **Brand exclusions** | Your own brand terms are excluded, so the campaign cannot meet its target by collecting people who were already looking for you. Brand runs in its own Search campaign. |
| 3 | **Negatives and placements** | Your account-level negative keyword list applies, along with placement and content exclusions for places you do not want to appear. |
| 4 | **Asset group structure** | One asset group per product theme or audience, each with creative and a landing page that match. No single catch-all group. |
| 5 | **Steering inputs** | Audience signals built from your own customer data, and search themes describing the demand you want. These are starting hints, not fences, so choose them deliberately. |
| 6 | **Automatic creation** | Decide on automatic landing page selection and automatically created text or media. Turn them off, or exclude specific pages (careers, blog, support, policy pages), unless you have a reason to allow them. |
| 7 | **New-customer and location settings** | State whether the campaign should favor new customers, and confirm location targeting means people who are in your area, not people merely interested in it. |

### The regret review

After the checklist, write the answer to one question: **what could this campaign spend money on that I would not have approved if asked?** List every path you can think of. Each line gets one of two endings: a guardrail that closes it, or the words "accepted risk" with the number you will watch.

```text
REGRET REVIEW
Could spend on:                 Closed by / Accepted risk + watch metric
1. ____________________________ -> ____________________________
2. ____________________________ -> ____________________________
3. ____________________________ -> ____________________________
Launch only when every line has an ending.
```

The review matters because no checklist covers your particular business. A clinic, a software trial and a furniture store each have different ways to waste money.

## How to Apply It

1. **Confirm you are ready for this campaign type.** If conversion tracking is unreliable or volume is thin, go back to Choose the Right Campaign Type: Search, Shopping or Performance Max.
2. **Audit the campaign goals.** Remove every goal that is not a real outcome. For lead generation, optimize to qualified leads if you import them.
3. **Create the brand list and exclude it.** Include common misspellings.
4. **Apply account-level negatives and placement exclusions** before launch, not after the first report.
5. **Draft asset groups on paper first**: theme, audience signal, landing page, five proof points. If two groups would share the same page and message, merge them.
6. **Set each automatic creation feature on purpose** and list excluded pages.
7. **Write the regret review**, close each line, and save it with the launch date.
8. **Set a first review date** two to three weeks out, long enough to cover your conversion delay.

## Worked Example

*Hypothetical business; numbers are illustrative.* Harbor & Pine Kitchens remodels kitchens in one metropolitan area. A typical project is $38,000, and the firm closes about one in five qualified consultations. It plans a Performance Max campaign at $120 a day alongside its Search campaigns.

The first draft, built by following the setup flow, had three goals: consultation form, phone call and "viewed gallery page". The checklist changed it:

- **Goals:** gallery views were demoted to observation. The form and calls over 60 seconds stay, and qualified consultations imported from the booking system carry the highest value.
- **Brand:** "Harbor & Pine" and its misspellings were excluded.
- **Structure:** two asset groups, full remodels and cabinet refacing, each with its own page and project photos.
- **Automatic creation:** landing page selection was restricted after the owner saw the site included a careers page and a blog post on painting cabinets yourself.
- **Location:** changed to people present in the service area.

The regret review produced five lines:

```text
1. Job seekers reaching the careers page   -> page excluded; "jobs" negatives
2. DIY researchers                         -> blog excluded; DIY negatives
3. Homeowners 90 minutes away              -> presence-only location setting
4. Spam form submissions                   -> form verification; bid to qualified leads
5. Children's video and game placements    -> placement and content exclusions
```

A sixth line, "display impressions to people who never click", was marked accepted risk, with cost per qualified consultation as the watch metric.

## Common Mistakes

- **Leaving a soft goal active.** The system will find the cheapest way to produce it. Optimize only to outcomes you would pay for.
- **Launching, then adding guardrails after the first bad report.** Each large change can disturb learning. Set them before launch.
- **Judging success with brand traffic included.** Without brand exclusions, a flattering return figure may be demand you already owned.
- **Skipping the written review.** An unwritten worry is forgotten by week three. Write it down with the metric that would confirm it.

## Action Step

Open a blank page and write the regret review for a Performance Max campaign you run or plan to run. List at least five things it could spend on that you would not approve, and next to each write the setting that closes it or "accepted risk" plus the metric you will check.

## Quiz

### Q1. A software company sets "pricing page view" and "trial signup" as goals for a new Performance Max campaign. What is the likely result?
- [x] The campaign drives many cheap pricing page views, because that is the easiest goal to produce
- [ ] The campaign ignores page views and focuses on trials
- [ ] Nothing changes, since goals only affect reporting
- [ ] The campaign will refuse to launch with two goals

**Why:** Anything set as a goal becomes something the system buys more of, and it favors the action that is cheapest to generate.

### Q2. An owner says, "I added my customer list as an audience signal, so the campaign will only reach people like my customers." What is the accurate response?
- [ ] Correct, audience signals restrict who sees the ads
- [ ] Wrong, audience signals are ignored entirely
- [ ] Correct, provided the list is large enough
- [x] Signals are hints for where to start; limits come from exclusions and settings, so those need checking too

**Why:** Audience signals steer early learning but do not confine reach, which is why exclusions carry the guardrail role.

### Q3. Your regret review lists "people searching our own brand name". Which ending fits best?
- [ ] Accepted risk, because brand clicks convert well
- [ ] Raise the budget so brand and non-brand both get covered
- [x] Add a brand exclusion and serve brand searches from a separate Search campaign
- [ ] Remove the brand name from all headlines

**Why:** Excluding brand keeps the campaign from meeting its target with demand you already had, and a separate campaign lets you see and control brand spend.
