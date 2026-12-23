---
id: "marketing-automation/automation-collision-control"
title: "Stop Automations Colliding: Priority, Suppression and Frequency Caps"
track: "marketing-automation"
module: 6
order: 5
level: "advanced"
summary: "Install traffic control across all your automations: a priority order, a cross-channel weekly cap, automatic suppression during open deals and support issues, and a collision test."
objectives:
  - "Rank message types in a priority order that decides which automation wins a conflict"
  - "Set a cross-channel frequency cap and state-based suppression rules as shared fields"
  - "Run a collision test that walks one contact through every flow at once"
builds_on:
  - "Established practice in marketing automation: suppression lists and frequency capping"
tags: ["automation-governance", "frequency-capping", "suppression", "message-priority", "collision-testing"]
updated: "2026-12"
---

## The Core Idea

Each automation you build is reasonable on its own. The customer does not experience them one at a time. They experience the sum: a discount offer the morning after they complained, three emails and two texts in a day, a "ready to buy?" nudge while they are mid-negotiation with your salesperson. Collision control is a small set of account-wide rules that sit above every individual flow and decide who gets what, and what waits.

## The Baseline

Two long-standing tools address this. A **suppression list** is a group of contacts excluded from a send or a flow, for example customers excluded from a new-customer offer. A **frequency cap** limits how many messages a person can receive in a period. Both are standard platform features and sound practice.

Their weakness is how they are normally used. Suppression is added flow by flow, by whoever builds the flow, from memory. Caps are usually set per channel and per tool, so the email cap knows nothing about texts. And a cap without a ranking is blunt: when the limit is reached, it blocks whatever comes next, which may be the one message the person needed.

## The Upgrade

Treat your automations as traffic sharing one road, and add four controls.

### 1. A priority order

Give every automation a class. When two messages compete for the same person, the higher class sends and the lower one waits or is skipped.

| Class | What it covers | Capped? |
| --- | --- | --- |
| **P1 Transactional** | Receipts, password resets, delivery and appointment notices, legally required messages | Never |
| **P2 Conversation** | Anything in an active one-to-one exchange with sales or support, including their follow-up cadence | Never by the marketing cap |
| **P3 Lifecycle** | Onboarding, renewal reminders, abandoned checkout, re-order prompts | Yes |
| **P4 Promotional** | Newsletters, offers, launches, win-back campaigns | Yes, and first to be dropped |

Add one rule for the lower classes: decide for each automation whether a blocked message is **delayed** or **skipped**. An onboarding step can wait a day. A flash offer that ends tonight should be skipped, not delivered late.

### 2. A global cap across channels

Count P3 and P4 messages per person across email, SMS and any other channel together. Texts interrupt more than emails, so weight them:

```text
weekly load = (emails x 1) + (texts x 2)
block new P3/P4 sends when weekly load >= cap
```

Start around 5 or 6 for a consumer business, then adjust from your own unsubscribe and complaint data. If your tools cannot share a counter, keep it in the CRM: each tool increments a `messages_last_7_days` field and checks it before sending.

### 3. State-based suppression

Some situations should silence marketing no matter what the cap says. Store each as a field that any tool can read, and have the underlying event set and clear it automatically.

| State | Set when | Suppresses | Cleared when |
| --- | --- | --- | --- |
| `open_deal` | A deal enters an active pipeline stage | P3 and P4 | Deal is won or lost |
| `open_support_issue` | A ticket or complaint is opened | P4, and any P3 that sells | Ticket resolved, plus a cooling period of a few days |
| `recent_purchase` | An order is placed | Offers on the same product | A set number of days pass |
| `payment_problem` | A charge fails | P4 | Payment succeeds |

Combine these into one global exclusion segment and attach it to every P3 and P4 automation as a mandatory condition.

### 4. The collision test

Create one test contact that qualifies for everything at once: new subscriber, recent buyer, abandoned checkout, open deal, open ticket, lapsed-customer criteria. Trigger every flow within the same hour, then read that contact's message log for seven days and check:

- Did every P1 message arrive?
- Did any P4 message arrive while `open_deal` or `open_support_issue` was set?
- Did weighted load ever pass the cap?
- Did any delayed message arrive after it stopped making sense?
- Do any two messages contradict each other, such as full price in one and a discount in another?

Rerun it whenever an automation changes.

## How to Apply It

1. **Inventory every live automation and scheduled campaign** in every tool, and assign each a class from P1 to P4.
2. **Mark each P3 and P4 item "delay" or "skip".**
3. **Create the state fields** and the automations that set and clear them from deal and ticket events.
4. **Build the global exclusion segment** and add it to every P3 and P4 flow.
5. **Set the weighted cap** and decide where the counter lives.
6. **Run the collision test** and fix each failure before turning anything else on.
7. **Watch two numbers monthly:** the share of contacts whose weekly load exceeded the cap, which should be near zero, and unsubscribe plus complaint rates by class.

## Worked Example

*Hypothetical business; numbers are illustrative.* Wick & Vale sells candle subscriptions to consumers and wholesale cases to gift shops. It runs 14 automations across three tools.

A gift-shop owner named Priya is negotiating a wholesale account. In one week she receives a consumer welcome series, a "20 percent off your first box" text, a newsletter, and an abandoned-cart email. Her sales rep had quoted full wholesale pricing the same day. She asks which price is real.

The operations lead classifies all 14 automations: three P1, one P2, six P3, four P4. She adds `open_deal` and `open_support_issue` fields set from the CRM and help desk, builds the exclusion segment, and sets the weighted cap at 5.

The first collision test produces 11 messages to the test contact in seven days. Eight are P3 or P4, five emails and three texts, for a weighted load of 11 against the cap of 5. Two of them are promotions sent during an open deal, and one is a delayed flash offer arriving two days after it expired. After the fixes, the rerun produces 4 messages: an order receipt, a delivery notice, one onboarding email and the sales rep's follow-up. The flash offer is now marked "skip".

## Common Mistakes

- **Capping transactional messages.** A blocked receipt or reset email creates a support ticket. P1 is exempt.
- **Leaving suppression to each builder.** Use one shared segment that is mandatory on every P3 and P4 flow.
- **Setting a state flag but never clearing it.** A contact stuck in `open_deal` forever silently receives nothing. Automate the clear and review flag ages.
- **Delaying everything that gets blocked.** Queued promotions release in a burst. Skip what is time-bound.

## Action Step

Pick one real customer who bought in the last 30 days and pull every automated message they received from all tools for the past two weeks into one dated list. Label each P1 to P4, compute the weighted load for the busiest seven days, and mark any message that should not have been sent given what was happening with that customer.

## Quiz

### Q1. A customer has reached the weekly cap. A password reset and a newsletter are both queued. What should happen?
- [ ] Both are blocked until next week
- [ ] The newsletter sends because it was scheduled first
- [ ] Both send, since caps are only a guideline
- [x] The reset sends immediately because P1 is never capped; the newsletter is skipped or delayed

**Why:** Priority decides what the cap applies to. Transactional messages are exempt, and promotional messages are the first to give way.

### Q2. A contact opens a complaint ticket on Monday. On Tuesday they would normally enter a win-back offer flow. Which control should prevent it?
- [x] The `open_support_issue` state in the global exclusion segment
- [ ] The weekly frequency cap
- [ ] A longer delay at the start of the win-back flow
- [ ] A manual check by the support agent, who removes the contact from marketing flows when opening the ticket

**Why:** The contact may be well under the cap, so the cap will not help. State-based suppression silences selling messages while an issue is unresolved, without relying on anyone's memory.

### Q3. After adding suppression, a segment of long-standing customers stops receiving any lifecycle email. What is the most likely cause to check first?
- [ ] The weighted cap is too high
- [ ] The priority classes are in the wrong order, so promotions now outrank lifecycle messages
- [x] A state flag such as `open_deal` was set and never cleared
- [ ] The collision test contact was deleted

**Why:** A stuck flag suppresses a contact indefinitely and silently. Check the age of each state flag and confirm the event that clears it actually fires.
