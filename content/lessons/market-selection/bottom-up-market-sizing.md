---
id: "market-selection/bottom-up-market-sizing"
title: "Bottom-Up Market Sizing: Count Real Buyers Instead of Quoting a Giant TAM"
track: "market-selection"
module: 7
order: 1
level: "intermediate"
summary: "Build a market size from lists you could actually obtain, express it as a low, likely and high range, and find the one assumption worth testing first."
objectives:
  - "Build a bottom-up market size from obtainable buyer lists, a fit filter, a price and a defensible share"
  - "Express the result as a low, likely and high range and identify the assumption that moves it most"
  - "Cross-check the estimate against what visible competitors appear to earn"
builds_on:
  - "Established practice: TAM, SAM and SOM market sizing, estimated top-down from industry totals or bottom-up from buyer counts"
tags: ["market-sizing", "tam-sam-som", "bottom-up", "market-selection", "assumptions"]
updated: "2026-12"
---

## The Core Idea

A market size is only useful if you could, in principle, phone everyone in it. Count buyers from lists you can actually get, multiply by a price they would really pay and a share you can defend, and report a range rather than a single number. The range tells you whether the market can feed your business; the widest part of it tells you what to research next.

## The Baseline

The standard sizing vocabulary has three layers. **Total addressable market (TAM)** is all the revenue available if every possible buyer bought. **Serviceable addressable market (SAM)** is the part your product, geography and channels can serve. **Serviceable obtainable market (SOM)** is the part you can realistically win in a set period.

There are two ways to fill those layers in. **Top-down** starts from a published industry total and slices it: the industry is worth so much, our category is a tenth of it, we will take a small percentage. **Bottom-up** starts from units: this many buyers, each paying this much per year. Experienced investors and operators generally trust bottom-up more, because every figure in it can be checked.

Top-down has one honest use: a quick sanity ceiling. Its familiar misuse is the pitch that says a market is enormous, so even one percent would be a fine business. That sentence contains no information about who the buyers are, how you would reach them, or why one percent rather than a hundredth of that.

## The Upgrade

Bottom-up sizing is usually taught as a formula. The improvement is to make each term earn its place and to stop pretending the answer is one number.

**1. Start from an obtainable list.** The first term is not "businesses in the sector". It is a count from a source you could download, buy or scrape by hand: a licensing register, a trade association directory, a marketplace category, a job-title search, a map search of one city multiplied out. If no list exists, that is a reachability finding in itself.

**2. Apply a fit filter you can observe.** Cut the list to buyers who match your profile using traits visible from outside, such as size band, location or the tool they already use. Sample 50 entries by hand to estimate the share that fits.

**3. Use a defended share.** A share is defended when you can say where the customers come from: channel capacity multiplied by conversion you have seen or can cite from your own tests. "Six percent because it sounds modest" is not a defence.

**4. Output three columns.** For each of the three uncertain inputs (fit, share, price), write a low, likely and high value.

```text
Annual revenue = listed buyers x fit % x share % x annual price

                 Low      Likely    High
Fit %
Share %
Annual price
Revenue
```

**5. Find the swing assumption.** Hold two inputs at likely and move the third from low to high. Record the revenue gap. The input with the biggest gap is your **swing assumption**: the one piece of research that would narrow the range most. Go and test that, not the others.

**6. Cross-check against visible competitors.** Estimate what the best-known players seem to earn from what they publish: customer counts, price pages, team size. Treat this as a rough clue, since none of it is audited. Two warnings come out of it. If your likely case has you matching the established leader within three years, your share is probably too high. If all visible competitors together appear to earn a small fraction of your serviceable market, either the market is under-served or your fit filter is too generous. Find out which.

## How to Apply It

1. **Name the list.** Write the source and the raw count. Note the date, because lists go stale.
2. **Sample for fit.** Check 50 entries against your profile and record the percentage that match. Set low and high a reasonable distance either side.
3. **Set the price range** from what comparable products charge and what your own conversations support, annualised.
4. **Defend the share.** Write one sentence explaining where those customers come from in the time frame you chose.
5. **Fill in the table** and calculate low, likely and high.
6. **Run the swing test** on fit, share and price, and circle the largest gap.
7. **Cross-check** against two or three visible competitors, then compare the likely figure with the revenue your business needs.

## Worked Example

*Hypothetical business; all numbers are illustrative.* Clutchline plans a phone-answering service for independent driving schools, whose instructors cannot pick up while teaching, at $80 a month, $960 a year. Its two founders need the service to reach $150,000 a year within three years.

The regional licensing register lists 2,400 schools. A hand sample of 50 suggests 55 percent are independents with two to fifteen instructors, the profile Clutchline suits.

| | Low | Likely | High |
| --- | --- | --- | --- |
| Fit % | 40 | 55 | 65 |
| Three-year share % | 3 | 6 | 10 |
| Annual price | $720 | $960 | $1,200 |
| Revenue | $20,736 | $76,032 | $187,200 |

Swing test, holding the other two at likely: fit moves revenue by about $34,600, price by about $38,000, and share by about $88,700. Share is the swing assumption, and it is also the weakest: the 6 percent came from a guess about outreach conversion.

Cross-check: the best-known competitor advertises "over 300 schools" nationally. Clutchline's high case, 156 schools in one region, would equal half of that base. The founders discard the high case.

The likely case covers about half of what they need. The decision is not to abandon the market but to change the plan: test outreach conversion on 100 schools before hiring anyone, and size two neighbouring regions the same way.

## Common Mistakes

- **Starting with an industry report.** Start with a list of names. Use the report only as a ceiling.
- **Counting everyone on the list.** Apply the fit filter, and estimate it from a sample rather than from hope.
- **Presenting one number.** A single figure hides which input is shaky. Always show the range.
- **Researching the easy assumption.** Price is pleasant to debate. Work on whichever input the swing test circled.
- **Treating competitor estimates as facts.** They are clues from public signals. Use them to challenge your share, not to prove it.

## Action Step

Pick the market you are considering. Find one obtainable list and write down its count. Fill in the three-column table with your best low, likely and high values for fit, share and price, calculate the three revenue figures, and run the swing test. Finish by writing one sentence: "The assumption I must test first is ___, and I will test it by ___."

## Quiz

### Q1. A founder says the pet-care industry is worth billions, so capturing half a percent would make a strong business. What is the most useful response?
- [ ] Ask for a more recent industry report so the total is accurate
- [ ] Suggest lowering the share to a tenth of a percent, which is conservative enough that nobody could call the plan optimistic
- [x] Ask which list of buyers the count comes from and where the customers for that share would come from
- [ ] Accept the figure, since half a percent is clearly achievable

**Why:** The problem is not the size of the percentage but that neither the buyer count nor the share can be checked. A bottom-up count from an obtainable list with a defended share can be.

### Q2. Your swing test shows revenue changes by $12,000 across the fit range, $15,000 across the price range and $70,000 across the share range. What do you do next?
- [x] Run a small test of your acquisition channel to narrow the share estimate
- [ ] Survey prospects about price, because price is easiest to change
- [ ] Buy a better list so the fit percentage is exact
- [ ] Average the three gaps and report the midpoint

**Why:** Share is the swing assumption, so reducing uncertainty there narrows the range far more than refining fit or price.

### Q3. Your likely case implies more customers in three years than the long-established market leader appears to have today. How should you read that?
- [ ] As proof the market is larger than the leader realises, and a reason to raise the high case as well as the likely one
- [ ] As a reason to raise your price assumption instead
- [ ] As irrelevant, because competitor numbers are unaudited
- [x] As a signal that your share assumption is probably too high and needs a defence or a cut

**Why:** Competitor estimates are rough, but a new entrant overtaking the leader in the likely case is an extraordinary claim. The cross-check exists to catch exactly that.
