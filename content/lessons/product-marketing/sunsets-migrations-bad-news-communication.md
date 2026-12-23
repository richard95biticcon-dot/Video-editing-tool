---
id: "product-marketing/sunsets-migrations-bad-news-communication"
title: "Sunsets, Migrations and Plan Changes: Communicate Bad News Without Losing Trust"
track: "product-marketing"
module: 7
order: 5
level: "advanced"
summary: "Write a retirement or plan-change notice in a fixed five-part order, send it on a three-touch timeline, and give the hardest-hit customers a person instead of an email."
objectives:
  - "Segment affected customers by impact and assign the right channel and sender to each tier"
  - "Write a bad-news notice in a fixed order with an honest reason and a clear path forward"
  - "Track migration completion, support volume and churn in the affected group against the rest"
builds_on:
  - "Established practice: end-of-life and migration communication plans that give customers notice, reasons and a path forward"
tags: ["sunset", "migration", "customer-communication", "churn", "trust", "plan-changes"]
updated: "2026-12"
---

## The Core Idea

Customers forgive a company for removing something they relied on far more readily than they forgive finding out late, by accident, or through a euphemism. The decision itself costs you some goodwill; the way you communicate it decides how much. Clear notice, a real reason and visible help keep the loss small.

## The Baseline

Retiring a feature, forcing a migration or changing a plan is a normal part of running a product. The accepted way to handle it is an end-of-life communication plan built on three commitments:

- **Notice:** tell customers well before the change takes effect, so they can prepare.
- **Reasons:** explain why it is happening.
- **A path forward:** say what replaces the thing being removed, or how to move elsewhere.

This is established practice with no single author. It tends to fail in the detail: the notice is long and vague, goes to everyone identically, arrives once, and nobody checks what happened afterwards.

## The Upgrade

### Segment by impact before you write

Not every customer loses the same amount. Sort the affected group into three tiers using actual usage, not plan name.

| Tier | Definition | Channel and sender |
| --- | --- | --- |
| Heavy | The change breaks a workflow they depend on, or raises their cost materially | A named person contacts them directly before the general notice goes out |
| Moderate | They use the thing sometimes; a substitute exists | Personal-style email from an account or support lead, in-product notice, clear guide |
| Light or none | They have not used it recently, or the change does not touch them | Brief note in release notes; no interruption |

### The five-part message, in this order

```text
SUBJECT: [What is changing] on [date] - what you need to do

1. WHAT CHANGES   One sentence. Name the feature or plan plainly.
2. FOR WHOM       Who is affected and who is not. If it is "you", say so.
3. BY WHEN        The date it takes effect, and any earlier deadline.
4. WHAT YOU NEED TO DO   Numbered steps, or "nothing" if that is true.
5. WHAT WE WILL DO FOR YOU   Migration help, export, credit, extension,
                              and how to reach a person.

WHY: Two or three honest sentences on the reason.
```

A customer skimming the first three lines must already know whether to keep reading. The reason sits after the facts so it explains the news instead of delaying it.

### The trust rule

- **No burying.** The change gets its own message with a subject line that names it. It is never paragraph six of a product update, and never hidden in revised terms alone.
- **An honest reason.** If few people use the feature and it is expensive to maintain, say that. Do not dress a removal or price rise as an improvement.
- **A way out.** Customers can export their data and leave without obstruction. Notice requirements for plan and price changes differ by country and contract — this is educational, not legal advice, so check yours.

### Three touches

| Touch | Timing | Purpose |
| --- | --- | --- |
| 1. Announcement | As early as you can commit to the date; longer for heavier changes | Full five-part message; heavy tier contacted personally first |
| 2. Reminder | Around the midpoint | Sent only to those who have not yet acted; repeats date and steps |
| 3. Final notice | Shortly before the date | Last call, plus in-product notice at the point of use |

Stop messaging anyone who has completed the migration.

### What to track

Measure three things **for the affected group, compared with unaffected customers** over the same period:

- **Migration completion:** share of affected customers who have taken the required step, by tier, at each touch.
- **Support volume:** contacts about the change. A spike after a touch means that message was unclear — fix it before the next one.
- **Churn:** cancellations and downgrades in the affected group against the unaffected baseline.

## How to Apply It

1. **Pull usage data** and sort every affected customer into heavy, moderate or light.
2. **Decide the help you can truly offer** before drafting. Promise only what the team can deliver.
3. **Write the five-part message** and have a support agent read it cold. If they cannot say what a customer must do and by when, rewrite.
4. **Brief support and sales first**, with the message and a short question-and-answer sheet.
5. **Contact the heavy tier personally**, then send touch one to the moderate tier.
6. **Review the three measures** after each touch and at 30 days past the change.

## Worked Example

*Hypothetical business; numbers are illustrative.* Castharbor hosts podcasts for independent shows. It is retiring its built-in website builder because 4% of customers use it and it consumes a large share of engineering upkeep. The retirement date is five months away.

Usage data sorts the 720 affected accounts: 60 heavy (the builder site is their show's main web address), 240 moderate (a site exists but gets little traffic), 420 light (a site was created and never published).

Touch one, to the moderate tier:

```text
SUBJECT: The Castharbor website builder is closing on 30 June - here is what to do

What changes: We are retiring the built-in website builder.
Who is affected: You have a published site at yourshow.castharbor.example.
  Your podcast hosting, feed and episodes are not affected.
By when: Sites stay live until 30 June. After that the address will
  redirect to your show's listening page.
What you need to do:
  1. Choose where your site will live (our guide compares three options).
  2. Use Export Site to download your pages and images.
  3. Tell us your new address and we will redirect the old one for 12 months.
What we will do: Free export, the 12-month redirect, and a migration call
  with our support team if you want one - reply to this email.

Why: Very few shows use the builder, and maintaining it has been taking
time away from hosting and analytics, which every customer uses.
```

The 60 heavy accounts each hear from a named support lead a week earlier, with an offer to do the export for them. The light tier sees a line in the release notes.

After touch one, 35% of moderate accounts have exported, and a third of support contacts ask whether episodes will be deleted. The reminder is revised to state in its second line that episodes and feeds are untouched.

## Common Mistakes

- **Opening with three paragraphs of context.** Lead with what changes, for whom and by when.
- **Calling a removal "an exciting update".** Name it plainly and give the real reason.
- **One identical email to all.** Segment by impact; the heavy tier hears from a person first.
- **Letting support find out from customers.** Brief internal teams before the first touch.
- **Declaring it done on the retirement date.** Check churn and support in the affected group 30 days later.

## Action Step

Pick a change you expect to make within a year: a retired feature, a plan change, a migration. Write the five-part message for it with a real date and real steps, and add the two-sentence honest reason. Note beside it roughly how many customers fall in the heavy tier and who would contact them.

## Quiz

### Q1. You are removing an integration used daily by 25 accounts and occasionally by 300. How should the first communication go?
- [ ] One email to all 325 on the same day, to be fair to everyone
- [ ] A line in the monthly release notes, since most customers are unaffected
- [ ] An in-product banner on the retirement date
- [x] Personal contact with the 25 first, then a dedicated email to the 300

**Why:** Impact, not headcount, sets the channel. The accounts whose workflow breaks hear from a person before the general notice; occasional users get a clear dedicated message.

### Q2. A draft notice begins with two paragraphs on the company's vision and mentions the plan price increase in the fifth paragraph. What is the main problem?
- [x] It buries the change, so customers may miss it and feel misled when they find out
- [ ] It is too short to be credible
- [ ] It should not give any reason for the increase
- [ ] It should have been sent only as an in-product message

**Why:** The trust rule requires the change to lead its own message with a subject line that names it. Hiding it below context reads as evasion, whatever the intent.

### Q3. After the first touch, migration completion is low and support contacts have tripled, mostly asking the same question. What should you do before the reminder?
- [ ] Send the same message again sooner
- [ ] Move the retirement date earlier to create pressure
- [x] Rewrite the reminder to answer that question near the top
- [ ] Stop communicating until the final notice

**Why:** A spike in identical questions shows the message left something unclear. Fixing that in the next touch is what the support-volume measure is for.
