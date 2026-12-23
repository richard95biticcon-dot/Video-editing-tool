---
id: "marketing-ai/specificity-pass-for-ai-drafts"
title: "The Specificity Pass: Replace Every Generality in an AI Draft or Cut It"
track: "marketing-ai"
module: 4
order: 2
level: "intermediate"
summary: "Hand the model a specifics inventory before it drafts, then mark every general sentence for a true specific or deletion and track generalities per hundred words."
objectives:
  - "Build a five-category specifics inventory and supply it before drafting"
  - "Run an edit pass that marks each general sentence for a true specific or deletion"
  - "Measure unsupported generalities per hundred words before and after the pass"
builds_on:
  - "Claude Hopkins — Scientific Advertising: specific, definite claims are believed while generalities and superlatives are discounted"
tags: ["ai-drafting", "specificity", "editing", "copywriting", "claims"]
updated: "2026-12"
---

## The Core Idea

An AI draft is general because the model does not know your particulars, and no amount of rewording will put them there. Specificity has to be supplied before drafting and enforced after it. Where you have no true specific, the sentence goes.

## The Baseline

Claude Hopkins made the case in *Scientific Advertising*, published in 1923. Superlatives and claims to be the best or the cheapest are what every advertiser says, so readers treat them as noise and often as exaggeration. A definite statement gets a different reception. A figure, a named process or an exact detail sounds like something the advertiser had to check, and readers tend to assume a precise claim would not be made unless it were true. His practical advice follows: study the product until you find the concrete facts, then state them exactly.

The principle carries an obligation Hopkins took for granted: the specific has to be real. Precision borrows credibility from the assumption that someone verified it.

## The Upgrade

Hopkins was writing for advertisers who could get the facts about their product and still fell back on generalities. A model has the opposite problem. It writes definite-sounding prose with ease but holds none of your facts: not your turnaround time, not what a customer said last month, not why your process works. Asked for copy, it fills each slot with the statement that would be true of any business in your category. That is the mechanism behind the generic draft, and it explains why "make it more specific" fails. The model can only respond by inventing details, which is worse than being vague.

Two tools fix this, one on each side of the draft.

### Tool 1: the specifics inventory

Before drafting, hand over a list in five categories:

| Category | What goes in | Example of the form |
| --- | --- | --- |
| **Numbers** | Counts, durations, prices, sizes you can document | Days from deposit to install |
| **Names** | Products, materials, suppliers, places, job titles | The exact hinge brand you fit |
| **Moments** | Things that happened, with enough detail to picture | What the client found on day three |
| **Objections** | Doubts buyers raise, in their wording | "Will I be without a sink for a month?" |
| **Mechanisms** | How the result is produced, step by step | Why templating happens before demolition |

Tell the model to use only what the inventory contains and to flag gaps.

### Tool 2: the pass

Read the draft one sentence at a time and ask: **could a competitor print this sentence unchanged?** If yes, it is a generality. Mark it:

- **S** — a true specific exists. Replace the sentence with it. If the specific is real but not yet in your inventory, go and get it from the person who knows.
- **D** — no true specific exists or you cannot get it in time. Delete the sentence.

There is no third mark. In particular there is no "improve the wording" mark, because a better-worded generality is still one.

### The measure

Count the general sentences that carry no support and divide by the word count:

```text
generality rate = unsupported general sentences / total words x 100
```

Record it before and after the pass. The number is a working gauge with no universal target; what matters is that yours falls from draft to final and from month to month as your inventory improves.

### The firm rule

**No specific is ever invented to fill a gap.** Not by the model and not by you. A made-up figure defeats the reason specifics persuade, and stated as fact about your business it can be a false advertising claim.

## How to Apply It

1. **Draft the inventory.** Aim for at least three entries per category. Twenty minutes with a colleague who delivers the service beats an hour alone.
2. **Mark each entry's source.** A document, a person, a dated record. Anything you cannot source comes out.
3. **Brief with the inventory.** Instruct: use only these specifics; where a point needs one that is missing, write `[NEED: what is missing]` and keep going.
4. **Count the baseline rate** on the returned draft.
5. **Run the pass.** Mark every general sentence S or D. Treat each `[NEED]` tag the same way.
6. **Fetch, replace, delete.** Then recount.
7. **Add what you fetched to the inventory** so the next draft starts richer.

## Worked Example

*Hypothetical business; numbers are illustrative.* Alder & Stone fits kitchens in older terraced houses. The owner, Hattie, wants a 300-word service page section.

Her inventory includes: installs take 11 working days from demolition; worktops are templated on day 4 and fitted on day 9; a temporary sink and hob are set up in another room on day 1; one client found a capped gas pipe behind a chimney breast, which the fixed quote absorbed; the most common objection is living without a kitchen.

The draft comes back at 310 words. Hattie finds 9 general sentences, a rate of 2.9 per hundred words. Three of them:

| Draft sentence | Mark | Result |
| --- | --- | --- |
| "We pride ourselves on exceptional craftsmanship." | D | Deleted. Nothing in the inventory backs it. |
| "We minimise disruption to your daily life." | S | "On day 1 we set up a temporary sink and hob in another room, so you can cook throughout." |
| "Our experienced team handles surprises with ease." | S | The capped gas pipe story, with the fact that the quote did not change. |

A fourth sentence carries `[NEED: warranty length]`. Hattie does not know it offhand. She checks the contract template, finds the term and adds it to both page and inventory. Had she not found it, the sentence would have gone.

After the pass: 265 words, 1 general sentence left as a transition, a rate of 0.4. The section is shorter and every claim in it can be shown to a customer who asks.

## Common Mistakes

- **Asking the model to "add specifics".** It will manufacture them. Supply specifics; never request them.
- **Swapping a generality for a vivid adjective.** "Meticulous craftsmanship" is still a claim anyone can make. Use a fact or delete.
- **Keeping a general sentence because the paragraph needs length.** Shorter and believable beats longer and discounted.
- **Rounding or improving a real number.** Eleven days is not "about a week". State what is true.
- **Building the inventory once.** It goes stale as prices, timings and cases change. Date it and add to it after every pass.

## Action Step

Take one AI-assisted piece you published recently. Count its words and its unsupported general sentences, and calculate the rate. Then mark the first five generalities S or D and write the true specific beside each S.

## Quiz

### Q1. A draft says "Clients love how fast we deliver." You have no delivery data and no client comments on speed. What is the correct mark?
- [ ] S, then ask the model to suggest a realistic delivery time
- [ ] S, then write "typically within days" to stay safe
- [x] D, because no true specific exists to replace it
- [ ] Leave it, since it is positive and harmless

**Why:** Without a real fact the only honest options are fetching one or deleting; an estimated or softened figure is an invented specific.

### Q2. Why does telling a model "be more specific" usually make a draft worse?
- [x] The model lacks your facts, so the only way it can comply is to invent details
- [ ] Models ignore instructions about style
- [ ] Specific copy is always longer and less readable
- [ ] It makes the model copy competitors' claims

**Why:** Generality comes from missing information. Demanding specificity without supplying information pushes the model to fabricate.

### Q3. Your generality rate fell from 3.1 to 2.8 after the pass, and most sentences were marked D because nothing could replace them. What should you fix first?
- [ ] Lower the standard for what counts as a generality
- [ ] Switch to a different AI model
- [ ] Stop measuring, because the number barely moved
- [x] The inventory, which is too thin to supply replacements

**Why:** Many deletions and few replacements show the shortage is upstream: the specifics were never gathered, so the next step is collecting them from the people who know.
