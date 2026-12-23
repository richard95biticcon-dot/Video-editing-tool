---
id: "retention-ltv/three-signal-health-score"
title: "Build a Three-Signal Health Score You Can Run in a Spreadsheet"
track: "retention-ltv"
module: 5
order: 4
level: "intermediate"
summary: "Score every customer red, amber or green on three signals, back-test the score on your last 20 lost customers and attach a named action to each color."
objectives:
  - "Define usage trend, outcome achieved and relationship signal for your own business with clear color thresholds"
  - "Back-test the score against past churn and against retained customers before trusting it"
  - "Write a playbook that gives every red and amber account an action, an owner and a deadline"
builds_on:
  - "Nick Mehta, Dan Steinman and Lincoln Murphy — Customer Success: the law of relentlessly monitoring and managing customer health"
tags: ["health-score", "churn-prediction", "customer-success", "early-warning", "playbooks"]
updated: "2026-12"
---

## The Core Idea

A health score is worth having only if it does two things: it flags customers before they decide to leave, and
it makes someone act. Three well-chosen signals in a spreadsheet, checked against your own history, will do both
better than an elaborate score nobody maintains or believes.

## The Baseline

In *Customer Success*, Nick Mehta, Dan Steinman and Lincoln Murphy set out ten laws for businesses that depend on
recurring revenue. One of them is to relentlessly monitor and manage customer health. Their reasoning is that in
a recurring model the customer decides again and again whether to stay, so you cannot wait for the renewal
conversation to learn how things are going. You need a current, shared view of each customer's condition, and
you need to manage it actively.

Larger companies answer this with weighted scores built from many inputs: logins, feature adoption, support
tickets, survey results, invoice history, executive contact and more, each given a percentage weight.

## The Upgrade

For a small team, the weighted score fails in predictable ways. Nobody can explain why an account is a 64. The
weights were guessed in a meeting. Half the inputs go stale. And a number between 0 and 100 does not tell anyone
what to do on Monday. Replace it with three signals, a simple color rule, a back-test and a playbook.

### Three signals

| Signal | The question it answers | Example of green / amber / red |
| --- | --- | --- |
| **Usage trend** | Are they using it more or less than before? | Steady or up / down by a quarter against their own prior period / down by half or stopped |
| **Outcome achieved** | Have they got the result they bought for? | Result confirmed by the customer / in progress and on schedule / no result or behind plan |
| **Relationship signal** | Is someone on their side engaged with you? | Replies and attends / slow replies or a missed meeting / no response, a lost contact or an open complaint |

Usage is a trend against the customer's own past, not an absolute level, because a small customer using a little
may be perfectly healthy. Outcome matters because busy customers still leave when the result never arrives.
Relationship covers what data cannot see.

### The color rule

- **Red:** any signal is red, or two or more are amber.
- **Amber:** exactly one signal is amber.
- **Green:** all three are green.

No weights, and anyone can explain why an account has its color.

### The back-test

Before trusting the score, test it on history. Take your last 20 customers who left. For each, score the three
signals as they stood **60 days before the cancellation**, using only what you could have known then. Count how
many would have been red or amber. That is your **catch rate**.

Then score 20 customers who stayed, at a comparable point. Count how many were red or amber. That is your
**false-alarm rate**.

As a working rule, you want the score to flag most of those who left and a clear minority of those who stayed.
If it flags few leavers, a signal is defined too loosely or is the wrong signal. If it flags nearly everyone,
the thresholds are too tight and the team will stop listening. Adjust one threshold at a time and re-run.

### The playbook

```text
RED    Owner: account lead.   Within 2 working days: phone call, not email.
       Goal: name the problem and agree one corrective step with a date.
AMBER  Owner: account lead.   Within 5 working days: personal message about the amber signal.
       Goal: move the signal to green or learn why it cannot.
GREEN  Owner: account lead.   At the next scheduled touch: confirm the outcome and ask what is next.
```

## How to Apply It

1. **Define the three signals** in one sentence each, with the data source and the threshold for each color.
2. **Build the sheet.** One row per customer: three color columns, an overall color from the rule, owner, next
   action, action date.
3. **Run the back-test** on 20 lost and 20 retained customers and record catch rate and false-alarm rate.
4. **Tune once or twice,** then freeze the definitions for a quarter so results are comparable.
5. **Write the playbook** with a named person, an action and a time limit per color.
6. **Update on a fixed day,** weekly or fortnightly, and review every red account in a 20-minute meeting.
7. **Each quarter, check the score against reality:** of the accounts that left, how many were flagged
   beforehand, and of the reds you acted on, how many are still customers.

## Worked Example

*Hypothetical business; numbers are illustrative.* Quill & Send is an email marketing agency with 34 clients on
monthly retainers of about $2,500. Cancellations always seem to arrive without warning.

The founder defines the signals. **Usage trend:** campaigns the client approved this month against their
three-month average. **Outcome:** whether email revenue is at or above the target written in the kickoff plan.
**Relationship:** whether the client attended the last monthly call and replies within three working days.

The back-test on the last 20 lost clients shows 13 would have been red or amber 60 days out. Looking at the
seven misses, five had a new marketing manager who never joined a call, while the original contact kept replying.
The founder tightens the relationship signal: a change of main contact is amber until the new person attends a
call. The catch rate rises to 18 of 20. Among 20 retained clients, six are flagged, a level the team can handle.

The first live run shows four reds and seven ambers. One red is a client whose approvals fell from eight
campaigns a month to three. The account lead calls within two days and learns that the client's product launch
slipped and they have nothing to promote. They agree a re-engagement series for existing customers instead, and
approvals recover the next month.

## Common Mistakes

- **Scoring usage as a level.** Compare each customer with their own earlier period, or small healthy accounts
  will sit permanently amber.
- **Skipping the back-test.** An untested score is an opinion with colors. Test it on history first.
- **Back-testing with hindsight.** Use only information available 60 days before the loss, not what you learned
  at the exit.
- **Colors without owners.** A red with no name and no deadline changes nothing. Put both in the row.
- **Adding a fourth and fifth signal.** Each addition makes the sheet harder to keep current. Replace a weak
  signal instead of stacking new ones.

## Action Step

Write your three signal definitions on one page: the question, where the data comes from, and the green, amber
and red thresholds. Then score your five largest customers by hand. If you cannot find the data for a signal in
a few minutes, simplify that signal until you can.

## Quiz

### Q1. Your back-test shows the score would have flagged 6 of your last 20 lost customers. What should you do first?
- [ ] Launch the score anyway and refine it later
- [x] Study the 14 it missed to find what they had in common, then change or replace a signal
- [ ] Add weights to the three signals
- [ ] Tighten every threshold so more accounts turn red

**Why:** A low catch rate means the signals are not seeing what precedes churn. The misses show what is absent, and one targeted change beats tightening everything.

### Q2. A client is logging in more than ever, replies quickly, but has not reached the result set at kickoff after five months. What color are they?
- [ ] Green, because two of three signals are healthy
- [ ] Amber, because usage outweighs outcome
- [ ] Unscored until the result is known
- [x] Red, because the outcome signal is red

**Why:** Under the rule, any red signal makes the account red. High activity without the promised result is a common pattern before a cancellation.

### Q3. After a quarter, the score flags 28 of 34 customers as red or amber. What is the main risk?
- [x] The team stops responding to flags because almost everything is flagged
- [ ] Too few customers are being contacted
- [ ] The catch rate will be too low
- [ ] Green customers will feel neglected

**Why:** A score that alarms on nearly everyone carries no information and exhausts the people who must act on it. Thresholds need loosening until flags are a manageable minority.
