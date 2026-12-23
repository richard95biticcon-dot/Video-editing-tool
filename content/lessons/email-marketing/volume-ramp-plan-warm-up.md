---
id: "email-marketing/volume-ramp-plan-warm-up"
title: "Ramp Volume Without Tripping Filters: A Warm-Up Plan for New Domains and Big Sends"
track: "email-marketing"
module: 6
order: 5
level: "advanced"
summary: "Write a ramp plan that starts with your most engaged readers and uses complaint and bounce triggers, not a fixed calendar, to decide when to increase volume."
objectives:
  - "Recognise the three situations that call for a volume ramp, including the occasional big send"
  - "Write a stepped ramp plan ordered by engagement with advance, hold and step-back rules"
  - "Schedule a pre-ramp so a rarely used sending domain is ready before a large campaign"
builds_on:
  - "Established deliverability practice: warming up a new sending domain or IP address by increasing volume gradually"
tags: ["deliverability", "warm-up", "sending-volume", "platform-migration", "seasonal-campaigns"]
updated: "2026-12"
---

## The Core Idea

A domain with no history, or a familiar one that abruptly sends ten times its usual volume, looks to a mailbox provider the way a hijacked account or a spammer looks, and gets filtered until proven otherwise. Trust rests on what a provider has already seen from you, so a ramp supplies a run of good evidence at rising volume.

## The Baseline

Warm-up is standard advice from email platforms and deliverability specialists, with no single originator. When you begin sending from a new domain or a dedicated IP address, you start with a small daily volume and raise it over several weeks. Each send that draws clicks and few complaints adds to a reputation that did not exist before.

Two clarifications. If you send through a platform's shared IP addresses, the platform maintains the IP reputation, but the reputation of your **domain** is still yours to build. And reputation is kept separately by each mailbox provider, so the ramp really happens provider by provider.

## The Upgrade

A calendar advances you on day six even when day five went badly, and holds you back when everything is clean. The upgrade is a written plan in which signals decide each move, plus coverage for the sender the standard advice forgets.

### Who needs a ramp

| Situation | Why |
| --- | --- |
| New domain, subdomain or dedicated IP | No history exists |
| Moving to a new email platform | New sending infrastructure, even with the same From address |
| A send far above normal volume | The pattern itself is a warning sign |

The third row is the missed case: **the occasional sender.** A business that mails a few thousand engaged people monthly, then sends a promotion to its full list of sixty thousand, has made the same jump as a brand-new domain. Reputation also fades with disuse, so months of silence followed by a blast is the worst combination.

### Order by engagement

Rank subscribers by last real action: clicks, replies, purchases. The first steps go only to the top of that ranking. These readers produce the positive signals that carry the later, colder steps. Anyone beyond your sunset boundary stays out of the ramp entirely.

### Steps and the decision rule

Plan steps that roughly double, and judge each one 24 to 48 hours after sending, using the amber and red levels from your weekly dashboard (the lesson "Why Emails Land in Spam: Read Sender Reputation With a Four-Signal Weekly Dashboard" sets them at 1.5 and 2 times your own median rates).

```text
After each step, per mailbox provider:
ADVANCE  complaints and hard bounces below amber, and click
         rate within the normal range for that segment.
HOLD     one signal at amber. Repeat the same volume with the
         same or a more engaged audience. Two clean holds,
         then advance.
STEP BACK any signal at red, or click rate at one provider
         less than half its norm. Return to the last clean
         volume, engaged readers only.
STOP     red twice in a row. Pause the ramp and diagnose
         before sending more.
```

Doubling is a common starting pace, not a provider rule. If one provider turns amber while the others stay clean, hold volume for that provider's addresses only and let the rest advance.

### What to send during a ramp

Send your normal, wanted emails. A ramp built on throwaway content gathers weak engagement. Keep cadence steady, daily or near-daily, since providers learn from consistent patterns.

### The pre-ramp for a big send

Work backwards from the campaign date:

1. **Three weeks before:** resume a regular rhythm to the engaged core if you have been quiet.
2. **Two weeks before:** widen step by step toward the full audience using the rule.
3. **Campaign week:** if the full audience is still larger than your last clean step, spread the announcement over two or three days, most engaged first. Any deadline must be the same for every reader, so later recipients are told the true closing date and are not given less time than is fair.

## How to Apply It

1. **Name the trigger:** new domain, migration or volume jump. Write the target volume and the date it is needed.
2. **Confirm authentication** on the new domain before the first send.
3. **Rank and slice the list** into engagement bands, and remove everything past your sunset boundary.
4. **Draft the step table:** step number, audience band, volume, send date, result, decision.
5. **Copy the decision rule** under the table with your own amber and red levels filled in.
6. **Keep the old setup running** during a migration and shift volume across as steps clear.
7. **Record the decision after every step.** If the campaign date is at risk, cut the audience, not the rule.

## Worked Example

*Hypothetical organisation; numbers are illustrative.* Harbourlight Theatre has 58,000 subscribers. It emails about 6,000 members monthly and the full list twice a year. It is moving to a new email platform six weeks before its season announcement, the biggest sales day of the year.

The marketing manager, Tobias, counts back from the announcement date. The list is ranked by last ticket purchase or click, and 9,000 addresses with no action in three years are left out, leaving 49,000.

| Step | Audience | Volume | Result | Decision |
| --- | --- | --- | --- | --- |
| 1 | Members, bought this year | 1,500 | Clean | Advance |
| 2 | Members, bought within 2 years | 3,000 | Clean | Advance |
| 3 | All members | 6,000 | Clean | Advance |
| 4 | Bought within 18 months | 12,000 | Hard bounces amber | Hold |
| 5 | Same band, old import removed | 12,000 | Clean | Hold (first clean) |
| 6 | Same band | 12,000 | Clean | Advance (second clean) |
| 7 | Bought within 3 years | 24,000 | Clean | Advance |

Each step carries real content: cast news, a backstage piece, a members' booking reminder. The amber at step 4 is traced to addresses from an old box-office import, which are suppressed before step 5. The rule asks for two clean holds, so steps 5 and 6 repeat the volume before step 7 doubles it.

By announcement week the last clean step is 24,000, half the audience. So the announcement goes out over two days: members and the most recent buyers on day one, as members' priority booking already promised, and everyone else on day two with the same public on-sale date.

## Common Mistakes

- **Following the calendar past a bad step.** Dates do not build reputation; results do. Let the rule decide.
- **Starting with the whole list in small random slices.** Random slices include your coldest addresses. Start with the most engaged.
- **Warming up with filler.** Low-interest emails earn weak signals. Send mail people want.
- **Forgetting the occasional big send.** A tenfold jump on an established domain needs a pre-ramp too.

## Action Step

Find your largest planned send of the next six months and your typical send volume today. Divide one by the other. If the answer is above two, draft the step table: start at your typical volume to your most engaged band, double until you reach the target, and count the steps. Count that many sends back from the campaign date and put the first one in your calendar.

## Quiz

### Q1. Step 4 of your ramp shows complaints at amber for one provider and clean results elsewhere. What does the rule say?
- [ ] Advance everywhere, since one amber among several clean providers is within normal variation
- [ ] Stop the ramp and wait a month
- [x] Hold volume for that provider's addresses and let the others advance
- [ ] Step back to step 1 for the whole list

**Why:** Reputation is kept per provider, so an amber at one calls for a hold there while clean providers continue.

### Q2. A ski-hire shop emails 4,000 season-pass holders monthly and plans a pre-season sale email to all 50,000 contacts next week. What is the main risk?
- [x] The sudden jump in volume looks abnormal, and filters may treat the send with suspicion
- [ ] The season-pass holders will unsubscribe
- [ ] The platform will bill for 46,000 extra emails, which a single sale email is unlikely to earn back
- [ ] Early autumn is a poor season for email engagement

**Why:** A send many times normal volume from a domain with a small sending history is the occasional-sender case and needs a pre-ramp.

### Q3. Your ramp is behind and the campaign date cannot move. Which adjustment fits the lesson?
- [ ] Skip the remaining steps and send to everyone on the day
- [ ] Raise your amber and red levels so the steps pass
- [ ] Add the sunset segment to reach the target volume
- [x] Send the campaign to the audience you have cleared, most engaged first, and spread the rest over following days

**Why:** When time runs short you reduce or stagger the audience; loosening the rule removes the protection the ramp exists to provide.
