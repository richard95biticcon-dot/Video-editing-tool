---
id: "marketing-automation/score-decay-and-negative-signals"
title: "Keep Scores Honest With Decay and Negative Signals"
track: "marketing-automation"
module: 5
order: 3
level: "intermediate"
summary: "Set an expiry schedule for intent points based on your sales cycle, subtract for named negative signals, and review the top-scored leads sales rejected every month."
objectives:
  - "Set a decay schedule for intent points that is tied to the length of your own sales cycle"
  - "Write negative scoring rules that separate hard disqualifiers from soft deductions"
  - "Run a monthly review of high-scored rejected leads and turn each pattern into a rule change"
builds_on:
  - "Established practice in marketing automation: score degradation over time and negative scoring for disqualifying signals"
tags: ["lead-scoring", "score-decay", "negative-scoring", "data-quality", "sales-alignment"]
updated: "2026-12"
---

## The Core Idea

A score that only goes up is a record of history, not a reading of interest. Someone who was busy on your site last spring still looks hot today unless points expire, and a job seeker looks like a buyer unless some actions subtract. Decay and negative signals are what make a score describe the present.

## The Baseline

Many marketing automation platforms support two corrections to a basic points model, and both are long-standing practice with no single originator.

**Score degradation** (often called decay) lowers a lead's score as time passes without activity. The usual implementation is a rule such as "subtract some points after a set number of inactive days."

**Negative scoring** subtracts points when a lead does something that suggests they are not a buyer: visiting the careers page, unsubscribing, or signing up with an address that belongs to a competitor.

Both are sound. The standard advice stops at "you should have these," and leaves three things open: how fast points should expire, which points should expire at all, and how you would know your negative list is the right one.

## The Upgrade

Here is a rule set you can configure as written and then tune.

### Rule 1: Intent expires, fit does not

Fit points describe who someone is: industry, company size, role. Those facts do not fade because the person stopped opening email. Change a fit value only when the underlying fact changes. Decay applies to intent points alone. If your tool holds one combined score, split it into two fields first, as covered in "Score Fit and Intent on Separate Axes So a High Score Means Something."

### Rule 2: Tie the expiry schedule to your sales cycle

Measure your **median sales cycle**: the middle value of days from first inquiry to closed-won across your recent wins. Call it C. Then age each intent action from the day it happened:

| Age of the action | Points it still counts for |
| --- | --- |
| 0 to one-quarter of C | Full value |
| One-quarter to one-half of C | Half value |
| Older than one-half of C | Zero |

With a 60-day cycle, a pricing page view is worth full points for 15 days, half until day 30, then nothing. With a 10-day cycle it is gone within the week. The fractions are a starting point; the principle is that an action older than half a buying cycle says little about this cycle. Age each action separately. A blanket "minus ten after thirty quiet days" rule punishes a lead who did one strong thing yesterday after a long silence, which is exactly the person you want to see.

If your platform cannot age individual actions, approximate it: run a scheduled rule every quarter-cycle that halves the intent score of anyone with no new intent action in that period.

### Rule 3: Name the negative signals and sort them into two kinds

| Signal | Kind | Effect |
| --- | --- | --- |
| Competitor email domain | Hard | Mark fit as disqualified; exclude from sales routing |
| Student or academic email domain, where students are not buyers | Hard | Same |
| Careers page visits or a job application | Soft | Subtract intent points; flag as possible job seeker |
| Unsubscribe from all marketing email | Soft | Set intent to zero and stop marketing email; leave fit unchanged |
| Hard-bounced email address | Soft | Set intent to zero; flag the record for repair |
| Visits only to support or login pages | Soft | No intent points; likely an existing user |

Hard signals change status because no amount of activity should outvote them. Soft signals subtract or zero the intent score but can be outweighed. An unsubscribe is a statement about email, not about buying: honor it completely, and let a later direct request for a call still count.

### Rule 4: Let sales rejections audit the model

Once a month, list the leads with the highest scores that sales rejected, up to twenty. Tag each with the reason. Any reason that appears three or more times becomes a rule change: a new negative signal, a lower weight, or a shorter expiry. This is the measurement. Track the **rejection rate among leads passed on score**; if it is not falling over a few months, the rules are not doing their job.

## How to Apply It

1. **Calculate C** from your last twenty to thirty won deals, using the median, not the average.
2. **Label every scoring rule** as fit or intent. Move anything mislabeled.
3. **Configure expiry** at one-quarter and one-half of C for every intent rule.
4. **Build the negative list** from the table, removing rows that do not apply and adding your own domains.
5. **Rescore the whole database once** and compare the new top fifty with the old top fifty. Expect long-quiet names to disappear.
6. **Put the monthly rejection review on the calendar** with one named owner and a three-strikes rule for changes.

## Worked Example

*Hypothetical business; numbers are illustrative.* Lingua Works sells language training programs to employers relocating staff. Median sales cycle: 48 days. Its score has never decayed, and 310 leads sit above the sales threshold of 50. Account managers ignore the list.

The operations lead sets full value to day 12, half to day 24, zero after that. She adds hard rules for four competitor domains and for academic addresses, and a soft minus 15 for careers page visits, since the company hires many freelance teachers through the site.

After rescoring, 310 becomes 41. The first monthly review covers the 14 scored leads sales rejected. Six were freelance teachers who had read the "for trainers" pages, four were individual learners using personal email addresses, and four had assorted one-off reasons. Two rule changes follow: "for trainers" page visits join the soft negative list, and a personal email domain combined with no company name lowers the fit grade. The one-off reasons are left alone.

## Common Mistakes

- **Decaying fit points.** A quiet finance director is still a finance director. Decay intent only.
- **Copying another company's thirty-day rule.** Base the schedule on your own cycle length.
- **Making every negative signal a hard disqualifier.** Careers page visitors are sometimes buyers looking around. Subtract; do not exclude.
- **Treating an unsubscribe as hostility.** Stop the email, zero the intent, keep the record accurate.
- **Changing rules after one odd rejection.** Wait for the same reason three times.

## Action Step

Work out your median sales cycle from recent wins and write three numbers on one line: C, one-quarter of C and one-half of C. Then open your scoring rules and write "F" or "I" beside each one. You now have the expiry schedule and the list of rules it applies to.

## Quiz

### Q1. Your median sales cycle is 80 days. Under the starting schedule, what is a demo-video view from 30 days ago worth?
- [ ] Full points, because 30 days is well inside the 80-day cycle and the lead may still be deciding
- [ ] Zero, because it is more than two weeks old
- [x] Half points, because it falls between one-quarter and one-half of the cycle
- [ ] Double points, because the lead is close to deciding

**Why:** One-quarter of 80 is 20 days and one-half is 40. An action 30 days old sits in the half-value band.

### Q2. A lead with strong fit unsubscribes from marketing email and, two weeks later, fills in the request-a-quote form. How should the model treat them?
- [x] Honor the unsubscribe for marketing email, and count the quote request as fresh intent that routes to sales
- [ ] Keep them excluded, because unsubscribing is a hard disqualifier
- [ ] Re-subscribe them, since they have shown interest again
- [ ] Ignore the quote request until their intent score rebuilds from email clicks

**Why:** Unsubscribing is a soft signal about email. It zeroes intent at the time but does not outvote a later, direct request for contact.

### Q3. In this month's review, twelve of the twenty top-scored rejected leads turn out to be suppliers pitching their own services. What is the right move?
- [ ] Lower the sales threshold so more leads get through
- [ ] Ask sales to be less strict about rejections
- [ ] Wait three more months to see whether it continues
- [x] Add a rule that identifies those suppliers, because the same reason has appeared well over three times

**Why:** The review exists to turn repeated rejection reasons into rule changes. Twelve of twenty is a clear pattern the model should learn from now.
