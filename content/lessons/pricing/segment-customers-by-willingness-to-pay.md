---
id: "pricing/segment-customers-by-willingness-to-pay"
title: "Segment by Willingness to Pay: Stop Setting One Price for the Average Customer"
track: "pricing"
module: 2
order: 5
level: "intermediate"
summary: "Tag your won and lost deals with four observable signals, group them into two to four willingness-to-pay segments, and keep only the segments you can spot before you quote."
objectives:
  - "Tag past deals with four signals that indicate willingness to pay"
  - "Group the tagged deals into two to four segments and summarize each in a segment table"
  - "Test whether each segment can be identified before a price is named, and choose a fallback when it cannot"
builds_on:
  - "Madhavan Ramanujam and Georg Tacke — Monetizing Innovation: segment by needs, value and willingness to pay, not demographics"
tags: ["pricing", "segmentation", "willingness-to-pay", "deal-analysis", "tier-design"]
updated: "2026-12"
---

## The Core Idea

Your average customer does not exist. Behind any single price there are usually a few distinct groups: some who would have paid much more and some who walked away. A price built for the average overcharges the second group and undercharges the first. The evidence you need to separate them is already sitting in your record of won and lost deals.

## The Baseline

In *Monetizing Innovation*, Madhavan Ramanujam and Georg Tacke treat segmentation as a pricing task. Their argument is that customers should be grouped by what they need, the value they get and what they are willing to pay for it. Age, company size and industry are convenient labels, but two firms of the same size in the same industry can value the same product very differently. A one-size offer at one price therefore suits almost nobody: some buyers are forced to pay for things they do not want, and others would gladly pay more for something you never offered them.

Their method leans on customer research that many small businesses have neither the time nor the budget to commission. A small business reads this, agrees, and has no obvious way to begin.

## The Upgrade

You can build a first willingness-to-pay segmentation from deal history, with no survey at all. The method has three parts: four tags, a grouping pass and a reality test.

### Part 1: four signals that travel with willingness to pay

| Signal | Question to answer for each deal | Typical codes |
| --- | --- | --- |
| Urgency | Was there a deadline or a cost of waiting? | Deadline / Soon / Whenever |
| Alternative | What would they have done without you? | Expensive option / Cheap option / Nothing |
| Size of problem | How much money or risk was riding on it? | Large / Medium / Small |
| Who pays | Whose money was it? | Third party / Company budget / Own pocket |

Each signal has a reason behind it. Urgency raises the cost of shopping around. An expensive alternative raises the reference price. A larger problem makes your fee a smaller share of what is at stake. And people spend an insurer's or an employer's money more readily than their own.

### Part 2: group by pattern, not by label

Put every deal from the last 12 months in a spreadsheet, won and lost, with the four tags, the price quoted, the outcome and any price pushback. Sort by the tags and look for clusters where deals with the same pattern met the same fate at similar prices. Aim for two to four clusters. More than four cannot be managed; fewer than two means your tags are not separating anything.

Lost deals carry half the information. A cluster you mostly lose marks a group whose willingness to pay sits below your price, or whose alternative you misjudged.

### Part 3: the reality test

A segment is only useful for pricing if you can recognize its members **before** you name a price. For each cluster ask:

```text
REALITY TEST (answer for each segment)
1. What can I see or ask at first contact that reveals membership?
   (wording of the enquiry, intake-form answer, type of sender, stated deadline)
2. Is that signal hard for a buyer to fake or hide in order to get a lower price?
3. Could I explain the different price or package in public without embarrassment?

Three yeses: price or package for this segment directly.
A no on 1 or 2: do not quote by segment. Offer options and let buyers sort themselves.
A no on 3: do not use it.
```

The fallback in the second line matters. When you cannot see the segment in advance, a set of tiers lets buyers reveal which group they belong to through what they choose. That is the bridge to Good-Better-Best: Design Three Tiers That Sort Buyers by What They Value.

### The output: a segment table

Give one row to each segment, with these columns: tag pattern, estimated willingness-to-pay range, what the segment values most, the visible signal, and what you will do (a price, a package or a tier).

## How to Apply It

1. **Export 12 months of quotes,** won and lost. Thirty deals is a workable minimum; with fewer, tag them and treat the result as a hypothesis.
2. **Tag every deal** with the four signals. Use notes and emails; where you do not know, write "unknown" and do not guess.
3. **Add three columns:** price quoted, won or lost, and price pushback yes or no.
4. **Sort and cluster.** Look for tag patterns that share an outcome. Name each cluster after its situation, not after a demographic.
5. **Estimate a range for each cluster.** The floor is the highest price commonly accepted without pushback; the ceiling is where losses on price begin.
6. **Run the reality test** on every cluster and drop or convert those that fail.
7. **Fill in the segment table** and add one intake question that captures any signal you kept having to mark as unknown.

## Worked Example

*Hypothetical business; all figures are illustrative.* Plumbline Surveys inspects roofs by drone and delivers a photo report. It quotes a flat $650 per roof. The owner tags 40 deals from the past year: 26 won, 14 lost.

Three clusters appear.

| Segment | Tag pattern | Record at $650 | Estimated range | Visible signal |
| --- | --- | --- | --- | --- |
| Claim deadline | Deadline, expensive alternative (scaffold inspection near $1,800), large, third party pays | 11 of 11 won, no pushback, several asked for faster delivery | $1,100 to $1,500 | Enquiry cites a claim reference or a date |
| Portfolio upkeep | Whenever, cheap alternative (roofer visit near $350), medium, company budget | 13 of 17 won, most asked for a multi-site rate | $550 to $650 per roof | Several addresses in one enquiry |
| Pre-sale homeowner | Soon, no alternative, small, own pocket | 2 of 12 won | $200 to $300 | One home address, personal email |

All three pass the reality test: the signals appear in the first message, are hard to fake, and the price differences are easy to explain because the deliverables differ. The claim range is the least certain: nothing was lost at $650, so its top is untested and is set well under the $1,800 scaffold alternative.

Plumbline replaces the flat price with three offers. Claim work becomes a 48-hour report formatted for insurers at $1,250. Portfolio clients keep $650 for a single roof and get $550 per roof for five or more sites booked together. Homeowners get a $275 short report with ten photos and no written assessment, which takes a third of the time to produce.

A fourth candidate segment, buyers who care about thermal imaging, fails the first question: nothing in an enquiry reveals it. The owner makes it a $180 add-on offered on every quote and lets buyers choose.

## Common Mistakes

- **Segmenting by industry or size because it is in the CRM.** Start from the four behavioural tags and see whether industry even lines up.
- **Analysing wins only.** Lost deals show where willingness to pay ends. Include every quote.
- **Creating a segment you cannot see coming.** If it fails the reality test, turn it into an option buyers select.
- **Charging more for the identical thing with no stated reason.** Attach each price to a real difference in speed, scope or format, so it stands up when customers compare notes.
- **Building six segments from 40 deals.** Small clusters are stories. Keep two to four and revisit in six months.

## Action Step

Take your last ten quotes, won or lost, and tag each with the four signals in a spreadsheet. Next to every "unknown", write the one intake question that would have told you. Add the most frequent of those questions to your enquiry form or first-call script today.

## Quiz

### Q1. A web design studio finds that clients with a fixed launch date accept quotes without negotiating, while clients with no date haggle or vanish. Both groups are similar in size and industry. What is the most useful segmentation?
- [ ] By industry, because it is the standard approach
- [ ] By company size, because larger firms have larger budgets
- [x] By urgency, because it tracks what they will pay and is visible at first contact
- [ ] None; ten percent off for everyone would settle the haggling

**Why:** Urgency separates the outcomes here and can be learned by asking for the launch date in the first conversation, so it passes the reality test where size and industry explain nothing.

### Q2. You find a group that would pay more for extra data security, but nothing in an enquiry shows who they are and asking directly invites the answer that gets the lower price. What should you do?
- [ ] Quote everyone the higher price to be safe
- [ ] Guess from the company name and quote accordingly
- [ ] Ignore the group, because it cannot be used
- [x] Offer security as an add-on buyers can select

**Why:** A segment that fails the visibility test cannot be quoted directly, but a well-designed option lets its members identify themselves through their choice.

### Q3. Of 15 lost deals, 11 share the pattern "no deadline, would otherwise do nothing, paying personally". What does that cluster most likely indicate?
- [x] A segment whose willingness to pay sits below your current price, needing a lighter offer or a decision not to serve it
- [ ] A sales problem that better follow-up emails will fix
- [ ] Proof that your price is too high for every customer
- [ ] A group that should be offered your premium package

**Why:** Low urgency, no alternative and personal money all point to low willingness to pay. The loss pattern describes one segment, not the whole market, and the response is a smaller offer or a deliberate no.
