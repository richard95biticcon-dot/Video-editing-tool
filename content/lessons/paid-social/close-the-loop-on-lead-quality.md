---
id: "paid-social/close-the-loop-on-lead-quality"
title: "Close the Loop on Lead Quality: Send Sales Outcomes Back to the Platform"
track: "paid-social"
module: 7
order: 5
level: "advanced"
summary: "Define a qualified-lead event, send it from your CRM back to the ad platform, and judge every ad on cost per qualified lead instead of cost per form fill."
objectives:
  - "Define a qualified-lead event that sales can apply consistently and a CRM can send back to the ad platform"
  - "Build a cost-per-qualified-lead scoreboard by ad and use it to overrule cost per lead"
  - "Choose between native lead forms and higher-friction landing pages, and select a proxy event for a long sales cycle"
builds_on:
  - "Alex Hormozi — $100M Leads: the aim of advertising is engaged leads, not the largest count of names"
  - "Established practice: uploading offline conversion events from a CRM to the ad platform"
tags: ["lead-generation", "lead-quality", "offline-conversions", "crm", "measurement"]
updated: "2026-12"
---

## The Core Idea

A lead campaign optimized for form fills will find the people most willing to fill in forms. Those are often not the people most likely to buy. Unless the platform is told which leads turned into real opportunities, it keeps buying the cheap kind, and your reports keep congratulating it.

## The Baseline

In *$100M Leads*, Alex Hormozi separates a lead, meaning anyone you can contact, from an engaged lead, meaning someone who has shown real interest in what you sell. His argument is that the second group is the true output of advertising. By that standard, a long list of names who never respond is a cost, not an asset.

The established technical counterpart is the offline conversion upload. Ad platforms let you send back events that happen after the form, such as a qualified call or a signed contract, matched to the original ad interaction through a click identifier or hashed contact details. The platform can then report on those events and, with enough of them, optimize delivery toward them.

The principle and the plumbing both exist. What most advertisers lack is the loop that joins them: a shared definition of quality, a routine for returning it, and rules for using it.

## The Upgrade

### 1. Define the qualified-lead event

Write a definition that two salespeople would apply identically. Use three or four yes-or-no criteria, and attach the event to a CRM stage change, never to someone's opinion.

```
Qualified lead = ALL of:
- [fit criterion: location, company size or ownership]
- [need criterion: the problem you solve is present]
- [means criterion: stated budget at or above your minimum]
- [engagement criterion: answered a call or booked a consultation]
```

### 2. Send it back

Capture the platform's click identifier with every lead and store it on the CRM record. When a lead reaches the qualified stage, send the event to the platform with that identifier, or with hashed email and phone when no identifier exists. Send it promptly; platforms accept offline events only for a limited time after the ad interaction. Handle contact data with consent and according to the privacy rules where you operate. This is educational guidance, not legal advice.

### 3. Switch optimization when volume allows

Keep optimizing for raw leads while reporting on qualified ones. Move optimization to the qualified event only when it fires often enough for the platform's learning requirement (see the lesson Size Your Daily Budget From Your CPA, Not From Your Comfort Level). Until then, the returned data still drives your own decisions.

### 4. Score ads on cost per qualified lead

| Ad | Spend | Leads | CPL | Qualified | Qualified rate | CPQL |
| --- | --- | --- | --- | --- | --- | --- |

CPL is cost per lead: spend divided by leads. CPQL is spend divided by qualified leads. When the two rank ads differently, CPQL wins.

### 5. Decide how much friction to add

Native lead forms open inside the app and fill in contact details automatically. Volume is high and intent is often low. A landing page with deliberate friction asks for effort and filters people out.

- **Add friction** when sales capacity is the constraint, or when the qualified rate is too low for the team to work every lead quickly.
- **Remove friction** when the team has spare capacity and the qualified rate is healthy, so volume is what you lack.
- Add honest friction only: qualifying questions, a visible price range, a required calendar booking. Never hide terms to force a filter.

### 6. Use a proxy for long sales cycles

If a sale takes months, the platform cannot learn from it. Choose an earlier event that occurs within days and check it against history: among past leads, did those who reached the proxy close at a clearly higher rate than those who did not? If so, optimize on the proxy and review the link to closed sales every quarter.

## How to Apply It

1. **Agree the qualified definition** with whoever handles sales, and create the matching CRM stage.
2. **Capture the click identifier** in a hidden form field and confirm it arrives on new CRM records.
3. **Set up the return path** through your CRM's integration, a connector tool or a scheduled file upload.
4. **Verify one week of data:** qualified events in the CRM should closely match those the platform received.
5. **Build the CPQL scoreboard** by ad and review it weekly beside CPL.
6. **Apply the friction rule** to your form, based on capacity and qualified rate.
7. **Check event volume monthly** and switch optimization when it is sufficient.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tarnbrook IT runs outsourced IT support for small offices in one metro area, with a typical contract around $40,000 a year and one salesperson who can run about twelve assessment calls a week. Contracts are signed six to ten weeks after first contact.

Qualified means: has ten or more staff, is located in the service area, states a monthly budget at or above the smallest plan, and books an assessment call. Because signing takes too long, assessment booked is also the proxy event; past records show nearly all signed contracts began with one.

Last month's scoreboard:

| Ad | Spend | Leads | CPL | Qualified | Qualified rate | CPQL |
| --- | --- | --- | --- | --- | --- | --- |
| Free office security checklist, native form | $1,500 | 100 | $15 | 8 | 8% | $187.50 |
| See monthly pricing for your team size, landing page with budget question | $1,500 | 30 | $50 | 12 | 40% | $125.00 |

On CPL the checklist wins easily and had been getting most of the budget. On CPQL it loses, and it handed the salesperson 92 dead-end calls. One person cannot work 100 form fills quickly and only 8% of them qualify, so the friction rule says add friction. The owner moves budget toward the pricing ad, adds a budget question to the native form, and keeps sending booked assessments back to the platform until there are enough to optimize on.

## Common Mistakes

- **Qualifying by feel.** If the definition changes with the salesperson's mood, the platform learns noise. Use fixed criteria tied to a CRM stage.
- **Sending only wins back.** Closed deals are too few and too late. Send the earlier qualified event as well.
- **Switching optimization too soon.** A starved ad set stops delivering. Report on qualified leads first, optimize on them later.
- **Blaming the ads for slow follow-up.** Leads contacted days later qualify less often. Measure speed to first contact before judging lead quality.
- **Choosing a proxy without checking it.** Confirm from past records that the proxy separates buyers from non-buyers.

## Action Step

Write your qualified-lead definition as three or four yes-or-no criteria and send it to the person who handles sales for one round of edits. Then open your last 20 leads, mark each qualified or not against it, and calculate your current qualified rate.

## Quiz

### Q1. Ad A has a CPL of $12 and a 5 percent qualified rate. Ad B has a CPL of $40 and a 25 percent qualified rate. Which should get more budget?
- [ ] Ad A, because it produces leads at less than a third of the cost
- [ ] Neither, because the qualified rates are too different to compare
- [x] Ad B, because its cost per qualified lead is $160 against $240 for Ad A
- [ ] Ad A, because higher volume gives the platform more data

**Why:** CPQL is CPL divided by qualified rate: $12 / 0.05 = $240 and $40 / 0.25 = $160. The cheaper lead is the more expensive opportunity.

### Q2. Your sales team is fully booked and most native-form leads do not answer the phone. What does the friction rule say?
- [ ] Remove form fields so that more leads come in
- [ ] Raise the budget, so the platform has more room to find people who will answer the phone
- [ ] Stop following up on leads until capacity frees up
- [x] Add honest qualifying steps, such as a budget question or a required booking

**Why:** When capacity is the constraint and quality is low, extra friction filters out low-intent contacts so the team spends its limited time on real prospects.

### Q3. Your average sale closes four months after the lead arrives, and you get only a handful of sales each month. What should the platform optimize toward?
- [x] An earlier event, such as a held consultation, that past data links strongly to closing
- [ ] Closed sales, because they are the only outcome that reflects real revenue for the business
- [ ] Link clicks, because they are the most frequent event
- [ ] Raw form fills permanently, since nothing better is possible

**Why:** Closed sales arrive too late and too rarely for the platform to learn from. A validated proxy that occurs within days gives it a usable signal that still tracks real revenue.
