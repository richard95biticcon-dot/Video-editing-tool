---
id: "paid-social/naming-conventions-and-utms"
title: "Name Everything So You Can Analyze Anything: Naming Conventions and UTMs"
track: "paid-social"
module: 2
order: 3
level: "beginner"
summary: "Build a fixed-order naming scheme and a URL parameter template that let you sort results by angle, format, audience and date in a spreadsheet."
objectives:
  - "Write campaign, ad set and ad names from a fixed-field template that a spreadsheet can split into columns"
  - "Set up URL parameters that pass those names to site analytics automatically"
  - "Run the stranger test and a five-minute monthly audit to keep naming from drifting"
builds_on:
  - "Established practice: structured campaign names and UTM parameters on destination URLs so ad platform data and site analytics can be joined"
tags: ["naming-conventions", "utm-parameters", "reporting", "account-setup", "analytics"]
updated: "2026-12"
---

## The Core Idea

A name is the only label that travels with an ad into every export, dashboard and analytics tool. If names follow one fixed pattern, you can answer questions such as "which angle worked best across all campaigns this quarter" with a filter. If they do not, the same question means opening ads one at a time and trusting your memory.

## The Baseline

Established practice has two halves.

**Structured names.** Instead of "New campaign 3 - copy", each campaign, ad set and ad gets a name built from agreed pieces of information, such as the objective, the audience and the creative (the image or video in the ad).

**UTM parameters.** These are tags added to the end of a destination URL (utm_source, utm_medium, utm_campaign, utm_content and utm_term) that tell your site analytics where a visitor came from. They originated with the Urchin analytics software that Google later acquired, which is where the name comes from, and most analytics tools read them. With them in place, the ad platform's view (spend, impressions, clicks) and the site's view (sessions, sign-ups, orders) can be joined on a shared label.

That is correct and most advertisers agree with it. Accounts still end up unreadable within months, because the practice says to use a convention without specifying one that survives real use.

## The Upgrade

A convention survives when it is rigid enough to parse and cheap enough to follow. That takes a fixed template, URL tags that fill themselves in, and a routine check.

### 1. A fill-in template with fixed field order

Rules: one delimiter between fields (underscore), a hyphen inside a field if you need a space, lowercase only, every field always present (use `na` when it does not apply), values chosen from a short written list.

```text
CAMPAIGN:  market_objective_offer_launchdate
           uk_leads_freetrial_2026-11

AD SET:    audience_placement_optevent
           broad-25plus_auto_trialstart

AD:        angle_format_hook_creator_version_date
           noshow_video_textmsg_staff-amy_v2_2026-11
```

Because order and delimiter never change, "split text to columns" in any spreadsheet turns names into filterable columns. The ad name carries the fields you will analyze most: **angle** (the argument the ad makes), **format** (video, image, or carousel, a set of images the viewer swipes through), **hook** (the opening idea) and **date**.

Write dates as year-month so they sort correctly as text.

### 2. Dynamic URL parameters

Typing UTMs by hand guarantees typos. Most ad platforms offer placeholders that insert the campaign, ad set and ad names into the URL automatically. On Meta at the time of writing they look like this:

```text
utm_source=meta&utm_medium=paid_social
&utm_campaign={{campaign.name}}
&utm_term={{adset.name}}
&utm_content={{ad.name}}
```

Other platforms use their own placeholder syntax, so copy it from their current documentation. Two cautions. Keep source and medium values identical everywhere, since "Meta", "meta" and "facebook" become three sources in analytics. And name things correctly *before* publishing: on some platforms the placeholder keeps passing the name the item had when it first went live, so a later rename fixes the report but not the URL.

### 3. The stranger test and the monthly audit

**The stranger test:** could someone who has never seen the account read last quarter's export and tell you, from names alone, what each ad was arguing, in what format, to whom, and when it started? If they would have to ask you, the scheme is missing a field or has undefined abbreviations.

**The five-minute monthly audit:**

| Check | Pass condition |
| --- | --- |
| Export ad names, split by underscore | Every name yields the same number of fields |
| Scan each column for values | Only values from the written list appear |
| Search for "copy", "new", "test2", "final" | Zero results |
| Open analytics, group by source and medium | One row for each platform, no near-duplicates |
| Click one live ad through to the site | The URL shows filled-in names, not raw placeholders |

Fix what fails the same day. Drift caught monthly is a five-minute rename; drift caught yearly is a dataset you cannot use.

## How to Apply It

1. **List the questions you want to answer** from reports, such as "which angle, which format, which audience, which month". Each becomes a field.
2. **Write the allowed values** for every field in a shared document. Keep each list short and define each abbreviation once.
3. **Set the three templates** using the fixed order above, adjusted to your fields.
4. **Add the dynamic parameters** at the ad level or in your platform's URL parameter setting, and save them as a snippet.
5. **Publish one ad, click it, and read the URL** in the browser to confirm the names came through.
6. **Put the audit in your calendar** for the first working day of each month.

## Worked Example

*Hypothetical business; details are illustrative.* Slotwise makes appointment software for hair salons and advertises a free trial. After a year, the account holds names such as "Trial push NEW", "Sarah video v2 FINAL" and "Lookalike test (copy)". The founder asks which message drove trials last quarter, and the marketer needs two days to open 60 ads and guess.

They define fields and values:

- **Angle:** noshow (reduce missed appointments), frontdesk (less phone time), switch (easy migration)
- **Format:** video, image, carousel
- **Creator:** staff-amy, customer, na

A new ad becomes `noshow_video_textmsg_customer_v1_2026-11` inside ad set `broad-25plus_auto_trialstart` in campaign `uk_leads_freetrial_2026-11`. The dynamic parameters pass all three names to analytics.

A month later the same kind of question takes minutes. The export splits into columns, and a pivot table by angle (a spreadsheet summary that groups rows by one column) shows trial starts and cost for each one across every campaign. Analytics, grouped by utm_content, shows which ads sent visitors who went on to book a demo. In this illustration the no-show angle leads on both, which tells the team what to brief next.

The first audit finds two ads with seven fields instead of six (someone added "blue") and one with "Video" capitalized. Three renames, done.

## Common Mistakes

- **Free-text fields.** "salons", "hairdressers" and "stylists" split one audience into three rows. Choose from the written list.
- **Too many fields.** A twelve-part name gets abandoned. Keep only fields tied to a question you will ask.
- **Skipping fields that do not apply.** A missing field shifts every later column. Enter `na`.
- **Putting personal data in URLs.** Never pass emails, names or phone numbers in parameters. It breaches platform and analytics terms and may breach privacy law.
- **Renaming live ads freely.** Where the URL keeps the original name, the platform and analytics stop matching. Get it right at launch.

## Action Step

Write your three templates and the allowed values for each field on one page. Beside the current names of your five highest-spending active ads, write the name each would carry under the template; that is your test of whether the fields work. Use the template for the next ad you publish, and paste the dynamic parameter snippet into a note you can reuse.

## Quiz

### Q1. A team wants to compare results for video versus image ads across all campaigns for the last six months. Which setup makes that a two-minute job?
- [ ] A separate campaign for each format
- [ ] Descriptive names written freely by whoever builds the ad
- [ ] A notes document listing which ads are videos
- [x] A format field in the same position in every ad name

**Why:** A fixed position lets a spreadsheet split names into columns and filter or pivot by format. Separate campaigns fragment the account, and free text cannot be parsed reliably.

### Q2. Analytics shows three traffic sources: "meta", "Meta" and "facebook-ads". What is the underlying problem and fix?
- [x] Source values were typed inconsistently; fix one value in a reusable snippet
- [ ] The analytics tool is broken; switch tools
- [ ] Three campaigns are running; merge them
- [ ] The dynamic placeholders failed; remove all UTMs

**Why:** Analytics treats each spelling as a different source. One saved parameter snippet with fixed source and medium values removes the variation.

### Q3. During the monthly audit, most ad names split into six fields but four split into five. What does that most likely mean?
- [ ] Those four ads are underperforming and need new creative
- [ ] The platform shortened the names when they were exported
- [x] A field was skipped instead of being entered as na
- [ ] Those ads have no URL parameters

**Why:** An omitted field moves every following value one column left, so those ads will be misfiled in any analysis. Entering na keeps the field count constant.
