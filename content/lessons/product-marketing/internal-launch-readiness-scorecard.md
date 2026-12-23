---
id: "product-marketing/internal-launch-readiness-scorecard"
title: "Internal Launch Before External Launch: The Readiness Scorecard That Prevents Launch-Day Chaos"
track: "product-marketing"
module: 3
order: 3
level: "intermediate"
summary: "Run a red-amber-green readiness review with a named owner and a pass-or-fail test per function, and use it to decide whether to announce, ship quietly or move the date."
objectives:
  - "Build a readiness scorecard with one owner and one observable test for each customer-facing function"
  - "Separate the decision to release a product from the decision to announce it"
  - "Run a go or no-go review and apply a clear rule when any function is red"
builds_on:
  - "Established launch practice: the launch plan with a readiness review before the announcement"
  - "Established software delivery practice: separating the release of code from the launch announcement"
tags: ["launch-readiness", "internal-launch", "go-no-go", "sales-enablement", "support-readiness"]
updated: "2026-12"
---

## The Core Idea

A customer's first experience of your launch is rarely the announcement. It is the reply from a support agent, the answer from a salesperson or the invoice that follows. If those people learn about the release at the same time as the public, the announcement creates demand your company cannot yet serve. Readiness has to be tested, not assumed, and the announcement should wait for it.

## The Baseline

Two established practices sit underneath this lesson, neither with a single author.

The first is the **readiness review**. Any serious launch plan includes a checkpoint where each team confirms it is prepared: sales has been briefed, support has documentation, the website is updated. It is usually a meeting a few days before launch where a checklist is read out.

The second comes from software delivery: **release and launch are different events**. Modern teams can put working code into production without showing it to everyone, using techniques such as feature flags and staged rollouts. The code being live (release) and the market being told (launch) no longer have to happen on the same day.

Both are sound. In practice the first is weak because *briefed* is self-reported: a team that sat through a 30-minute session ticks the box. And the second is usually treated as an engineering convenience rather than a marketing decision.

## The Upgrade

Replace the checklist of activities with a scorecard of **tests**, and use the release-launch gap as the safety valve.

### The scorecard

Each function has one named owner (a person, not a team) and one or two tests an outsider could observe.

| Function | Test | Green | Amber | Red |
| --- | --- | --- | --- | --- |
| Support | Three agents each answer the ten most likely customer questions, unaided | 9-10 correct on average | 7-8, gaps have a fix and a date | 6 or fewer |
| Sales | Three sellers explain in two minutes who it is for, who it is **not** for, and what it costs | All three pass | One fails; retest booked | Two or more fail |
| Customer success | Affected accounts are listed, with a note on who is contacted, when and by whom | List complete | List complete, outreach not scheduled | No list |
| Billing and operations | A test order runs from purchase to a correct invoice | Passes | Passes with a manual step that has an owner | Fails |
| Product and docs | Help article is live and matches the shipped behavior | Yes | Live, with minor screenshots outdated | Missing or wrong |
| Marketing | Every public claim traces to something that works today | All trace | One claim under review | A claim describes unshipped behavior |

The *not for* test matters more than it looks. A seller who cannot say who should not buy will sell it to them, and support inherits the result.

Write the ten questions yourself, from beta feedback, sales objections and the awkward ones: what it costs, what breaks, what happens to existing data.

### The decision rule

```text
All green                  -> announce on the planned date.
Any amber, no red          -> announce only if each amber has a named
                              owner and a fix date before launch day.
Any red                    -> do not announce. Choose one:
                              a) move the announcement date, or
                              b) release quietly to a limited group
                                 and announce when red turns green.
Never                      -> announce on red and "fix it live".
```

Option (b) is what the release-launch separation buys you. If the product is ready and the organization is not, ship it without fanfare to beta customers or a small share of accounts. Engineering keeps its date, real usage starts producing questions for the support test, and the announcement happens once the company can stand behind it.

Run the review twice: a dry run ten working days before the planned announcement, when a red can still be fixed, and the final go or no-go three working days before.

## How to Apply It

1. **Name one owner per function** at launch kickoff and agree the tests with them then, not the week before.
2. **Write the ten customer questions and the three-part sales test.** Share them openly; this is an open-book exam on purpose.
3. **Run the internal launch** two to three weeks ahead: a briefing, a one-page summary, a recorded demo and a place to ask questions.
4. **Run the dry-run review.** Spot-check people who did not help build the material. Record a color and one line of evidence per row.
5. **Fix ambers and reds**, then run the final review with the person who has authority to move the date in the room.
6. **Apply the decision rule** and publish the outcome, including which rows were amber and who owns them.

## Worked Example

*Hypothetical business; numbers are illustrative.* Harborline sells shipment-tracking software to 300 freight forwarders. It plans to announce automated customs-document checking on the 14th, at a usage-based price of $2 per document.

At the dry run on the 1st:

- **Support: red.** Three agents average 5 of 10. None can say what happens when the checker flags a document wrongly, or how a customer disputes a charge.
- **Sales: amber.** Two of three sellers pass. The third pitches it to forwarders who handle only domestic freight, for whom it does nothing.
- **Billing: red.** The test invoice charges per shipment instead of per document.
- **Success, docs, marketing: green.**

The marketer does not argue for the 14th. Engineering releases the feature on schedule to the 12 beta customers with billing switched off. Support gets a decision tree for disputed flags and retakes the test, scoring 9. Billing fixes the unit and passes on the 12th. The third seller is retested with a one-line disqualifier: *domestic-only forwarders are not a fit.*

The final review on the 18th is all green, and the announcement goes out on the 21st. A one-week slip that no customer notices replaces a launch week of wrong invoices.

## Common Mistakes

- **Scoring attendance.** Being present at a training is not readiness. Score what people can do.
- **Self-assessment.** A team rating itself tends to pick green. Have someone outside the function run the test.
- **Holding the review the day before.** There is no time left to act on a red, so it gets relabelled amber.
- **Treating a moved date as failure.** Customers rarely know your internal date. They do remember a launch that broke.

## Action Step

For your next launch, write the ten questions a customer is most likely to ask support in the first week, including at least two about price and two about what can go wrong. Send them to one support agent and ask for answers without looking anything up. The score is your current support color.

## Quiz

### Q1. Three days before a planned announcement, every function is green except billing, where the test invoice is wrong. The product itself works. What does the decision rule say?
- [ ] Announce on time and correct invoices manually afterwards
- [ ] Cancel the release entirely until next quarter
- [ ] Mark billing amber, since the product works
- [x] Hold the announcement; either move the date or release quietly to a limited group until billing passes

**Why:** A red blocks the announcement, not necessarily the release. Shipping quietly keeps progress moving while the public promise waits for the organization.

### Q2. Which of these is the strongest evidence that sales is ready?
- [ ] Every seller attended the launch training and received the deck
- [x] Three sellers chosen by someone else each explained who it is for, who it is not for and the price
- [ ] The sales leader confirms the team feels confident
- [ ] The pitch deck has been uploaded to the shared drive

**Why:** Readiness is an observed ability, tested on a sample the team did not hand-pick. Attendance, confidence and file uploads are activity.

### Q3. Why does the sales test require sellers to say who the release is not for?
- [x] Sellers who cannot exclude poor-fit buyers will sell to them, creating refunds and support load
- [ ] It makes the pitch sound more modest to buyers
- [ ] Legal teams generally require a disclaimer in every pitch
- [ ] It shortens the pitch to fit a two-minute limit

**Why:** A clear not-for segment protects customers from a bad purchase and protects support and success from the fallout of mis-selling.
