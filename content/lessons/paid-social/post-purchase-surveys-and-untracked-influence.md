---
id: "paid-social/post-purchase-surveys-and-untracked-influence"
title: "Ask the Customer: Post-Purchase Surveys That Reveal What Tracking Cannot See"
track: "paid-social"
module: 7
order: 4
level: "intermediate"
summary: "Write a one-question post-purchase survey whose answers you can trust, then set survey shares beside click shares to find the channels your tracking under- or over-credits."
objectives:
  - "Design a one-question attribution survey that avoids the wording and layout errors that make answers unusable"
  - "Compare survey shares with click-based shares to identify under-credited and over-credited channels"
  - "Account for recall error, recency bias and non-response when acting on survey results"
builds_on:
  - "Alexis Madrigal — the dark social essay: much sharing and influence happens where analytics cannot observe it"
  - "Established practice: asking buyers how they heard about you"
tags: ["post-purchase-survey", "dark-social", "attribution", "customer-research", "measurement"]
updated: "2026-12"
---

## The Core Idea

Click data records the last thing a buyer tapped. It says nothing about the video they watched without clicking, the friend who sent a link in a private chat, or the podcast they heard in the car. The buyer knows some of that, imperfectly, and will tell you if you ask one good question at the right moment. A survey does not replace tracking; it shows you where tracking is blind.

## The Baseline

In a 2012 essay, Alexis Madrigal gave the name dark social to web traffic that arrives with no referrer because the link travelled through private channels such as messaging apps and email. Analytics tools file those visits under direct, as if the person had typed the address. His point was that a large portion of how people pass things along had always been invisible to measurement, and that visible social networks were only the measurable part.

Shopkeepers have long handled the same gap by simply asking customers how they heard about the business. The online version is a short question shown after checkout.

Both ideas are sound. In practice, most such surveys produce data nobody can use: a vague question, a fixed list that favors the top option, and answers that are never put beside any other number.

## The Upgrade

### Four design rules

1. **Ask on the confirmation page.** The purchase is done, so the question cannot cost you a sale, and the buyer's memory is as fresh as it will get.
2. **Ask one question.** Each extra question lowers completion, and a low response rate makes every share less reliable.
3. **Shuffle the options.** People favor whatever appears first. Randomize the order for each respondent, keeping only the catch-all options fixed at the bottom.
4. **Decide which question you are asking.** "Where did you first hear about us?" and "What made you buy today?" have different answers and measure different things. The first finds channels that create demand; the second finds what closes it. Never blend them into "How did you find us?". Start with first-heard, because that is where click data is weakest.

```
Where did you first hear about us?
(options shown in random order)
- Instagram or Facebook
- TikTok
- YouTube
- A friend or family member
- Google or another search engine
- A podcast
- Other (please tell us)
- I don't remember
```

List only channels you are active in, plus word of mouth. Always offer "I don't remember"; without it, people guess.

### The comparison grid

Each month, put two shares side by side for every channel: its share of survey answers and its share of orders in your click-based analytics. Then divide.

```
Credit ratio = survey share / click-based share
```

| Credit ratio | Reading | What to do |
| --- | --- | --- |
| Above 1.5 | Under-credited by clicks: creates demand that converts elsewhere | Do not cut it on click-based CPA; confirm with a holdout test |
| 0.7 to 1.5 | The two views roughly agree | Keep using click data for this channel |
| Below 0.7 | Over-credited by clicks: collects demand created elsewhere | Do not scale it as if it were the source |

These bands are a working convention for sorting channels, not a statistical test.

### Known biases

- **Recall error.** People misremember, and name well-known platforms for things they saw somewhere else.
- **Recency.** The latest touch is easiest to recall, even when asked about the first.
- **Non-response.** Those who answer may differ from those who skip. Track response rate and distrust months where it drops.
- **Blended influence.** "A friend" often means a friend who forwarded your ad. Word of mouth and paid reach are not cleanly separable.

For these reasons, read survey shares as direction and rough size, and require a few hundred responses before comparing channels.

## How to Apply It

1. **Add the question** to your order confirmation page using your store's survey feature or a simple form, with shuffled options.
2. **Store each answer against the order** so you can later split by new versus returning customers. Analyze new customers only.
3. **After a month, tally survey shares**, excluding "I don't remember" from the base but reporting how large it was.
4. **Pull click-based order shares** for the same month and the same new customers.
5. **Build the grid**, calculate credit ratios, and mark each channel using the table.
6. **Read the free-text "Other" answers** and add any recurring source as its own option next month.
7. **Act cautiously:** a ratio is a reason to test a channel properly, not to move the whole budget.

## Worked Example

*Hypothetical business; numbers are illustrative.* Pedalwise sells children's balance bikes online. In one month it has 640 new-customer orders and 400 survey responses; 32 chose "I don't remember", leaving 368.

| Channel | Survey share | Click-based share | Credit ratio |
| --- | --- | --- | --- |
| Instagram or Facebook | 36% | 20% | 1.8 |
| TikTok | 18% | 4% | 4.5 |
| Friend or family | 24% | not visible | — |
| Search engine | 14% | 41% | 0.3 |
| Podcast | 8% | not visible | — |
| Direct | not an option | 27% | — |
| Email | not an option | 8% | — |

TikTok looked like the account's weakest channel on click-based CPA and was about to be paused. The grid suggests buyers discover the bikes there and then search for the brand later, which is why search looks so strong. Friend and podcast answers also help explain the large direct share.

The owner keeps TikTok running, stops crediting brand search with creating demand, and plans a four-week TikTok pause to see whether search and direct orders fall. The survey produced the hypothesis; the pause will test it.

## Common Mistakes

- **Asking before the purchase.** A question in the checkout adds friction. Ask after the order is confirmed.
- **Showing options in a fixed order.** The first option collects extra answers. Randomize.
- **Listing "Social media" as one option.** You cannot act on it. Name each platform separately.
- **Reallocating budget from a single month of answers.** Treat the grid as a pointer to what needs testing.
- **Including returning customers.** They first heard of you long ago and remember poorly. Filter to first orders.

## Action Step

Write your one survey question and its option list now, using the template above and only the channels you are active in. Add it to your confirmation page with shuffled options, or send the wording to whoever manages the store today, and put a date in your calendar one month out labelled "build credit ratio grid".

## Quiz

### Q1. Your survey says 30 percent of new customers first heard of you on a video platform, while click analytics credit it with 5 percent of orders. What is the sound next step?
- [ ] Move most of the budget to that platform now, since a gap this wide cannot come from faulty recall
- [x] Treat it as likely under-credited, keep it running, and plan a holdout or pause test
- [ ] Ignore the survey, because click data is objective
- [ ] Remove the platform from the survey options, since the numbers conflict

**Why:** A credit ratio of 6 is a strong hint that clicks miss this channel's influence, but survey answers carry recall bias, so the right move is to test rather than to reallocate on the ratio alone.

### Q2. Which survey setup will produce the most usable answers?
- [ ] Five questions in the checkout, with options in alphabetical order
- [ ] A free-text box emailed two weeks after delivery, so buyers have had time to reflect on what influenced them
- [ ] "How did you find us?" on the confirmation page, with "Social media" as one option in a fixed list
- [x] "Where did you first hear about us?" on the confirmation page, with named platforms in shuffled order

**Why:** Timing after purchase, a single unambiguous question, specific options and randomized order each remove a known source of bad data.

### Q3. Search shows a credit ratio of 0.3 in your grid. How should you read that?
- [x] Search closes many orders that were first prompted elsewhere, so clicks overstate its role in creating demand
- [ ] Search advertising is losing money and should be switched off
- [ ] The survey is broken, because search has the most tracked orders
- [ ] Customers are lying about where they heard of you

**Why:** A low ratio means few buyers name search as where they first heard of you even though many orders arrive through it. Search is closing demand, which is useful, but it is not the origin.
