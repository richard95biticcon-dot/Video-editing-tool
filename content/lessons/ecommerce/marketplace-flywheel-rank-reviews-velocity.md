---
id: "ecommerce/marketplace-flywheel-rank-reviews-velocity"
title: "The Marketplace Flywheel: How Sales Velocity, Rank and Reviews Feed Each Other"
track: "ecommerce"
module: 7
order: 3
level: "advanced"
summary: "Plan a four-phase marketplace launch with a spending cap, an inventory gate and one health metric, so paid visibility builds organic rank instead of becoming a permanent cost."
objectives:
  - "Describe the single-listing loop that links sales velocity, search rank, reviews and conversion"
  - "Build a phased launch plan with a loss budget, review sources that stay inside platform rules, and an inventory gate"
  - "Track organic share of units and ad spend per unit to decide when to taper ads and when the loop has stalled"
builds_on:
  - "Jeff Bezos — the Amazon flywheel, as described by Brad Stone in The Everything Store"
  - "Jim Collins — Good to Great: the flywheel effect"
tags: ["marketplaces", "product-launch", "organic-rank", "reviews", "advertising", "inventory"]
updated: "2026-12"
---

## The Core Idea

Ads on a marketplace can do two very different things. They can rent sales, which stop when the spend stops, or they can start a loop in which each sale makes the next one cheaper. Which one you get depends on whether you planned for the loop, funded it for long enough, and kept the product in stock while it turned.

## The Baseline

Jim Collins used the image of a flywheel in *Good to Great*: a heavy wheel that takes great effort to start and then keeps turning as each push adds to its momentum. Brad Stone's *The Everything Store* recounts how Jeff Bezos and his team applied the idea to Amazon as a loop: lower prices bring more customer visits, more visits attract more third-party sellers, more sellers widen selection and spread fixed costs, and the efficiency funds lower prices again.

The lesson usually drawn from it is strategic. Find the reinforcing loop in your business and put your effort into the part that speeds up the rest.

## The Upgrade

That is a loop for a whole company. A seller needs the version that runs on one listing.

```text
sales velocity for a search term
   -> better rank for that term
      -> more unpaid visibility
         -> more sales and more reviews
            -> higher conversion
               -> more sales velocity
```

Marketplaces do not publish their ranking formulas, and they change them. The durable observation is that listings which sell and convert well for a term tend to be shown higher for it. A new listing has no sales, no rank and no reviews, so the wheel is at rest. Ads are the first push. The upgrade is a plan for that push with three controls the general idea lacks.

### Control 1: a phased plan with a loss budget

| Phase | Goal | Ads | Move on when |
| --- | --- | --- | --- |
| 0. Ready | Listing passes its audit; stock is in place | None | Inventory gate below is met |
| 1. Seed | First sales and first reviews | Narrow: a few exact, highly relevant terms | Reviews reach a credible count for the category and conversion is stable |
| 2. Build | Rank on main terms | Wider terms, as long as conversion holds | Organic share has risen for three weeks running |
| 3. Taper | Keep rank with less spend | Reduce bids term by term | Total units hold after each cut |

Before Phase 1, write down the **loss budget**: the total you will spend above break-even to start the wheel, and the date you stop if the health metric has not moved.

### Control 2: reviews only from sanctioned sources

Reviews come from real buyers through the routes the platform provides: its own early-reviewer or sampling program if one exists, and its standard review-request feature. Never pay for reviews, offer refunds or gifts in exchange for them, ask only happy customers, or use friends and family. These break marketplace rules, mislead shoppers, and can get the listing or account removed.

### Control 3: the inventory gate

A stock-out stops sales velocity, and rank earned with ad money decays while you wait for the next shipment. So:

- **Do not start Phase 1** unless stock on hand covers forecast sales for your supplier lead time plus a buffer.
- **Throttle ads** the moment weeks of cover fall below lead time.

### The health metric

Each week record two numbers:

```text
Organic share = (total units - ad-attributed units) / total units
Ad spend per unit = total ad spend / total units (all units, not only ad units)
```

A working flywheel shows organic share rising while ad spend per unit falls. If total units grow but organic share stays flat, you are renting sales.

## How to Apply It

1. **Run the listing audit first.** Sending paid traffic to a listing that does not convert pushes the wheel with the brake on.
2. **Set the inventory gate** from lead time and forecast weekly units, and place the order before launch.
3. **Write the loss budget and stop date.**
4. **Start Phase 1** on a handful of exact terms where your product is an obvious match, and enroll in the platform's review program if it has one.
5. **Log the two health numbers weekly** in a simple sheet alongside review count and conversion rate.
6. **Widen in Phase 2** only while conversion holds; a falling rate means the new terms are a poor match.
7. **Taper one term at a time** in Phase 3. If total units drop after a cut, restore the bid; the rank on that term was not yet self-supporting.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northfell Gear launches a rechargeable headlamp at $36 with a contribution margin of $11 per unit before ads. Supplier lead time is six weeks. Forecast is 60 units a week, so the gate is nine weeks of cover: 540 units in stock before any ads run. The loss budget is $3,000, with a stop date at week 12.

| Week | Total units | Ad units | Organic share | Ad spend | Ad spend per unit |
| --- | --- | --- | --- | --- | --- |
| 2 | 30 | 27 | 10% | $540 | $18.00 |
| 6 | 70 | 42 | 40% | $700 | $10.00 |
| 10 | 110 | 44 | 60% | $660 | $6.00 |
| 14 | 120 | 30 | 75% | $420 | $3.50 |

In week 2 every unit loses money: $18 of ads against $11 of margin. That is the planned push. By week 10 ad spend per unit is below margin and organic share has climbed for a month, so Northfell begins the taper. Cutting bids on two terms in week 12 leaves total units steady; cutting a third drops units by a fifth, so that bid is restored.

In week 9, stock cover fell to five weeks, below lead time. Northfell trimmed ad budgets for a fortnight until a shipment landed, accepting slower growth to avoid an empty shelf.

## Common Mistakes

- **Reading ad-attributed return alone.** It can look fine while organic share sits still. Track organic share and spend per total unit.
- **Launching with thin stock.** Selling out in week four wastes the spend that earned the rank. Meet the gate first.
- **Going broad on day one.** Wide terms bring poorly matched clicks and weak conversion. Start narrow, widen as conversion holds.
- **Buying or trading for reviews.** It is against the rules and dishonest. Use only platform-sanctioned programs and neutral requests.
- **No stop date.** Without one, a launch that is not working becomes a standing loss. Decide the limit before you start.

## Action Step

For one product you plan to launch or relaunch, write four lines: supplier lead time and the stock needed to meet the inventory gate, the loss budget, the stop date, and the three exact search terms you would use in Phase 1.

## Quiz

### Q1. After ten weeks, total units have tripled, ad-attributed sales look profitable, but organic share has stayed at 15%. What does this indicate?
- [ ] The flywheel is working and ads should be scaled
- [ ] The product needs a lower price
- [ ] Reviews are being suppressed
- [x] Ads are renting sales without building rank, so the terms, listing or conversion need review

**Why:** A working loop shows organic share rising; flat organic share with growing volume means sales depend on continued spend.

### Q2. Your launch is going well, but stock cover has dropped to four weeks and the supplier needs six. What should you do?
- [x] Reduce ad spend to slow sales until new stock is confirmed
- [ ] Increase ads to lock in rank before the stock-out
- [ ] Raise the review request frequency
- [ ] Pause the listing until the shipment arrives

**Why:** A stock-out halts velocity and lets rank decay, so slowing the rate of sale to stay in stock protects what the spend has built.

### Q3. Which way of getting early reviews fits the launch plan?
- [ ] A partial refund for buyers who post a five-star review
- [ ] Asking friends to buy and review the product
- [x] Enrolling in the marketplace's own review program and using its standard review request
- [ ] Emailing only customers who gave positive feedback

**Why:** Only platform-sanctioned, unbiased routes are allowed; incentives, selective asking and reviews from connected people break the rules and mislead shoppers.
