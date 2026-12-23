---
id: "conversion-optimization/anxiety-versus-friction-objection-map"
title: "Anxiety Is Not Friction: Map the Worries a Page Leaves Unanswered"
track: "conversion-optimization"
module: 5
order: 1
level: "intermediate"
summary: "Build an objection map that lists what visitors actually worry about at each step and tags each item as effort or worry, so you remove the first and answer the second."
objectives:
  - "Tell a friction problem from an anxiety problem using the visitor's own words"
  - "Build a step-by-step objection map from polls, chats and sales conversations"
  - "Choose the opposite fixes correctly: remove effort for friction, add information or reassurance for anxiety"
builds_on:
  - "Flint McGlaughlin (MECLABS) — the conversion heuristic: friction and anxiety as separate sources of resistance"
  - "Karl Blanks and Ben Jesson — Making Websites Win: collect visitors' objections and answer each one"
tags: ["anxiety", "friction", "objections", "conversion-research", "trust"]
updated: "2026-12"
---

## The Core Idea

A visitor who wants what you sell can still stall for two different reasons: the step is too much work, or the step feels risky. These look the same in analytics, because both show up as drop-off. They need opposite repairs. Cut content from a page whose visitors are worried and you delete the answers they came looking for.

## The Baseline

Flint McGlaughlin's MECLABS heuristic treats resistance as two separate things. **Friction** is resistance that comes from the length or difficulty of a process: too many fields, too many steps, a confusing layout. **Anxiety** is concern set off by something in the process: a request for a card number, an unfamiliar brand, an unclear commitment. In his teaching, friction is reduced by taking effort away, while anxiety is relieved by an answer aimed at the specific concern.

Karl Blanks and Ben Jesson, in *Making Websites Win*, come at it from the research side. Their method is to gather every objection real visitors have, from every source available, and make sure the page counters each one. The premise is that an objection the page leaves unanswered stays in the visitor's head and costs the sale.

## The Upgrade

Each idea covers a gap in the other. The heuristic gives you the two categories but not a list of what your own visitors would put in them. The objection inventory gives you the list, but used without the friction and anxiety split, every item tends to get the same treatment: more copy. Join them and you get an **objection map**.

The map is a table with one row per voiced objection:

| Column | What goes in it |
| --- | --- |
| Step | Where in the path it comes up (product page, cart, form, payment) |
| Objection | The visitor's words, unedited |
| Source and count | Where you heard it and how many times |
| Tag | F (friction) or A (anxiety) |
| Answered now? | Yes, partly or no, and where on the page |
| Fix | Remove effort (F) or add information or reassurance (A) |

**The tagging test.** Ask: if this step took zero effort, would the objection disappear? If yes, it is friction. If the visitor would still hesitate with a one-click process, it is anxiety.

| They say | Tag | Why |
| --- | --- | --- |
| "I gave up, the form kept rejecting my postcode" | F | Effort; nothing to be reassured about |
| "Why do you need my date of birth?" | A | The field is easy to fill; the worry is what you do with it |
| "Too many options, I couldn't pick" | F | Decision effort |
| "What if it doesn't fit and I'm stuck with it?" | A | Risk of a bad outcome |

**Three rules that make the map usable.**

1. **Voiced only.** An objection goes on the map when a real visitor said it. Your own guesses go in a separate list until someone confirms them.
2. **Count before you fix.** Work the row with the highest count at the step with the largest drop-off first.
3. **Some items carry both tags.** A long form can be tiring and intrusive. Split it into two rows, because it needs two fixes.

## How to Apply It

1. **List the steps** of one conversion path, from landing to confirmation.
2. **Gather voiced objections** from at least three sources: on-page poll answers, live chat or support transcripts, sales call notes, post-purchase survey answers, reviews of you and of competitors. Copy the wording exactly.
3. **Assign each one to the step** where the visitor would feel it, not where they happened to say it.
4. **Apply the tagging test** and write F or A. Split mixed items.
5. **Check the page.** For each row, find where the page currently deals with it. Mark yes, partly or no. An answer three screens away from the step counts as partly.
6. **Write one fix per unanswered row**, matching the tag. Friction fixes remove, shorten, pre-fill or default. Anxiety fixes add a fact, a policy, a proof element or an explanation, placed at that step.
7. **Rank by count and by step drop-off**, then ship or test the top three.

## Worked Example

*Hypothetical business; numbers are illustrative.* Loftwell Sleep sells a mattress online for $940. The product page gets plenty of add-to-carts, but most carts are abandoned. The founder's plan is to shorten the long product page and trim the checkout.

Before doing that, she pulls 60 poll answers, 40 chat transcripts and 25 reviews, and maps 31 distinct objections. The counts at the cart step:

| Objection | Count | Tag | Answered now? |
| --- | --- | --- | --- |
| "What happens if I hate it after a week?" | 22 | A | Partly: trial terms are in the footer |
| "Do I have to box it back up myself to return it?" | 14 | A | No |
| "Will it arrive before I move on the 30th?" | 9 | A | No |
| "I couldn't find where to enter my discount code" | 6 | F | No |
| "Checkout asked me to create an account" | 4 | F | No |

Forty-five of 55 mentions at this step are anxiety. Shortening the page would have removed the comparison and materials sections that other rows show visitors rely on.

The fixes follow the tags. For anxiety: the trial terms move beside the cart button in one plain sentence, a short line explains that returns are collected from the home with no reboxing (true of her current courier contract), and a delivery estimate by postcode appears in the cart. For friction: the discount field becomes visible by default and account creation moves to after the order.

She tracks cart-to-order completion for four full weeks against the prior four and repeats the poll to see whether the top three objections still appear.

## Common Mistakes

- **Treating every drop-off as friction.** Run the tagging test before you remove anything. If the objection survives a one-click version of the step, add an answer.
- **Mapping objections you imagine.** Keep guesses off the map until a visitor voices them; otherwise the page fills with answers to questions nobody asked.
- **Answering in the wrong place.** A returns policy on a separate page does not help at the cart. Put the answer at the step where the row sits.
- **Reassuring with something untrue.** An anxiety fix has to describe what your business really does. If the honest answer is weak, change the policy, not the wording.

## Action Step

Open your most recent 20 chat transcripts, poll answers or sales call notes. Copy every hesitation into a sheet with the six map columns. Tag each F or A using the zero-effort test, total the two tags for your highest drop-off step, and write the fix for the single most-counted unanswered row.

## Quiz

### Q1. A demo-request form has four fields. Poll answers from people who left it are mostly versions of "Will a salesperson start calling me every day?" What does the map tell you to do?
- [ ] Cut the form to two fields so it takes less effort to complete
- [ ] Split the form into two steps with a progress bar
- [x] Say at the form, truthfully, how you will follow up
- [ ] Move the form higher on the page

**Why:** The objection would remain even if the form took no effort, so it is anxiety. Anxiety is answered with information at the step, not by removing fields.

### Q2. A visitor writes: "The sizing quiz was eleven questions, and I didn't see why you needed my weight." How should this go on the map?
- [x] As two rows: quiz length as friction, the weight question as anxiety
- [ ] As one friction row, because the real complaint is that the quiz is too long
- [ ] As one anxiety row, because a personal question was asked
- [ ] It should be left off because it is ambiguous

**Why:** The comment contains an effort problem and a worry problem. Each needs a different fix, so each gets its own row.

### Q3. Your team guesses that visitors worry about data security, but no visitor has mentioned it in polls, chats or calls. What is the right move?
- [ ] Add a security badge next to every button to be safe
- [ ] Put it at the top of the map because the team agrees on it
- [ ] Remove the payment step from the path
- [x] Keep it on a separate guess list and look for it in future research before acting

**Why:** The map holds voiced objections only. Acting on unconfirmed guesses spends page space on worries visitors may not have.
