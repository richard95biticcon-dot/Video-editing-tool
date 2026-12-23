---
id: "ecommerce/post-purchase-flow-first-order-to-second"
title: "The Post-Purchase Flow: Turn a First Order Into a Second One"
track: "ecommerce"
module: 5
order: 4
level: "intermediate"
summary: "Replace a fixed-day post-purchase schedule with messages triggered by delivery and product use, hold all selling until the product has had time to work, and track second-order rate by first product."
objectives:
  - "Map post-purchase messages to five order events instead of days since checkout"
  - "Apply the no-selling rule to place the review request and next-product suggestion correctly"
  - "Measure second-order rate within a fixed window, split by the first product bought"
builds_on:
  - "Joey Coleman — Never Lose a Customer Again: the first 100 days and the phases a new customer moves through, including affirming the purchase to counter buyer's remorse"
tags: ["post-purchase", "email-flows", "retention", "second-order", "customer-experience"]
updated: "2026-12"
---

## The Core Idea

The customer's clock starts when the box arrives, not when they pay. A post-purchase flow scheduled in days from checkout asks for reviews of products still in a van and pitches a second item before the first has been used. Tie each message to what has actually happened to the order, and the same emails start earning second orders.

## The Baseline

In *Never Lose a Customer Again*, Joey Coleman argues that businesses pour effort into winning a customer and then go quiet at the moment the customer is most uncertain. He holds that the first 100 days largely decide whether the relationship lasts, and he describes eight phases a customer passes through: assess, admit, affirm, activate, acclimate, accomplish, adopt and advocate.

Two phases matter most here. **Affirm** covers the period just after buying, when doubt sets in and the business should reassure the customer that they chose well. **Accomplish** is the point where the customer gets the result they bought the product for. In Coleman's sequence, advocacy (the phase in which customers refer others) comes last, after the customer has reached that point. A business that asks for referrals or further purchases sooner is asking for a reward it has not yet earned.

## The Upgrade

Coleman's model spans every kind of business and counts in days. A store has something more precise available: order events. Rebuild the phases on those.

### The five-event timeline

| Event | Trigger | Message job | Sell? |
| --- | --- | --- | --- |
| Order confirmed | Checkout | Affirm the choice; say exactly what happens next and when | No |
| Shipped | Carrier scan | Tracking, expected date, one thing to prepare | No |
| Delivered | Delivery scan | How to get a good first use; where to get help fast | No |
| First use | Delivered plus setup time | Check in; invite a reply if anything is off | No |
| Results expected | Delivered plus the product's results window | Ask for the review; suggest the logical next product | Yes |

### One rule

**No selling until the product has arrived and had time to work.** That means no cross-sell block in the shipping email and no "you might also like" before the results window. Order and shipping messages get read closely because people want the information. Spending that attention on a pitch feels like a bait, and in some countries transactional messages are legally limited in the marketing they may carry, so check local rules.

### Set the results window per product

The window is how long a normal customer needs to judge the product. A phone case needs a day. A mattress topper needs a couple of weeks. A fertilizer needs a growth cycle. Write the window down for each top product, or for each category if the catalog is long. The review request and the next-product suggestion both wait for it.

The suggestion itself should be the product that first-order buyers of *this* item most often buy second, taken from your order history, not a generic bestseller grid.

### Handle delivery exceptions

If the delivered scan does not arrive by the expected date plus a margin, the flow stops and a different message goes out: an apology, the current status and a direct line to help. Never let "how are you enjoying it?" reach someone whose parcel is lost.

### The metric

**Second-order rate within a fixed window**: of customers whose first order fell in a given month, the share who placed a second order within a set number of days. Choose the window from your normal repurchase gap, such as 60 or 90 days, and keep it fixed so cohorts compare. Split it by first product bought. The split shows which products create repeat customers and which flows need work.

## How to Apply It

1. **Check your triggers.** Confirm your store or shipping app passes shipped and delivered events to your email platform. If delivered is unavailable, use shipped plus your typical transit time and add a buffer.
2. **Set the setup time and results window** for your top five first-order products.
3. **Write the five messages** for your leading product first. Give each one job.
4. **Strip sales content** from messages one to four.
5. **Pull the "bought second" list** for that product and use the top item in message five.
6. **Add the exception branch** for late or failed delivery.
7. **Record the baseline** second-order rate by first product for the last three complete cohorts.

## Worked Example

*Hypothetical business; numbers are illustrative.* Emberline Cookware sells cast-iron pans. Its current flow sends a review request five days after checkout and a 10 percent "come back" code on day ten. Standard delivery takes four to seven days, so many customers are asked to review a skillet they have not unboxed. Reviews are thin and several say only "arrived fine."

The rebuilt flow for the 26 cm skillet, the most common first purchase:

- **Order confirmed:** a note that cast iron improves with use, and the dispatch day.
- **Shipped:** tracking, plus "have a neutral oil and a paper towel ready."
- **Delivered:** a three-step first-cook guide and what a normal new surface looks like, so a patchy sheen does not read as a defect.
- **First use (delivered plus 4 days):** "How did the first cook go?" with replies routed to a person, and a short fix for food sticking.
- **Results expected (delivered plus 21 days):** a review request asking what they cook in it most, followed two days later by the item skillet buyers most often add next, a fitted lid at $29.

The owner fixes a 90-day window. Baseline second-order rate for skillet-first customers over the previous three cohorts averaged 11 percent; for customers whose first purchase was a griddle, 6 percent. That gap alone is useful: the skillet is the better entry product, and the griddle needs its own first-use guidance before any redesign of offers.

Over the following cohorts the owner watches three things together: second-order rate for skillet-first buyers, review count and detail, and "is this normal?" support tickets, which the delivered message was written to prevent.

## Common Mistakes

- **Counting from checkout.** Delivery times vary by region and carrier. Trigger on the delivered event.
- **Cross-selling in the shipping email.** It trades trust for a few clicks. Hold it until the results window.
- **One window for every product.** A candle and a water filter are judged on different timescales. Set windows per product or category.
- **Asking for a review and a purchase in one email.** Two requests compete for the same attention. Separate them by a couple of days.
- **Reporting a blended repeat rate.** A blend hides the product that brings in one-time buyers. Split by first product.

## Action Step

For your best-selling first-order product, write a five-row table: event, trigger, days of delay, message job in six words. Fill in the results window from your own judgment of when a customer can fairly assess the product, and mark where your current flow sells too early.

## Quiz

### Q1. A store sells a houseplant feed that takes about four weeks to show new growth. When should the review request go out?
- [ ] Three days after checkout, while excitement is high
- [ ] On the delivered event, with the usage guide
- [x] Around four weeks after delivery, when results can be judged
- [ ] With the shipping notification

**Why:** The results window for this product is roughly a growth cycle. A review asked for earlier can only describe the packaging.

### Q2. The delivered scan for an order is three days overdue. What should the flow do?
- [x] Halt the normal sequence and send a status and help message
- [ ] Send the first-use check-in on schedule
- [ ] Skip ahead to the next-product suggestion
- [ ] Wait silently until the scan arrives

**Why:** The exception branch exists so a customer with a missing parcel hears an acknowledgement and a route to help, not a cheerful usage question.

### Q3. Your 90-day second-order rate is 14 percent for customers who first bought Product A and 4 percent for Product B. What is the most useful conclusion?
- [ ] The flow is working and needs no changes
- [ ] Product B should receive a bigger discount in its flow
- [ ] The window should be shortened to 30 days
- [x] Product A is the stronger entry product, and Product B's post-purchase experience needs investigating

**Why:** Splitting by first product reveals which items create repeat buyers. The gap is a prompt to promote A as the entry point and find out why B buyers do not return, before reaching for incentives.
