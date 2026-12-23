---
id: "paid-social/broad-targeting-beats-interest-stacks"
title: "Go Broad: Why Fewer Targeting Rules Usually Beat Clever Interest Stacks"
track: "paid-social"
module: 3
order: 1
level: "intermediate"
summary: "Use three conditions to decide whether broad targeting suits your account, then run a like-for-like test against your interest stack that budget and creative cannot rig."
objectives:
  - "Explain why conversion data and creative now do the sorting that interest lists used to do"
  - "Check the three conditions under which broad targeting tends to underperform"
  - "Design a broad-versus-narrow test with equal budget, identical ads and a verdict written in advance"
builds_on:
  - "Byron Sharp — How Brands Grow: growth comes mainly from reaching many light and non-buyers across the category"
tags: ["broad-targeting", "audiences", "interest-targeting", "test-design", "delivery-system"]
updated: "2026-12"
---

## The Core Idea

Every targeting rule you add removes people from the auction before the delivery system has had a chance to judge them. On most accounts with working conversion tracking, the system's guess about who will buy tends to be better than your guess about which interests buyers hold. So the default is broad, and narrowing is the thing that needs a reason.

## The Baseline

In *How Brands Grow*, Byron Sharp argues from buying data that brands grow mostly by gaining more buyers, and that most of those buyers are light: people who purchase the category occasionally and think about your brand rarely. Heavy, loyal buyers matter, but there are not enough of them to grow on. His conclusion for media is to reach as many category buyers as you can, continuously, instead of concentrating money on a narrow segment you have decided is ideal.

## The Upgrade

Sharp's argument was built mainly with mass-reach media in mind, where reach was bought by the channel. Paid social adds a mechanism he did not have: a delivery system that predicts, impression by impression, who is likely to take the action you optimize for. That changes the argument in two ways.

**The sorting has moved.** Interest lists are a coarse label applied by the platform. Your conversion events and the content of your ad are finer signals: the system learns from who buys, and from who stops to watch. A broad audience is therefore not untargeted. It is targeted by evidence instead of by your assumptions, and it lets the system find the light buyers no interest list describes.

**But the mechanism has preconditions.** Broad works because the system can learn. Where it cannot, Sharp's reach logic does not rescue you. Check three conditions before going broad:

| Condition | Question to ask | If the answer is no |
| --- | --- | --- |
| Conversion history | Does the campaign record enough optimization events each week for the platform to leave its learning phase? | Stay narrower, or optimize for an earlier event, until volume builds |
| Buyer pool | Could a meaningful share of adults in the targeted country plausibly buy this? | With a tiny or strictly defined pool (a licensed profession, owners of one machine), use lists, job-based options or a platform built for that data |
| Geography | Can you serve everyone in the area you would target? | Keep the location limit; go broad *inside* it |

Note what is not on the list: "my product is premium" or "my buyers are a particular type". Those are creative problems, covered in *Creative Is the Targeting: Plan an Ad Portfolio That Finds Each Buyer Segment*.

**The fair test.** Most broad-versus-interest comparisons are decided by something other than targeting. Remove the other causes:

```
BROAD VS NARROW TEST CARD
Ads:        the same 3-4 ads in both, same posts, same copy
Event:      same optimization event and attribution setting
Budget:     equal, set per ad set (not shared at campaign level)
Start:      same day; no edits to either until the end date
Length:     until each side has spent at least 10x target CPA
            (and at least two full weeks)
Metric:     cost per purchase from your backend, not only the dashboard
Verdict:    written before launch, e.g. "switch to broad unless
            its CPA is more than 15% worse"
```

If the platform offers a built-in split test that divides the audience so no person sees both sides, use it; otherwise the two ad sets overlap and bid for some of the same people, which blurs the result.

## How to Apply It

1. **Run the three-condition check** on the campaign you want to change. Any "no" means you fix that first or keep the restriction.
2. **List your current rules** (interests, behaviours, lookalikes, age bands) and mark which are legal or delivery necessities. Those stay on both sides of the test.
3. **Fill in the test card**, including the verdict sentence. When results are close, broad wins the tie: it has more room to scale.
4. **Launch both ad sets together** with equal ad-set budgets and identical ads.
5. **Do not touch either side** until the spend and time minimums are met.
6. **Read the result from backend orders**, then also compare the share of new customers on each side. Apply the verdict you wrote.
7. **Retest when conditions change**: a new country, a new product, or a large shift in creative.

## Worked Example

*Hypothetical business; numbers are illustrative.* Pawstead sells a monthly box of natural dog chews across the UK for 24 pounds. Its one prospecting ad set stacks eleven interests: dog breeds, pet retailers, raw-feeding pages. Target CPA is 20 pounds; recent CPA is 23.

The condition check: the campaign records about 70 purchases a week, so history is fine. Dog owners are a large share of households, so the pool is wide. Pawstead ships nationwide. Three yeses.

The founder writes the card: four existing ads, purchase optimization, 115 pounds a day per ad set (the usual 230 split in two), three weeks, verdict "move to broad unless its CPA is more than 15 percent worse". The only rules kept on both sides are UK and adults.

After three weeks each side has spent 2,415 pounds. Interest stack: 109 backend orders, CPA 22.16. Broad: 117 orders, CPA 20.64. The gap is modest and could partly be chance, which is exactly why the verdict was written first: broad was not more than 15 percent worse, so it wins. The secondary check is the more interesting one. In the broad ad set, 82 percent of orders came from first-time customers, against 71 percent in the stack, which had kept finding people who already followed pet brands.

Pawstead moves prospecting to broad and schedules a retest for when it launches a cat range.

## Common Mistakes

- **Giving broad a bigger budget or newer ads.** Then you tested budget or creative. Hold both equal.
- **Calling a winner in four days.** Early results swing widely. Use the spend and time minimums.
- **Going broad with generic ads.** Without a clear signal in the creative, the system has little to sort on. Make the ad say who it is for.
- **Going broad on a brand-new account and concluding it fails.** That is the first condition, not a verdict on broad. Build conversion history, then test again.

## Action Step

Open your main prospecting ad set and copy every targeting rule into a list. Beside each, write "necessity" or "guess". Then answer the three condition questions in one line each and fill in the test card, including the verdict sentence. You now have a test you can launch at your next planned edit window.

## Quiz

### Q1. A firm sells calibration software used only by licensed aircraft maintenance engineers, a few thousand people nationally. Should it move its ads to fully broad targeting?
- [ ] Yes, because broad always lets the system find buyers more cheaply
- [x] No, because the buyer pool is tiny and strictly defined
- [ ] Yes, as long as the ads are short-form video
- [ ] No, because broad targeting only works for products under a certain price

**Why:** The buyer-pool condition fails. With so few possible buyers, the system would spend most of its learning on people who can never purchase, so lists or job-based options are justified.

### Q2. In a test, the broad ad set gets 100 a day and three new ads, while the interest ad set keeps 40 a day and the old ads. Broad wins. What can you conclude?
- [ ] Broad targeting is better for this account
- [ ] Interest targeting is obsolete on this platform
- [ ] The new ads are better than the old ads
- [x] Nothing about targeting, because budget and creative differed as well

**Why:** Three things changed at once, so the result cannot be assigned to any one of them. A fair test holds ads and budget equal.

### Q3. Your fair test ends with broad at a CPA 4 percent worse than the interest stack, well inside the tolerance you wrote down. What do you do?
- [x] Move to broad, as the pre-written verdict says
- [ ] Keep the stack, since it technically won
- [ ] Extend the test until one side clearly wins
- [ ] Run both permanently at half budget each

**Why:** A small gap is within noise, and the verdict was set in advance to prevent arguing with the result. Broad also leaves more room to scale with fewer rules to maintain.
