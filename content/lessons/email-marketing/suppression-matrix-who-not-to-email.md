---
id: "email-marketing/suppression-matrix-who-not-to-email"
title: "The Suppression Matrix: Decide Who Should Not Get Each Email"
track: "email-marketing"
module: 5
order: 5
level: "advanced"
summary: "Build a grid of email types against exclusion groups, run a pre-send checklist from it, and use complaints per send to prove the exclusions are protecting your list."
objectives:
  - "Define the exclusion groups that matter for your business beyond unsubscribes and bounces"
  - "Build a suppression matrix that states who is excluded from each type of email"
  - "Run a pre-send checklist and track complaints per send to verify the matrix works"
builds_on:
  - "Established email practice: suppression lists that remove unsubscribes, bounces and complainers before a send"
tags: ["suppression", "segmentation", "deliverability", "complaints", "send-process"]
updated: "2026-12"
---

## The Core Idea

Every send involves two decisions: who gets it, and who must not. Most of the care goes into the first. The second is where the embarrassing emails come from: the discount sent to someone who paid full price yesterday, the cheerful upsell sent to a customer in the middle of a refund dispute. Decide the exclusions once, in a grid, and they stop depending on whoever is scheduling that day.

## The Baseline

Suppression is a standard part of sending email. A suppression list holds addresses that must not be mailed: people who unsubscribed, addresses that hard-bounced (permanently failed), and people who marked a previous email as spam. Email platforms maintain this list automatically and remove those addresses from every send.

It exists for two reasons. Honoring opt-outs is a legal requirement in many countries, though the specifics vary and this lesson is not legal advice. And repeatedly mailing dead addresses or people who complained damages the sender reputation that mailbox providers use to decide whether you reach the inbox at all.

Treated this way, suppression is a compliance safeguard: a single permanent list, applied the same way to everything.

## The Upgrade

That safeguard answers "who may we never email?" It leaves a second question unasked: "who should not get *this* email?" The answer changes by email type, and that is why a single list cannot hold it. You need a matrix.

### The exclusion groups

Start with five conditional groups. Each is temporary: people enter and leave as their situation changes.

| Group | Who is in it | Typical window |
| --- | --- | --- |
| **Recent buyers of the same product** | Bought the item being promoted | Until the product can sensibly be bought again |
| **Open complaint or refund** | Has an unresolved support case, dispute or refund request | Until closed, plus a few days |
| **In welcome sequence** | Still receiving the onboarding emails | Until the sequence ends |
| **Promotion skippers** | Clicked the link to sit this promotion out | Until the promotion ends |
| **Dormant** | No click or purchase within your inactivity window | Until they re-engage |

### The matrix

Rows are your email types, columns are the groups. Each cell holds one of three values: **X** (exclude), **OK** (send), or a condition.

| Email type | Recent buyers (same product) | Open complaint or refund | In welcome | Promotion skippers | Dormant |
| --- | --- | --- | --- | --- | --- |
| Regular newsletter | OK | X | X | OK | X |
| Promotion | X | X | X | X | X |
| Price-drop or sale | X | X | X | X | X |
| Product education | OK, for owners only | X | OK | OK | X |
| Re-engagement | X | X | X | X | OK, this is their email |
| Transactional (receipts, delivery) | OK | OK | OK | OK | OK |

Transactional email passes through every column because the customer needs it. The global list of unsubscribes, bounces and complainers sits above the matrix and applies to all marketing email without exception.

### Proof that it works

The measure is **complaints per send**: spam complaints divided by emails delivered, logged for each send alongside its email type. Complaints are the signal mailbox providers weigh heavily, and they are exactly what a mistimed email provokes. Record the rate for a month before the matrix and compare by email type after. Add one more column to the log: how many people each send suppressed. If that number is zero on a promotion, a filter has broken.

If complaints do not fall, read the complaints themselves. They will usually point to a group you have not defined yet.

## How to Apply It

1. **List your email types.** Most programs have five to seven. Give each a short name used by everyone who sends.
2. **Define each exclusion group as a saved, self-updating segment** with an entry rule, an exit rule and a window.
3. **Connect the sources.** Purchase data must reach the email platform quickly; support status usually needs a tag applied when a case opens and removed when it closes.
4. **Fill in the matrix** cell by cell. Where you hesitate, ask what the person in that group would think on receiving the email.
5. **Turn it into a pre-send checklist** (below) and attach it to your send routine.
6. **Log every send:** type, delivered, suppressed, complaints, complaints per send.
7. **Review monthly** and add a group only when a real incident shows the need.

```text
PRE-SEND CHECKLIST
[ ] Email type named: ____________
[ ] Matrix row read; every X segment added as an exclusion
[ ] Buyer data synced within the last 24 hours
[ ] Open-case tag current
[ ] Suppressed count looks plausible (above zero for any
    marketing send)
[ ] Test send received by an address that should get it,
    and not by one that should not
```

## Worked Example

*Hypothetical business; numbers are illustrative.* Lastwell sells made-to-order leather boots and bags online, with boots at around $480 a pair and an eight-week lead time. Its list has 22,000 subscribers.

In March it emailed a 15 percent boot sale to the whole list. Forty customers who had ordered at full price in the previous month wrote in angrily, several while still waiting for delivery, and the send logged 31 spam complaints on 21,600 delivered: about 0.14 percent.

The team builds the matrix with one group of its own: **awaiting delivery**. For the June sale the exclusions are: boot buyers in the last 90 days (310 people), open support cases (45), welcome sequence (600), awaiting delivery (180, many overlapping with recent buyers) and dormant (6,900). After removing overlaps, 7,800 people are suppressed and 14,200 receive the sale.

The June send logs 5 complaints on 14,050 delivered, about 0.04 percent, and no angry emails from recent customers. Revenue from the sale is close to March's, because the people removed were mostly those unable or unlikely to buy. Recent buyers receive a leather-care guide that week instead.

## Common Mistakes

- **Rebuilding exclusions by hand for each send.** Manual filters get forgotten under deadline. Use saved segments and the checklist.
- **Suppressing people from email they need.** Receipts, delivery updates and account notices go to everyone. Keep transactional mail outside marketing exclusions.
- **Groups with no exit rule.** A "recent buyer" tag that never expires silently shrinks your audience for years. Give every group a window.
- **Stale data.** A matrix fed by a weekly purchase import will still email yesterday's buyer. Check sync timing before each promotion.
- **Treating a smaller send as a loss.** The suppressed people were the least likely to buy and the most likely to complain. Judge by revenue and complaints, not volume.

## Action Step

Draw a grid with your three most-sent email types as rows and the five groups as columns. Fill each cell with X, OK or a condition. Then pick the one X you are not currently enforcing and build its saved segment today.

## Quiz

### Q1. A customer has an open refund request. Which emails should still reach them?
- [ ] The regular newsletter, because it is editorial rather than promotional and keeps the relationship warm
- [ ] All emails, since they have not unsubscribed
- [ ] No emails of any kind until the case closes
- [x] Transactional messages such as refund confirmations, and nothing else

**Why:** Marketing email to someone in a dispute invites complaints, but transactional email carries information they need and passes through every exclusion column.

### Q2. Your pre-send log shows a promotion about to go out with zero people suppressed. What is the right call?
- [x] Stop and check the exclusion segments, because a filter is almost certainly broken
- [ ] Send it, since a larger audience means more revenue
- [ ] Send it on schedule and review the segments afterwards, since a delayed promotion costs more than a few stray emails
- [ ] Remove the suppressed column from the log to avoid false alarms

**Why:** A promotion always has recent buyers, welcome-sequence subscribers or dormant readers to exclude. Zero suppressed means the exclusions were not applied.

### Q3. After introducing the matrix, complaints per send fall on promotions but stay flat on the newsletter. What should you do first?
- [ ] Abandon the matrix, since it only half works
- [ ] Add every exclusion group to the newsletter row, since whatever cut complaints on promotions should work there too
- [x] Read the newsletter complaints to find who is complaining and whether a group is missing
- [ ] Stop logging newsletter complaints because the rate is stable

**Why:** The matrix is working where exclusions bite. A flat rate elsewhere points to an undefined group or a content issue, and the complaints themselves show which.
