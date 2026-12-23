---
id: "ad-creative/modular-ai-creative-assembly"
title: "Assemble, Don't Generate: A Modular Creative System That Uses AI Without Sounding Like It"
track: "ad-creative"
module: 8
order: 4
level: "advanced"
summary: "Build a library of sourced, tested ad components, have AI assemble variants from it, and pass every draft through a written human reject list."
objectives:
  - "Build a component library of hooks, bridges, proof, offers and endings with a source and a result for each entry"
  - "Write an assembly prompt that restricts an AI model to your library and forbids new claims"
  - "Apply a written reject list and clear rules on synthetic media before any ad is published"
builds_on:
  - "Eugene Schwartz — Breakthrough Advertising: copy is assembled from desires, language and facts that already exist in the market"
tags: ["ai-creative", "modular-creative", "component-library", "quality-control", "synthetic-media"]
updated: "2026-12"
---

## The Core Idea

Ask an AI model for an ad and it tends to return something close to the average of the ads it has absorbed, which is what your competitors are getting too. Ask it to arrange material only you hold (your customers' phrases, your proof, your tested openings) and it becomes a fast assistant working from a private supply. The edge is in the library, not the prompt.

## The Baseline

Eugene Schwartz argued in *Breakthrough Advertising* that a copywriter does not invent an ad out of nothing. The desire is already in the market. The words are already in buyers' mouths. The facts are already in the product. The writer's job is to find those pieces and put them together so that an existing want points at this product. He described copy as something assembled, not written.

That puts the work where it belongs: in research and selection.

## The Upgrade

Schwartz was describing one writer at a desk. Today anyone can produce fluent ad copy in seconds, so fluency has no value and sameness is the default. Prompting for whole ads skips the step Schwartz cared about: the model supplies the desire, the language and the "facts" from its general training, not from your market.

Take him literally. Keep the raw material in a library you own, and give the model the assembly job only.

### The component library

Five component types, each stored as a row:

| Type | What it is | Example entry |
| --- | --- | --- |
| **Hook** | Opening line or shot | H-07: customer phrase from a review |
| **Bridge** | The sentence linking hook to product | B-03 |
| **Proof** | A clip, number, demo or named customer result you can document | P-11 |
| **Offer** | The exact terms currently available | O-02 |
| **Ending** | Call to action and what happens after the click | E-04 |

Every row carries four fields: **ID**, **exact wording or clip reference**, **source** (review, interview, product spec, past ad), and **evidence** (the result when it ran, or "untested"). A component with no source does not go in.

### The assembly prompt

```text
You are assembling ad scripts from the component library below.
Rules:
- Use only components from the library. Cite the ID after each line.
- Do not add any claim, number, customer, quote or result that is not in a component.
- You may adapt wording for length, placement and the audience described,
  but keep customer phrases recognisable and keep all figures unchanged.
- Each script uses exactly one hook, one bridge, one or two proofs,
  one offer and one ending.
- Produce [N] scripts for [audience and awareness stage], [length], [placement].
- After each script, list anything you changed from the stored wording.

LIBRARY:
[paste rows]
```

The cited IDs let a reviewer trace every line to its source.

### The human gate

A named person reads every draft against a written reject list. Reject if any of these is true:

1. A line has no component ID, or states something the component does not.
2. A figure, timeframe or result differs from the source.
3. Swap in a competitor's name and the script still works unchanged.
4. It contains phrasing your customers never use and you would cut from a human draft.
5. The hook and the proof are about different problems.
6. The offer or ending does not match what is live on the landing page today.

Log each reject with its reason. A persistently high reject rate means the library or the prompt needs work.

### Lines on synthetic media

- **Never generate customers, testimonials, reviews, before-and-after images or results.** A synthetic person presented as a buyer is a fabricated testimonial, however it was made.
- **Disclose AI-generated or materially altered media where the platform or the law requires it.** Requirements differ by platform and country and are changing; check the current rules for where you advertise. This is education, not legal advice.
- **Do not use a real person's face or voice** without their written permission for that use.
- Acceptable uses include resizing, captioning, translating with review by a fluent speaker, and generating backgrounds or illustrative scenes that make no factual claim.

## How to Apply It

1. **Create the library sheet** with the four fields and one tab per component type.
2. **Fill it from what you own:** review phrases, interview quotes, product facts, past ads with results. Aim for ten hooks, five bridges, eight proofs, your live offers and four endings.
3. **Mark evidence** on each row, including "untested".
4. **Write your reject list**, starting from the six above and adding brand-specific items.
5. **Run the assembly prompt** for one audience and ask for ten scripts.
6. **Gate them.** One reviewer, the reject list, a log of reasons.
7. **Produce the survivors** with real people and real footage for anything presented as proof.
8. **Write results back** to the rows used, so the next assembly starts from better evidence.

## Worked Example

*Hypothetical business; numbers are illustrative.* Greenway Linen rents and launders bed linen for small hotels and guesthouses, from $180 a week. A two-person marketing team had been prompting for complete ads and getting interchangeable lines about effortless hospitality.

They build a library of 34 components. Hook H-04 comes from a guesthouse owner's interview: "I was ironing duvet covers at eleven at night with a full house arriving." Proof P-02 is a documented case, used with the owner's permission: a twelve-room guesthouse whose staff went from fourteen hours of laundry a week to two in its first month. Offer O-01 is the live one: a two-week trial with no contract.

The model assembles ten scripts for owners who know the problem but not the service. The gate rejects six:

- Two added "cuts laundry costs by half", a figure in no component.
- Two failed the competitor swap test: each would work unchanged under a rival's name.
- One paired the late-night ironing hook with a proof about towel quality.
- One promised a trial length that was not the live offer.

Four go to production, filmed with a real guesthouse owner and footage of an actual delivery. After a month, results are written back: H-04 earns the best three-second view rate of the hooks tested and is marked "tested, strong"; one ending is marked "tested, weak" and retired.

## Common Mistakes

- **Stocking the library with AI-written components.** Then you are generating again. Every row needs a real source.
- **Skipping the IDs.** Without citations, review turns into guesswork and invented claims slip through.
- **Using a synthetic presenter as a stand-in customer.** If it reads as a buyer's experience, it must be a real buyer's experience.

## Action Step

Open a blank sheet with four columns: ID, wording, source, evidence. Paste in ten hooks taken word for word from reviews, support tickets or sales calls, and five proofs you can document. Label every row's evidence honestly, including "untested".

## Quiz

### Q1. An assembled script includes the line "trusted by over 2,000 businesses", with no component ID. Your customer count is roughly that. What should the reviewer do?
- [ ] Approve it, since the number is about right
- [x] Reject it; add a sourced proof component if it matters
- [ ] Ask the model to confirm whether the figure is accurate
- [ ] Round the number up to make it more persuasive

**Why:** A line without an ID has no source. The fix is to document the fact as a component, not to wave through an unsourced claim.

### Q2. Which use of AI stays inside the lesson's lines on synthetic media?
- [ ] Generating a realistic customer to deliver a testimonial you wrote from reviews
- [ ] Cloning a past customer's voice to record a new line without asking them
- [ ] Creating before-and-after images to illustrate a typical result
- [x] Reformatting a real customer's filmed testimonial into three aspect ratios with captions

**Why:** Resizing and captioning real footage changes the format, not the facts. The other three fabricate a customer, a voice or a result.

### Q3. Six of ten assembled scripts fail the competitor swap test. Where is the problem most likely to be?
- [ ] The reviewer is too strict and should approve more
- [ ] The model needs a longer prompt asking it to be more creative
- [x] The library lacks specific customer language and proof
- [ ] The offer is priced too high

**Why:** Generic output from a model restricted to your library means the library itself is generic. Add components only your business could supply.
