---
id: "funnels/behavior-branches-three-segments"
title: "Branch Follow-Up by Behavior: Subscribers, Buyers and Hyperactive Buyers"
track: "funnels"
module: 6
order: 2
level: "intermediate"
summary: "Define three follow-up branches by triggers you can observe, give each its own pace and next offer, and use two tests to stop your automation growing past what you can maintain."
objectives:
  - "Define subscriber, buyer and hyperactive buyer branches with triggers your tools can detect"
  - "Assign each branch a different pace, content focus and next offer"
  - "Apply the different-message test and the volume test before adding any further branch"
builds_on:
  - "Russell Brunson — DotCom Secrets: the funnel phases that qualify subscribers, qualify buyers and identify hyperactive buyers"
tags: ["funnels", "segmentation", "follow-up", "automation", "repeat-purchase"]
updated: "2026-12"
---

## The Core Idea

What someone has done tells you more about what to send next than anything they told you about themselves. Three behaviors are enough to start with: they joined, they bought, they bought again quickly. Give each group its own follow-up, and resist building a fourth branch until the first three are producing numbers you can read.

## The Baseline

In *DotCom Secrets*, Russell Brunson describes a funnel as a series of phases, and three of them sort people by commitment. First you **qualify subscribers**: of everyone who arrives, who will give contact details in exchange for something? Next you **qualify buyers**: of those subscribers, who will pay, even a small amount? Then you **identify hyperactive buyers**: of those buyers, who is in enough pain or excitement to take more than one thing right now?

His point is that these are different people and should be treated differently. Somebody who has paid has crossed a line a subscriber has not, and somebody who took the add-on on the spot is telling you they want the problem solved fast.

## The Upgrade

Brunson names the groups. To run follow-up on them you need definitions a tool can act on, a different plan for each, and a brake, because behavior-based automation tends to grow until nobody can explain it.

### Define each branch by one observable trigger

| Branch | Trigger | Pace | Content | Next offer |
| --- | --- | --- | --- | --- |
| Subscriber | Opted in, no purchase | Frequent at first, then weekly | Build belief, show how others use the product | The first purchase |
| Buyer | First order completed | Timed around delivery and use | Help them get the result from what they bought | The natural second purchase |
| Hyperactive buyer | Second order within a set window, or took the add-on at checkout | Prompt and personal | Recognition, early access, a direct line | Your highest-commitment offer |

Set the hyperactive window yourself. A sensible starting point is **a second order well inside your normal reorder gap**; if typical customers come back after about six weeks, a second order within two is the signal.

Two operating rules: a person sits in **one branch at a time**, and movement is **upward only**. The moment the trigger for the next branch fires, they leave the current sequence mid-stream. A new buyer should never receive tomorrow's "still thinking about it?" email.

### The brake: two tests before any new branch

**The different-message test.** Write the next message for the proposed segment and the next message for the branch it would split from. If you would send substantially the same thing, do not branch. Use a single sentence of conditional text, or nothing.

**The volume test.** A branch needs enough people per month for its result to be more than noise. As a working floor, if a branch would see fewer than about 100 people a month, fold it into its neighbor and handle the exceptions by hand. That figure is a rule of thumb, not a statistical law; the smaller the difference you hope to detect, the more people you need.

**Cap the design at three branches** until each one has a full quarter of readable results.

### The measure

Track the **graduation rate** of each branch: the share of people who move up within a fixed window, such as 60 days. Subscriber to buyer, buyer to hyperactive buyer. A branch whose graduation rate does not differ from the unbranched version is not earning its maintenance cost.

## How to Apply It

1. **Write the three triggers** in the exact terms your email or store platform uses: a tag, a purchase event, an order count.
2. **Set the hyperactive window** from your own reorder data. If you have none, use the add-on at checkout as the only trigger for now.
3. **Draft the first three messages of each branch** and put them side by side. If two branches read alike, your triggers are not separating different situations.
4. **Add the exit rule to every sequence**: remove on trigger of the next branch, on unsubscribe, or at the last message.
5. **Run every other idea through both tests** and keep a short "not yet" list of branches that failed on volume.
6. **Record graduation rates monthly** and review the not-yet list each quarter.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kettle Hill Roasters sells coffee beans online. About 900 people a month join the list through a brew-ratio guide, roughly 160 place a first order, and around 25 either add a second bag at checkout or reorder within 14 days. The typical reorder gap is five weeks.

The marketer's first draft has eleven branches: by brew method, roast preference, gift buyers, lapsed buyers and more. She applies the brake.

- **Brew method (espresso versus filter):** the next message would differ by one recipe paragraph. Fails the different-message test. It becomes one conditional paragraph inside the buyer sequence.
- **Gift buyers:** a different message, clearly, but about 15 a month. Fails the volume test. They get a tag and a manual note in December.
- **Second bag at checkout or reorder inside 14 days:** a different message and a meaningful group. Kept.

The final design:

- **Subscribers** get five emails over two weeks on getting a better cup from the equipment they own, each ending with a starter bag offer, then a weekly note.
- **Buyers** get a brewing guide timed to arrive with the parcel, a check-in at day ten, and a reorder prompt at day 28, a week before they usually run out.
- **Hyperactive buyers** skip the reorder prompt and get a personal note from the roaster inviting them to the subscription with first pick of small-lot releases.

After a quarter, she compares 60-day graduation rates against the previous single sequence and reviews whether gift buyers have reached the volume floor.

## Common Mistakes

- **Branching on what people say instead of what they do.** A stated preference is weak next to a purchase. Start with behavior and add declared data later.
- **Letting people sit in two sequences.** Make each trigger remove the person from the branch below.
- **Treating hyperactive buyers as a target for more discounts.** They have shown they do not need one. Offer access, speed and attention.
- **Adding a branch because the tool makes it easy.** Run both tests first, and write down the ones that fail.
- **Pitching buyers before they have used the product.** Time the buyer branch around delivery and first use, not the order date.

## Action Step

Write three lines: the exact trigger for subscriber, buyer and hyperactive buyer in your own tools. Under each, write the single next offer that group should see. Then check one thing in your current automation: does a first purchase remove someone from the subscriber sequence? If not, fix that rule today.

## Quiz

### Q1. You are considering a separate branch for customers who bought on mobile. The next email you would send them is the same as for desktop buyers. What should you do?
- [ ] Build it now so the data is ready later
- [ ] Build it, but only for hyperactive buyers
- [x] Do not build it, because it fails the different-message test
- [ ] Build it and shorten the emails

**Why:** A branch exists to send a different next message. If the message would be the same, the branch adds maintenance and no benefit.

### Q2. A segment clearly needs a different message, but only about 20 people a month enter it. What is the best handling?
- [x] Tag them, handle them manually, and revisit when volume grows
- [ ] Build the full automated branch immediately
- [ ] Ignore the segment permanently
- [ ] Merge them with hyperactive buyers

**Why:** It passes the different-message test and fails the volume test. Manual handling serves those people without creating a branch whose results cannot be read.

### Q3. A subscriber buys on day three of a ten-day welcome sequence that ends with a first-order offer. What should happen?
- [ ] They finish the welcome sequence, then start the buyer sequence
- [ ] They receive both sequences in parallel
- [ ] They are paused for 30 days
- [x] They leave the welcome sequence immediately and enter the buyer branch

**Why:** People sit in one branch at a time and move upward the moment the trigger fires, so a buyer never keeps receiving messages asking for a purchase already made.
