---
id: "paid-search/n-gram-search-term-mining"
title: "Mine Search Terms With N-Grams to Find Waste and Winners at Scale"
track: "paid-search"
module: 8
order: 2
level: "advanced"
summary: "Total your search term data by word and phrase, apply thresholds tied to your own target, and come away with a negative list, expansion ideas and a wasted-spend figure."
objectives:
  - "Build one-, two- and three-word fragment tables from a search terms export"
  - "Apply spend and conversion thresholds to separate negative candidates from expansion ideas"
  - "Track visible share and wasted-spend percentage so the audit can be repeated and compared"
builds_on:
  - "Established practice: n-gram analysis of search term reports"
tags: ["paid-search", "search-terms", "n-grams", "negative-keywords", "account-audit"]
updated: "2026-12"
---

## The Core Idea

A search terms report has a long tail: thousands of queries that each got one or two clicks. No single row ever looks worth acting on, yet together those rows can hold a large part of the budget. Totalling performance by the words inside the queries turns the tail into a short list of patterns you can judge.

## The Baseline

N-gram analysis is a long-standing technique among search practitioners, borrowed from text analysis. An n-gram is a run of *n* consecutive words. You split every search term into its one-word, two-word and three-word fragments, then add up impressions, clicks, cost and conversions for each fragment across all the terms that contain it.

The query "espresso machine user manual" adds its numbers to "espresso", "machine", "user", "manual", "espresso machine", "machine user", "user manual" and so on. After every term is processed, a fragment such as "manual" shows the combined cost of hundreds of queries nobody would have reviewed one by one. A spreadsheet or a short script can do the splitting.

The baseline stops at the table. It leaves you to decide by eye which fragments are bad, which invites both overreaction to noise and blanket negatives that block good searches.

## The Upgrade

Four additions make the table a repeatable audit.

### 1. Thresholds tied to your target

Let **T** be your target cost per acquisition. Use a 60 to 90 day window so fragments have time to accumulate data.

| Rule | Condition | Action |
| --- | --- | --- |
| A. Negative candidate | Spend of 2 x T or more, zero conversions | Inspect member terms, then add as a negative |
| B. Drill down | Spend of 3 x T or more, cost per conversion at least 3 x T | Open its two- and three-word fragments; the waste is usually in one of them |
| C. Winner | Conversion rate at least 1.5 x the account average, with 5 or more conversions | Make it a keyword, an ad group or a landing page idea |

Below those spend levels, do nothing. A fragment that spent half of T without converting has not told you anything yet. If you bid to value rather than cost, run the same rules with return on ad spend against your break-even figure.

### 2. The member-term check

Before negating a fragment, list the search terms that contain it and sort by conversions. If any of them convert, do not negate the single word; go one level longer and negate the two- or three-word fragment that isolates the waste. Remember that negative keywords are matched more literally than positive ones, so add plurals and obvious variants deliberately.

### 3. A visible-share figure

Platforms withhold search terms that too few people searched, so the report covers only part of your spend.

```text
visible share = cost in the search terms report / total cost of the same campaigns
```

Record it every time. Treat the visible terms as a sample: a word that wastes money where you can see it is probably doing the same where you cannot, and a negative blocks it in both places. For campaign types that report grouped search themes rather than individual terms, run rule A on the themes.

### 4. A wasted-spend percentage

```text
wasted spend % = spend on fragments you negated under rules A and B / visible search term spend
```

Tracked at each review, it tells you whether the account is getting cleaner or whether new matching behavior is letting waste back in.

**Cadence:** monthly for a stable account; weekly for the first month after widening match types or launching a new campaign.

## How to Apply It

1. **Export** search terms for the last 60 to 90 days with clicks, cost and conversions. Note total campaign cost for the same period and calculate visible share.
2. **Build the fragment tables.** One sheet each for one-, two- and three-word fragments, with summed cost and conversions.
3. **Run rule A** on the one-word table, sorted by cost. Do the member-term check on each hit.
4. **Run rule B** and follow each hit into the longer fragments.
5. **Run rule C** and write one proposed action beside each winner.
6. **Add negatives** at the right level: shared list for universal waste, campaign level for the rest. Check each against your active keywords before saving.
7. **Log** the date, visible share, wasted-spend percentage and the negatives added.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kettle and Crank sells refurbished espresso machines online. Target cost per acquisition is $45. Over 90 days its Search campaigns spent $18,000, of which $13,500 appears in the search terms report: a visible share of 75%. The account's conversion rate is 2.1%.

**Rule A** flags five one-word fragments. Two are simple: "rental" ($210, no conversions) and "parts" ($280, no conversions). The store offers neither, member terms confirm it, and both go on the shared negative list. The other three, "user", "pdf" and "instruction", turn up only beside one other word, which rule B catches.

**Rule B** flags "manual": $1,250 spent, 9 conversions, about $139 each. Negating the word looks tempting. The two-word table says otherwise:

| Fragment | Cost | Conversions |
| --- | --- | --- |
| manual lever | $380 | 9 |
| user manual | $530 | 0 |
| manual pdf | $210 | 0 |
| instruction manual | $130 | 0 |

"Manual lever" is a machine type the store sells, converting at about $42. The other three are owners looking for a booklet. Those three become phrase negatives; the single word stays.

**Rule C** surfaces "dual boiler": a 4.8% conversion rate on 23 conversions. It gets its own ad group and a collection page that shows only dual boiler machines.

Wasted spend: $210 + $280 + $870 = $1,360, or about 10% of visible spend. That figure goes in the log as the number to beat next month.

## Common Mistakes

- **Negating a single word without reading its member terms.** One word can hold your best and worst queries together. Drill down first.
- **Acting on thin data.** A fragment with a few dollars of spend and no conversions is noise. Wait for the threshold.
- **Ignoring the unseen spend.** If visible share is falling, your audit covers less of the account each month. Record it and lean more on negatives and themes.
- **Mining only for waste.** The winner rule is where growth comes from. Run it every time.
- **Adding negatives without a conflict check.** Confirm that a new negative does not block a keyword you are bidding on.

## Action Step

Export the last 60 days of search terms from your largest campaign. Build only the one-word table, sort by cost, and mark every fragment that meets rule A. For the top three, list the member terms and decide: negate the word, negate a longer fragment, or leave it.

## Quiz

### Q1. Your target cost per acquisition is $60. The fragment "cheap" has spent $70 with no conversions over 90 days. What should you do?
- [ ] Add it as a negative across the account, since it has spent more than the target
- [ ] Lower bids on every keyword that matched it
- [ ] Build a landing page for bargain hunters
- [x] Leave it and review again once more data has accumulated

**Why:** Spend is below 2 x T, so the fragment has not had a fair chance to convert. Acting now would be reacting to noise.

### Q2. The word "training" has spent five times your target at a very high cost per conversion, yet it has some conversions. What is the next move?
- [x] Open the two- and three-word fragments containing it to find which phrases carry the waste
- [ ] Negate the word, since its cost per conversion is far above target
- [ ] Promote it to its own ad group as a winner
- [ ] Ignore it because it has conversions

**Why:** A fragment with both conversions and heavy waste is a mix of good and bad queries. Longer fragments separate them so the negative blocks only the bad part.

### Q3. Your visible share has dropped from 80% to 55% since you widened match types. What does that mean for your audit?
- [ ] The audit is now more reliable because there are fewer terms to review
- [ ] Wasted spend has fallen by the same proportion
- [x] It covers less of your spend, so treat visible terms as a sample
- [ ] The search terms export is broken and should be re-run

**Why:** A lower visible share means more spend goes to terms you cannot inspect. Patterns found in the visible sample, applied as negatives, are the main way to reach the hidden portion.
