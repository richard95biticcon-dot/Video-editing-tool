---
id: "growth-strategy/north-star-inputs-metric-tree"
title: "Break Your North Star into Inputs You Can Move This Week"
track: "growth-strategy"
module: 3
order: 2
level: "intermediate"
summary: "Build a metric tree from your north star down to inputs that pass a two-week test, then tie every experiment idea to exactly one of them."
objectives:
  - "Decompose a north star into a metric tree and know when to stop breaking a branch down"
  - "Test each branch to separate true inputs from outcomes that only look actionable"
  - "Tag every backlog idea with the single input it is meant to move"
builds_on:
  - "John Cutler and the Amplitude team — The North Star Playbook: input metrics that drive the north star"
tags: ["north-star-metric", "metric-tree", "input-metrics", "experiment-backlog"]
updated: "2026-12"
---

## The Core Idea

You cannot work on a north star directly. It moves only because smaller things underneath it move, and those smaller things are where experiments happen. A metric tree makes the connection visible, so that on Monday morning you know which number you are trying to shift and by what action.

## The Baseline

*The North Star Playbook*, written by John Cutler with the Amplitude team, argues that a north star metric on its own is close to useless. It becomes a working tool only when paired with a small set of **input metrics**: factors the team can influence directly and that together drive the north star. The north star is the shared destination; inputs are what teams own, plan around and report on.

The playbook also warns against inputs that are simply the north star sliced a different way. An input should be something work can change, and you should hold a believable reason why changing it lifts the number above it.

## The Upgrade

The playbook leaves two practical questions open: how far down do you break things, and how do you know a branch is truly an input? Without answers, trees end either too shallow ("retention") or as a wall of forty boxes nobody uses.

### The stopping rule

Keep breaking a metric down until **one named person can state one action that would move it**. If the honest reply to "what would you do on Tuesday to raise this?" is "it depends" or "lots of things", go a level deeper. If the reply is a specific action, stop. Going further only adds boxes.

### The input test

Every leaf of the tree must pass both parts:

1. **Can you run an experiment on it?** You control something that plausibly changes it: a page, an email, a script, a price, a process.
2. **Would you see movement within two weeks?** Enough events happen in fourteen days to tell a change from noise.

A leaf that fails either part is not an input. Relabel it as an **outcome**: you still watch it, but you never assign an experiment to it. Then look underneath for the faster event that feeds it.

| Looks like an input | Why it fails | Real input underneath |
| --- | --- | --- |
| Customer lifetime | Takes months to read | Second purchase within 30 days |
| Brand awareness | No controllable lever, no fast read | Replies to this week's outreach batch |
| Annual renewal rate | One reading a year per customer | Customers using the service in month two |

### The one-input rule for ideas

Every idea in your backlog names **exactly one input** it targets. An idea that claims to lift three inputs has not been thought through, and when it runs you will not know where to look for the result. An idea that fits no input either exposes a missing branch or does not belong in the backlog.

## How to Apply It

1. **Put the north star at the top** with its exact definition and current weekly value.
2. **Write its arithmetic.** Express it as a sum or product of two to four parts, such as customers eligible multiplied by the share who take the action.
3. **Apply the stopping rule to each part.** Ask the Tuesday question. Break down any part that gets a vague reply.
4. **Run the input test on every leaf.** Mark each one I (input) or O (outcome). Dig under each O for a faster event.
5. **Trim to three to five inputs.** Keep those with the largest gap between current value and what seems achievable.
6. **Assign an owner and a baseline** to each input, even if every owner is you.
7. **Tag the backlog.** Add an "input" column, fill it for every idea, and park ideas that cannot name one.

## Worked Example

*Hypothetical business; numbers are illustrative.* Slow Pour is an online specialty coffee store run by two people. Its north star is **orders from repeat customers per week**, currently about 140.

First level of arithmetic: repeat orders come from subscribers (about 90 a week) and from non-subscribers buying again (about 50).

Asking the Tuesday question of "subscriber orders" gets a vague reply, so it breaks down further into active subscribers and deliveries not skipped. "Active subscribers" is still vague, so it splits again:

```text
Repeat orders per week (north star)
├── Subscriber orders
│   ├── Subscription opt-in rate at checkout      I  (11% of first orders)
│   ├── Skip rate per delivery cycle              I  (18%)
│   └── Average subscriber lifetime               O  (takes months to read)
│       └── Cancellations within the first two deliveries   I  (24%)
└── One-off repeat orders
    ├── Second order within 30 days of the first  I  (16%)
    └── Paused subscribers reactivated this week  I  (3 per week)
```

"Average subscriber lifetime" fails the two-week test, so it becomes an outcome. Underneath sits a faster event: nearly a quarter of new subscribers cancel before their third bag. That passes, because around 25 new subscribers start every two weeks.

The backlog held fourteen ideas. After tagging, six target opt-in rate, two target early cancellations, one targets second orders, and five name no input at all, including "redesign the homepage" and "start a podcast". Those five are parked. The founders notice their ideas cluster on opt-in while the largest gap is early cancellation, so the next two tests are a first-delivery brewing guide matched to the chosen grind and a "swap your roast" email before the second shipment.

## Common Mistakes

- **Stopping at category words.** "Retention" and "engagement" are headings. Push down until an action is obvious.
- **Treating a slow metric as an input.** If you cannot read it in two weeks, you will run one test a quarter. Relabel it and find the early event.
- **Slicing instead of decomposing.** Splitting the north star by country or device describes it without explaining it. Each branch should be a cause you can act on.
- **Keeping twelve inputs.** With more than five, attention spreads thin. Choose the few with the widest gap and revisit quarterly.
- **Letting ideas float free.** An untagged idea is usually a favorite project. Make it name its input or wait.

## Action Step

Draw your tree on one page: north star at the top, two levels of branches beneath. Mark each leaf I or O using the two-part test. Then open your idea list and write the target input beside your top five ideas, parking any that cannot name one.

## Quiz

### Q1. A consultant's tree contains the leaf "client satisfaction". Asked what she would do on Tuesday to raise it, she says "it depends on the client". What does the stopping rule tell her to do?
- [ ] Keep it as an input and survey clients quarterly
- [x] Break it down further until a specific action is obvious
- [ ] Delete the branch because it cannot be measured
- [ ] Assign it to a team member so it has an owner

**Why:** A vague reply to the Tuesday question means the metric is still a heading. She should decompose it into events such as "kickoff call held within five days of signing", where an action is clear.

### Q2. A gym lists "twelve-month member retention" as an input. It can influence retention through onboarding, but each reading takes a year. How should it be handled?
- [ ] Keep it as an input because the gym can influence it
- [ ] Remove it from the tree completely
- [ ] Measure it monthly instead and treat that as a pass
- [x] Relabel it as an outcome and find a faster event beneath it, such as visits in the first two weeks

**Why:** It passes the first part of the input test but fails the two-week part. Outcomes stay visible on the tree, while experiments attach to the faster event that feeds them.

### Q3. A backlog idea reads: "Launch a referral program to raise signups, activation and retention." What is the problem under the one-input rule?
- [x] It names three targets, so nobody knows which number should move or where to look for the result
- [ ] Referral programs never affect more than one metric
- [ ] The idea is too ambitious for a small team
- [ ] It should name the north star instead of inputs

**Why:** Each idea must target exactly one input. Forcing the choice sharpens the hypothesis and tells you in advance which metric decides whether the test worked.
