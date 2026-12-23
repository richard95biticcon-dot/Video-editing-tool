---
id: "referrals-wom/k-factor-cycle-time-amplifier"
title: "K-Factor and Cycle Time: Treat Virality as an Amplifier, Not a Miracle"
track: "referrals-wom"
module: 7
order: 2
level: "advanced"
summary: "Measure your viral coefficient and cycle time from one cohort, convert them into an amplification factor and a blended acquisition cost, and know which input to improve first."
objectives:
  - "Measure share rate, invites per sender, acceptance rate and cycle time from a single sign-up cohort"
  - "Convert a viral coefficient below one into an amplification factor and a blended acquisition cost"
  - "Apply a rule for choosing whether to improve acceptance, share rate or cycle time first"
builds_on:
  - "David Skok — Lessons Learned: Viral Marketing (For Entrepreneurs): the viral coefficient and viral cycle time"
tags: ["k-factor", "viral-coefficient", "cycle-time", "acquisition-cost", "cohort-analysis"]
updated: "2026-12"
---

## The Core Idea

A viral coefficient of 0.4 will never produce runaway growth, and it is still worth a great deal: it makes every customer you acquire by other means bring along two-thirds of another one. Read virality as a multiplier on the acquisition you already do, measure it by cohort, and it becomes a number you can manage.

## The Baseline

David Skok's essay on viral marketing, published on his *For Entrepreneurs* site, sets out the two variables that govern viral growth.

The **viral coefficient**, usually written K, is the number of new users each user brings in. In its simplest form it is the average number of invitations a user sends multiplied by the proportion of those invitations that convert. Above 1, each generation of users is larger than the last and growth compounds. Below 1, each generation is smaller and the chain fades out.

The **viral cycle time** is how long one turn of the loop takes: from a user joining, to their invitee joining. Skok's models show that for a product with compounding growth, shortening the cycle time has a far larger effect than raising K, because the number of cycles sits in the exponent.

## The Upgrade

The usual reading of this is all-or-nothing: K above 1 is viral, anything less is a failure. Very few products hold a K above 1 for long, so teams with a perfectly useful 0.3 conclude they have nothing. Three additions fix that.

### 1. The amplification factor

When K is below 1, the chain started by one acquired user is 1 + K + K² + K³ and so on, a series that adds up to a fixed total:

```text
Amplification factor  A = 1 / (1 - K)        (only when K < 1)
Blended acquisition cost = paid cost per user x (1 - K)
```

| K | Amplification | Paid cost of $30 becomes |
| --- | --- | --- |
| 0.10 | 1.11 | $27.00 |
| 0.25 | 1.33 | $22.50 |
| 0.40 | 1.67 | $18.00 |
| 0.50 | 2.00 | $15.00 |
| 0.75 | 4.00 | $7.50 |

Two honest limits. The formula assumes later generations invite at the same rate as the first, which you should check, and it describes the eventual total, which takes several cycles to arrive.

### 2. A cohort method

A single company-wide K hides everything useful. Take one cohort, such as everyone who joined in a given month, follow it for a fixed window and record four numbers:

- **Share rate:** the proportion of the cohort who sent at least one invitation
- **Invites per sender:** invitations sent divided by the number of senders
- **Acceptance rate:** invitees who became active users divided by invitations sent
- **Cycle time:** the median number of days between a user joining and their invitee joining

K = share rate x invites per sender x acceptance rate. Count only invitees who actually use the product, and always state the window. A 30-day K and a 90-day K are different numbers.

### 3. Which input to improve first

This ordering is my own working rule, not Skok's:

1. **Acceptance first, if an invitation converts no better than a cold visitor.** Compare the acceptance rate with the sign-up rate of your ordinary website traffic. A message from someone the recipient knows should beat a stranger's click. If it does not, the invitation itself is broken, and sending more of them only annoys more people.
2. **Share rate next.** If most of the cohort never sends a single invitation, move the prompt to the moment the product needs a second person. Leave invites per sender alone: pushing existing senders to send more is the road to spam.
3. **Cycle time last, unless it breaks your window.** While K is below 1, cycle time changes how fast the amplification arrives, not how large it is. About three cycles delivers most of it. If three cycles is longer than the period over which you judge acquisition spending, shorten the cycle before anything else.

## How to Apply It

1. **Choose a cohort and a window.** One month of sign-ups, followed for 30 days, is a reasonable start.
2. **Pull the four numbers** from your invitation and account data.
3. **Compute K, then A, then blended cost** using your current paid cost per user.
4. **Run the three-step rule** and write down the single input you will work on.
5. **Change one thing and measure the next cohort** the same way. Compare cohort with cohort, never with the all-time average.

## Worked Example

*Hypothetical business; numbers are illustrative.* Squadsheet is a scheduling app for amateur sports teams. It pays $30 per new user through ads. The March cohort has 1,000 users, followed for 30 days.

- 250 sent at least one invitation: share rate 25%
- They sent 2,000 invitations: 8 per sender
- 400 invitees became active: acceptance rate 20%
- Median cycle time: 12 days

K = 0.25 x 8 x 0.20 = 0.40. Amplification is 1 / 0.60 = 1.67, so the $30,000 that bought 1,000 users eventually yields about 1,667, at a blended cost of $18.00.

Now the rule. Squadsheet's website turns 12% of visitors into sign-ups and invitations convert at 20%, so the invitation is doing its job. Share rate is the weak point: 750 of 1,000 users never invited anyone. The team finds that the invite prompt appears at sign-up, before a captain has created a fixture. They move it to the moment a fixture is saved, with the wording "Send this fixture to your squad".

If the next cohort's share rate reaches 35% with the other inputs unchanged, K becomes 0.35 x 8 x 0.20 = 0.56, amplification 1 / 0.44 = 2.27 and blended cost $13.20. Three cycles take 36 days, well inside the 90-day season over which Squadsheet judges its spending, so cycle time can wait.

## Common Mistakes

- **Dismissing a K below 1.** Translate it into blended cost before judging it.
- **Applying the amplification formula at K of 1 or more.** It no longer holds there. That case needs a growth model with a saturation limit.
- **Counting sent invitations as growth.** Only activated invitees belong in the acceptance rate.
- **Chasing invites per sender.** Bulk-invite tricks raise that number and lower acceptance, complaints follow, and K ends up no higher.
- **Crediting the loop with people who would have joined anyway.** Teammates who were about to sign up regardless inflate K. Treat your figure as an upper bound.

## Action Step

Pick last month's sign-up cohort and fill in this line: share rate, invites per sender, acceptance rate, median cycle time, K, amplification, blended cost. Then write one sentence naming the input the three-step rule tells you to improve and the change you will test on the next cohort.

## Quiz

### Q1. A product has K of 0.25 and pays $40 per user through ads. What is its blended acquisition cost once the referral chain has played out?
- [ ] $10
- [x] $30
- [ ] $32
- [ ] $40

**Why:** Blended cost is paid cost multiplied by (1 minus K): $40 x 0.75 = $30.

### Q2. A cohort shows a 45% share rate and 6 invites per sender, but only 3% of invitations become active users, while the website converts 10% of cold visitors. What should the team work on first?
- [x] The invitation and what the recipient sees, because it converts worse than a stranger's visit
- [ ] Getting senders to invite more people each
- [ ] Shortening the cycle time
- [ ] Raising the share rate further with a larger prompt

**Why:** An invitation from a known person that underperforms cold traffic signals a broken invitation, and the rule fixes acceptance before volume.

### Q3. Your K is 0.5 and your cycle time is 60 days. You judge acquisition spending over a 90-day window. What follows?
- [ ] Cycle time is irrelevant because K is below 1
- [ ] The amplification factor is 4
- [ ] You should stop measuring K until it exceeds 1
- [x] Three cycles take 180 days, twice the window, so shortening the cycle moves to the top of the list

**Why:** Roughly three cycles are needed to collect most of the amplification. Only one full cycle fits inside 90 days, so half of the extra users arrive after the window, and the rule puts cycle time first in that case.
