---
id: "offline-direct-mail/saturation-or-targeted-mail-decision"
title: "Every Door or Chosen Doors: When Saturation Mail Beats a Targeted List"
track: "offline-direct-mail"
module: 2
order: 4
level: "beginner"
summary: "Compare saturation and targeted mail on cost per qualified household, pick routes from a map of your own customers, and know when the cheap piece costs more."
objectives:
  - "Calculate cost per qualified household for a saturation mailing and for a targeted list"
  - "Select postal routes by starting from where existing customers already live"
  - "Apply a crossover rule to decide which of the two approaches is cheaper for a given offer"
builds_on:
  - "Established postal practice: saturation mail delivered to every address on chosen routes at a reduced cost per piece"
tags: ["direct-mail", "saturation-mail", "list-selection", "local-marketing", "mailing-costs"]
updated: "2026-12"
---

## The Core Idea

The price printed on a mailing quote is the cost of reaching a letterbox, not the cost of reaching a buyer. Divide that price by the share of households that could plausibly buy, and the comparison between mailing every door and mailing a chosen list often reverses. The right choice depends on one number: how common your buyer is on the streets you are mailing.

## The Baseline

Saturation mail means sending a piece to every address on a set of postal delivery routes. Because the postal service does not have to sort individual names, and in some services you do not need a mailing list at all, the cost per piece is lower than for addressed mail. Many countries offer a version: in the United States the postal service's simplified-address product is called Every Door Direct Mail, and other postal operators run comparable door-to-door services. Prices, size rules and minimum quantities vary and change, so check the current terms with your postal service or a mail house.

The alternative is a targeted mailing: you rent or compile a list of households selected by some characteristic, and pay more per piece for the list, the addressing and the postage.

The established advice is simple. Saturation suits businesses almost anyone nearby could use; targeted mail suits everyone else. That is right, but it leaves "almost anyone" to guesswork.

## The Upgrade

### The formula

```text
Cost per qualified household = cost per piece / qualified share

Qualified share = the proportion of pieces that land in a household
                  that could plausibly buy what you sell
```

A "qualified" household is one with the basic condition for buying: it has a garden, a child of the right age, a car, an owner rather than a tenant. It says nothing about whether they will respond. It only removes the pieces that never had a chance.

Run the formula for both options. A targeted list is never perfectly accurate, so give it an honest share too, not 100 percent.

### The crossover rule

```text
Saturation is cheaper when:

  saturation qualified share     saturation cost per piece
  --------------------------  >  -------------------------
  targeted qualified share       targeted cost per piece
```

In plain terms: if saturation costs half as much per piece, it wins only when its qualified share is more than half that of the targeted list. When buyers are rare on a route, the cheaper piece is the costlier choice.

### Route selection from your own customers

Qualified share is not one figure for a whole town. It changes street by street, so choose routes rather than areas.

1. Plot the addresses of your existing customers on a map.
2. Count customers per route and divide by the number of households on that route. This is your **penetration**.
3. Rank routes by penetration. High-penetration routes hold more people like your customers, and that is the best evidence of qualified share you can get without buying data.
4. Estimate qualified share for the top routes from what you know of the housing, then apply the formula route by route.

The result is often a mix: saturation on the few routes where buyers are dense, a targeted list everywhere else.

## How to Apply It

1. **Define "qualified" in one line** as a condition a household either meets or does not.
2. **Get two quotes**, all costs included: print, postage, and for the targeted option the list and addressing.
3. **Map your customers** and rank routes by penetration.
4. **Estimate qualified share** for each candidate route, using postal route data, census-style area statistics, or a drive through the streets.
5. **Ask the list supplier how accurate the selection is** and use a cautious figure for the targeted share.
6. **Compute cost per qualified household** for both options on each route and pick the lower one.
7. **Code saturation and targeted pieces separately** so you can check the decision against real responses.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northgate Kids Dental is a children's dental practice. A qualified household is one with a child under 12. The practice manager has two quotes: $0.30 a piece for saturation, and $0.62 a piece for a rented list of households with children, which the supplier describes as roughly 85 percent accurate.

Targeted cost per qualified household: 0.62 divided by 0.85 = **$0.73**.

By the crossover rule, saturation wins on a route only if its qualified share exceeds 0.30 divided by 0.62, times 0.85, which is about 41 percent.

She maps 640 patient addresses and looks at the three routes with the highest penetration:

| Route | Housing | Est. share with a child under 12 | Saturation cost per qualified household | Cheaper option |
| --- | --- | --- | --- | --- |
| A | New family estate beside a primary school | 55% | $0.55 | Saturation |
| B | Mixed older streets | 22% | $1.36 | Targeted |
| C | Flats and retirement housing | 9% | $3.33 | Targeted |

Her first instinct had been to blanket all three routes because $0.30 looked like half the price. On route C, that piece would have cost more than four times as much per qualified household as the targeted list.

The plan: saturation postcards to all 1,100 households on route A, and the targeted list for families on routes B, C and the surrounding area. Each version carries a different booking code.

## Common Mistakes

- **Comparing quotes per piece.** Always convert to cost per qualified household before deciding.
- **Assuming the targeted list is perfect.** Selections are estimates. Ask about accuracy and discount the share.
- **Choosing routes by distance alone.** Nearby streets can hold very few buyers. Rank by customer penetration, then check distance.
- **Treating qualified as interested.** The formula removes impossible households; it does not predict response. Break-even still has to be met.
- **Ignoring people who asked not to receive unaddressed mail.** Postal services and countries handle opt-outs differently. Follow the local rules and the service's own.

## Action Step

Write your one-line definition of a qualified household. Then take the single postal route or neighbourhood nearest your business, estimate the share of households that meet the definition, and divide a saturation quote (or a rough per-piece figure) by that share. Write the answer next to the per-piece price and look at the gap.

## Quiz

### Q1. Saturation costs $0.25 a piece and a targeted list costs $0.75 a piece with a 90% qualified share. On a given route, 40% of households qualify. Which is cheaper per qualified household?
- [x] Saturation, at about $0.63 against about $0.83
- [ ] Targeted, because its qualified share is more than double
- [ ] They cost the same
- [ ] It cannot be worked out without the response rate

**Why:** 0.25 divided by 0.40 is $0.63; 0.75 divided by 0.90 is $0.83. Response rate matters for profit, but this comparison only needs cost and qualified share.

### Q2. A roofing company can only sell to owner-occupied houses. On the route beside its yard, most buildings are rented flats. What is the sensible first move?
- [ ] Saturate the route, since it is closest and cheapest per piece
- [ ] Saturate it twice to make up for the low share
- [x] Map existing customers and look for routes with a high share of owner-occupied houses
- [ ] Avoid mail altogether, because the buyers are too rare

**Why:** Qualified share on the nearest route is low, so its cheap pieces are mostly wasted. Customer penetration points to routes where qualified households are dense.

### Q3. Your formula says saturation is cheaper on route A. After mailing, the saturation code produced far fewer bookings per qualified household than the targeted code did elsewhere. What does that tell you?
- [ ] The formula was calculated wrongly
- [ ] Saturation mail never works for your business
- [ ] Qualified share on route A must have been zero
- [x] Cost per qualified household is a reach measure, and the result still has to be checked against response

**Why:** The formula compares the cost of reaching possible buyers. Response can still differ by piece, format and audience, which is why the two versions are coded separately.
