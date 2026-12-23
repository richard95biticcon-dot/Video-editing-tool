---
id: "paid-search/themed-ad-groups-one-promise-test"
title: "Structure Ad Groups by Theme So Each Ad Answers the Search"
track: "paid-search"
module: 3
order: 1
level: "intermediate"
summary: "Use the one-promise test and a data-density check to decide when to split an ad group, when to merge two, and when a new campaign is justified."
objectives:
  - "Apply the one-promise test to decide whether the keywords in an ad group belong together"
  - "Weigh ad relevance against data volume before splitting or merging ad groups"
  - "Decide when a difference between keywords deserves a separate campaign rather than a separate ad group"
builds_on:
  - "Brad Geddes — Advanced Google AdWords: ad groups of closely related keywords served by one accurate ad"
  - "Established practice: consolidating account structure so automated bidding has enough conversion data"
tags: ["account-structure", "ad-groups", "ad-relevance", "automated-bidding", "google-ads"]
updated: "2026-12"
---

## The Core Idea

An ad group is a promise container: every keyword inside it triggers the same set of ads and usually lands on the same page. If the keywords want different things, the ad is wrong for some of them. If you split so finely that each group sees a trickle of traffic, neither you nor the bidding system can learn anything. Good structure is the tightest grouping that still gets enough data.

## The Baseline

In *Advanced Google AdWords*, Brad Geddes teaches that an ad group should contain keywords so closely related that one ad can describe all of them accurately. The ad group, not the keyword, is the unit that connects a search to a message. When a group mixes themes, the ad drifts toward something generic, click rate falls, and the searcher lands on a page that only half matches what they typed.

The practical instruction is to organize by theme: one product, service or problem per ad group, with ads written for that theme. Campaigns then group ad groups that share a budget, location and goal.

## The Upgrade

Geddes' principle was written when most advertisers set bids by hand on each keyword, and thin ad groups cost little. Now most accounts use automated bidding, which learns from conversions, and responsive search ads, which learn from impressions. Carried to an extreme by other practitioners, the tight-theme rule produced single-keyword ad groups: hundreds of tiny groups, each too small to learn from. Meanwhile close-variant matching means two near-identical keywords in separate groups often compete for the same searches anyway.

So you need two tests, not one.

### Test 1: the one-promise test (relevance)

Write a single headline for the ad group. Then read it against every keyword and ask: does this headline honestly answer this search? Honest means the searcher would find exactly what the headline says on the landing page.

- Every keyword passes: the group is tight enough.
- Some fail: those keywords need a different promise, so they are split candidates.

### Test 2: the data-density check (learning)

Before splitting, estimate what the new group would receive. A workable floor, as a rule of thumb rather than a platform rule: a new ad group should expect at least 100 impressions a week, and the campaign it sits in should be on track for roughly 30 conversions a month. Below that, ads rotate without reaching a conclusion and bid targets wobble.

### The split-or-merge rule

| One-promise test | Enough volume for its own group? | Do this |
| --- | --- | --- |
| Fails | Yes | Split into a new ad group with its own ad and page |
| Fails | No | Decide: is the keyword worth keeping? If yes, leave it in the current group for now; if no, pause it |
| Passes | n/a | Keep together |
| Two groups pass the same headline and use the same page | n/a | Merge them |

One more boundary: a new **campaign** is justified only by a different budget, location, bid target or goal. A different message is an ad group difference, never a campaign difference.

## How to Apply It

1. **Export one campaign's keywords** with ad group, impressions, clicks and conversions for the last 90 days.
2. **Write one headline per ad group** as if it were the only one allowed.
3. **Mark each keyword pass or fail** against its group's headline. Be strict about the landing page: a headline about repair fails a keyword about replacement.
4. **Cluster the failures** by the promise they need. Add up each cluster's weekly impressions.
5. **Apply the rule.** Clusters above the floor become ad groups. Clusters below it stay, or get paused if their search terms are poor.
6. **Look for merges.** Any two ad groups whose headlines you could swap without anyone noticing become one.
7. **Check the campaign level.** If a campaign will not reach a useful conversion count in a month, fold it into a sibling with the same goal and location.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tidewater Physio is a two-location physiotherapy clinic. Its account has one campaign with a single ad group called "Physio" holding 46 keywords, and a second campaign, built by a previous freelancer, with 31 single-keyword ad groups for sports injuries.

The owner writes the headline for the big group: "Physiotherapy Appointments This Week." Against it, "physiotherapist near me" passes. "Pelvic floor physio" fails: that searcher wants a specialist, and the clinic has a dedicated page for it. "Physio for sciatica" fails for the same reason. "Dry needling cost" fails because it asks a price question.

Clustering the failures gives:

- Pelvic health: 9 keywords, about 420 impressions a week. Split.
- Back pain and sciatica: 11 keywords, about 610 impressions a week. Split.
- Dry needling: 2 keywords, about 25 impressions a week. Too thin. The search terms are relevant, so they stay in the general group for now.

In the sports campaign, 31 groups share about 380 impressions a week between them, and 24 of them could carry the headline "Sports Injury Physio — Back to Training." Those merge into one group. Runner's knee and ACL rehab keep their own groups because they have distinct pages and enough searches.

Both campaigns target the same suburbs with the same booking goal, and the sports campaign records only 7 bookings a month, so it folds into the main campaign. The result is one campaign and five ad groups, each with an ad that names what the searcher asked for.

## Common Mistakes

- **Grouping by the product catalog instead of by what people search.** Structure around the promise the searcher needs, even when it cuts across your service menu.
- **Splitting because you can.** A group that passes the one-promise test gains nothing from being divided. Leave it whole.
- **Creating campaigns for themes.** That scatters budget and conversion data. Use a campaign only for a different budget, place, target or goal.
- **Judging tightness by keyword count.** Forty keywords that want one thing are fine; four that want different things are not.
- **Restructuring everything in one day.** Large changes can reset the bidding system's learning. Move one campaign at a time and compare equal periods.

## Action Step

Pick your highest-spend ad group. Write one headline for it, then mark each keyword P or F against that headline. Group the F keywords by the promise they need, add up weekly impressions for each cluster, and write "split", "stay" or "pause" next to each.

## Quiz

### Q1. An ad group holds "emergency plumber", "blocked drain repair" and "bathroom renovation quote". Your best single headline is "Fast Plumbing Repairs, Same Day." What does the one-promise test say?
- [ ] The group passes because all three are plumbing services
- [ ] All three keywords should become separate campaigns
- [x] The renovation keyword fails and is a split candidate, subject to a volume check
- [ ] The headline should be made more generic so all three pass

**Why:** A renovation quote is a different promise and page from a same-day repair. It fails the relevance test, and whether it gets its own group depends on its volume.

### Q2. A cluster of failing keywords would get about 15 impressions a week in its own ad group, and its search terms are relevant. What is the sensible move?
- [x] Leave the keywords in the existing group for now rather than create a group too thin to learn from
- [ ] Split anyway, because relevance always outranks volume
- [ ] Move them into a new campaign with a small budget
- [ ] Raise their bids so the new group reaches the floor

**Why:** The rule weighs relevance against data density. A group that small cannot test ads or inform bidding, so splitting only fragments the data.

### Q3. Two ad groups target "invoice software for freelancers" and "freelancer invoicing software" with identical ads and the same landing page. What should you do?
- [ ] Keep both so each keyword has its own quality signals
- [ ] Write different ads for each to justify the split
- [ ] Put them in separate campaigns to control budget
- [x] Merge them, because the same headline and page serve both

**Why:** They pass the same one-promise test and share a page, and close-variant matching already blurs them. Merging concentrates data without losing relevance.
