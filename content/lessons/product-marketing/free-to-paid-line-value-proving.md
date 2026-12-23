---
id: "product-marketing/free-to-paid-line-value-proving"
title: "Draw the Free-to-Paid Line Where Value Is Proven, Not Where It Is Withheld"
track: "product-marketing"
module: 6
order: 2
level: "intermediate"
summary: "Sort every capability into prove or scale, place the upgrade prompt right after a result, and check your paywall against a short list of dark patterns."
objectives:
  - "Classify each capability as value-proving or value-scaling and assign it to the free or paid side"
  - "Place upgrade prompts at the moment a user has just seen a result instead of before it"
  - "Audit a free plan for manipulative limits and track conversion and time to upgrade by signup cohort"
builds_on:
  - "Claude Hopkins — Scientific Advertising: samples let the product sell itself when they reach interested prospects"
  - "Wes Bush — Product-Led Growth: deliver value before asking for payment"
tags: ["freemium", "paywall", "product-led-growth", "upgrade-prompts", "packaging"]
updated: "2026-12"
---

## The Core Idea

A free plan fails in two opposite ways. It can give away so much that nobody needs to pay, or it can hold back the one thing that would have convinced the user to pay. The line belongs between proving the value and scaling it: let people get the core result for free, and charge when they want more of it, with more people, under more control.

## The Baseline

Claude Hopkins devoted a chapter of *Scientific Advertising* to samples. His argument was that a good product is its own best salesperson, and that letting people try it is often the most economical way to sell it, even when samples look expensive. He added a condition: samples work when they go to people who have shown interest. Handed out indiscriminately, they are largely wasted.

Wes Bush carries the same idea into software in *Product-Led Growth*: let the user experience the value first, then ask for payment. The product replaces the promise.

Both leave the working question open. Which parts of the product are the sample, and which parts are the sale?

## The Upgrade

### The prove-or-scale rule

List every capability and ask one question of each: **does a new user need this to reach the core result once?**

- If yes, it **proves** the value. It stays free.
- If no, and it lets the user get the result more often, with more people, or with more oversight, it **scales** the value. It is paid.

| Type | Belongs on | Typical examples |
| --- | --- | --- |
| Proves the core value | Free | The main workflow, completed end to end, at small volume |
| Scales by volume | Paid | More projects, records, runs, storage, history |
| Scales by collaboration | Paid | Extra seats, shared workspaces, approvals, comments |
| Scales by control | Paid | Permissions, audit logs, single sign-on, brand removal, admin reporting |

Two tests keep the rule honest. **The completion test:** can a free user finish the core job without paying? If not, you have a demo with a signup form. **The solo test:** can one person get the result alone on the free plan? If the value only appears with a team, a small free team is part of the proof.

### Prompt after the result, not before it

Most upgrade prompts appear when a user clicks something locked, before the product has done anything for them. Move the prompt to the moment a result has just been delivered, and make it refer to that result:

```text
You just [result the user achieved, with their own number].
[Paid plan] lets you [the scaling step: more volume / more people / more control].
[Primary button: See plans]   [Secondary: Not now]
```

"Not now" must work.

### The dark-pattern line

A limit is fair when the user could have known about it before investing effort. It is manipulative when it is sprung afterwards. Check your plan against four rules:

1. **No surprise locks on the user's own data.** Anything they created or uploaded stays viewable and exportable on the free plan.
2. **No hidden limits.** Every cap is stated on the pricing page and shown in the product before it is reached, with a running count.
3. **Downgrade is as easy as upgrade.** Same number of steps, no call required.
4. **No invented pressure.** No countdowns that reset and no prompts that imply data will be deleted when it will not.

### The measurement

Track two numbers **by signup cohort** (everyone who signed up in the same month): the share who have paid within a fixed window, and the median days from signup to upgrade. A blended all-time rate hides whether a change to the line helped. If conversion is low and free users are active, the line is too generous. If conversion is low and free users leave within days, the line cuts off the proof.

## How to Apply It

1. **Write the core result in one sentence.** What must a user see to believe the product works?
2. **List every capability** and tag each one prove, volume, collaboration or control.
3. **Run the completion and solo tests** on the free side. Move anything the tests require back to free.
4. **Choose one or two scaling limits** that fit how accounts grow.
5. **Find the result moment** in the product and place the main upgrade prompt directly after it, using the template.
6. **Audit against the four dark-pattern rules** and fix every failure before launch.
7. **Set up the cohort report** and review it monthly.

## Worked Example

*Hypothetical business; numbers are illustrative.* Larder is a recipe-costing app for independent restaurants. A chef enters ingredients and supplier prices, and Larder shows the cost and margin of each dish. The paid plan is $49 a month.

The current free plan allows unlimited recipes but hides the margin figure behind the paywall. Free users enter a few dishes, see a blurred number, and leave. Of 1,000 signups in March, 12 paid within 60 days.

The core result is seeing the true margin on a real dish, so the margin figure proves the value and must be free. What scales the value? Volume (a full menu is 40 or more dishes), collaboration (a sous-chef and a manager also need access) and control (automatic repricing when supplier invoices change, across several locations).

The new line: five recipes with full cost and margin, free, for one user. Paid adds unlimited recipes, team seats and supplier price sync. The cap of five is shown on the pricing page and as "3 of 5 recipes used" in the app.

The prompt moves to the moment a margin appears: "Your mushroom risotto makes 61 percent margin. The paid plan costs your whole menu and updates it when supplier prices change."

Recipes stay viewable and exportable if a paying restaurant downgrades. In the June cohort of 1,000 signups, 31 paid within 60 days and the median time to upgrade fell from 26 days to 11.

## Common Mistakes

- **Locking the result itself.** A blurred number proves nothing. Show the result free and charge for more of it.
- **Capping on a dimension that does not track value.** A time limit on a tool used monthly expires before it is tried. Cap what grows as the account gets more from the product.
- **Prompting on first click.** A user who has not seen a result has no reason to pay. Wait for the result.
- **Holding user data hostage on downgrade.** It wins a month of revenue and loses the recommendation. Keep access and export open.

## Action Step

List your ten most-used capabilities in a column. Beside each, write P (proves the core value), V (volume), C (collaboration) or A (administration and control). Circle any P that currently sits behind payment, and any V, C or A that is free without limit. Those circles are your proposed changes to the line.

## Quiz

### Q1. A free plan for a contract-signing tool lets users draft documents but requires payment to send one for signature. Free users rarely upgrade. What is the most likely problem?
- [ ] The free plan is too generous
- [x] The paywall sits before the core result, so the value is never proven
- [ ] The price of the paid plan is too high
- [ ] The tool needs more features on the paid side

**Why:** Getting a document signed is the core result. Until a free user completes it once, the product has only made a promise, which fails the completion test.

### Q2. Which limit is fair under the dark-pattern rules?
- [ ] A cap that appears for the first time when the user tries to export their work
- [ ] A free plan that deletes old projects without notice after a downgrade
- [ ] A downgrade that requires a phone call while an upgrade takes one click
- [x] A cap of three projects stated on the pricing page and shown as a running count in the app

**Why:** The user could know about that cap before investing effort and can see it approaching. The other three are surprises, data locks or unequal friction.

### Q3. After moving the line, free users stay very active for months but conversion barely changes. What does this suggest?
- [x] The free plan covers the scaling needs too, so there is little reason to pay
- [ ] The free plan cuts off the proof too early
- [ ] The upgrade prompt appears too late in the session
- [ ] Cohort tracking is not suited to free plans

**Why:** Active free users who never pay have the result and enough volume, seats or control to keep getting it. The line is too generous on a scaling dimension.
