---
id: "conversion-optimization/best-practices-are-hypotheses-context-check"
title: "Best Practices Are Hypotheses: A Context Check Before You Copy Someone Else's Winning Test"
track: "conversion-optimization"
module: 1
order: 5
level: "beginner"
summary: "Run any borrowed tactic through a four-question context check and sort it into implement, test first or park, instead of copying it on faith."
objectives:
  - "Separate usability conventions, which transfer between sites, from persuasion tactics, which depend on context"
  - "Score a borrowed tactic on intent, device mix, price and risk, and brand familiarity"
  - "Decide whether a tactic should be implemented, tested first or parked as a low-priority idea"
builds_on:
  - "Peep Laja (CXL) — conversion optimization as a research process; best practices and other sites' test wins as starting points, not answers"
tags: ["best-practices", "case-studies", "context", "prioritization", "conversion-research"]
updated: "2026-12"
---

## The Core Idea

A test result is a fact about one audience, on one site, at one time. When you read that a change lifted someone's conversions, you have learned what happened to their visitors, not what will happen to yours. Borrowed tactics are worth collecting, but each one arrives as a question to answer, not an instruction to follow.

## The Baseline

Peep Laja, founder of CXL, has argued for years that conversion optimization is a research process and not a list of tricks. In his view the work starts with finding out what is actually stopping your own visitors, through analytics, user feedback and observation, and only then moves to changes and tests.

From that position he is critical of two popular shortcuts. One is the best-practice list: remove the navigation, shorten the form, add a guarantee badge. The other is the case study showing another company's winning test. His point is not that these are worthless. They are reasonable places to start when you know nothing. But results depend on who the visitors are, what they want and what they already believe, so the same change can help one site, do nothing on a second and hurt a third. Copying skips the step that makes optimization work.

## The Upgrade

"It depends on context" is true and leaves you with nothing to do on a Monday morning. What you need is a way to say **which** context, and a rule for what follows. A sorting step and a four-question check provide both.

### First, sort the tactic into one of two kinds

**Usability conventions** make a page easier to operate: readable text, buttons that look like buttons, form errors that say what to fix, tap targets large enough for a thumb. These rest on how people see, read and use devices, which varies little between audiences. They transfer reliably. If your page breaks one, fix it without a test. (A test here means a split test, often called an A/B test: the old and new versions are shown to separate groups of visitors over the same period and the results compared.)

**Persuasion tactics** try to change what a visitor decides: shorter or longer copy, urgency messages, removing navigation, where reviews and testimonials sit, discount framing, form length. These depend on what the visitor wants, fears and already knows. They do not transfer reliably. These go through the context check.

### Second, run the four-question context check

Compare the source of the tactic with your own site on four points. Answer each as match, mismatch or unknown.

| Question | What to compare |
| --- | --- |
| 1. Intent and awareness | Did their visitors arrive already wanting this kind of product, or being introduced to it? Do yours? |
| 2. Device mix | Was their traffic mostly phone or mostly desktop? Is yours the same? |
| 3. Price and risk | Is the commitment similar in cost, reversibility and consequences of a wrong choice? |
| 4. Brand familiarity | Did their visitors already know and trust the brand? Do yours? |

### The decision rule

```text
4 matches             -> Strong candidate. Enough traffic to test: test it first.
                         Too little traffic: implement and watch your deciding metric.
2 or 3 matches        -> Hypothesis only. Add to the backlog; needs support from
                         your own research before it gets a test slot.
0 or 1 match          -> Park it. Low-priority idea.
Any unknown           -> Count it as a mismatch. A case study that hides its
                         context has not earned your trust.
```

Your deciding metric is the one number you chose in advance to judge a change, such as orders per visitor. The backlog is your running list of ideas waiting for a test.

One more filter: if the tactic relies on something untrue, such as a fake countdown or invented stock levels, it is out regardless of score.

## How to Apply It

1. **Write the tactic as one sentence**, including where it came from: "Source X removed the top navigation from its landing page and reported more signups."
2. **Classify it.** Usability convention or persuasion tactic? If it is a convention your page breaks, fix it and stop here.
3. **Answer the four questions** for the source and for your site. Mark anything the source does not reveal as unknown.
4. **Count matches and apply the rule.**
5. **Record the reasoning** beside the idea in your backlog, so the same case study does not get re-argued in three months.

## Worked Example

*Hypothetical business; numbers are illustrative.* Altamont Cycles sells electric cargo bikes online at around $3,200 each. The owner reads a case study from a company selling a $19-a-month meal-planning app. That company removed its navigation menu, cut the page to a single screen and added a "today only" discount banner, and reported a strong lift in trial signups. He wants all three changes made this week.

The marketer classifies them: all three are persuasion tactics. Then the check.

- **Intent and awareness:** the app's traffic came from adverts aimed at people already comparing meal planners. Altamont's visitors mostly arrive from articles about replacing a second car and are still deciding whether a cargo bike suits them. Mismatch.
- **Device mix:** both mostly phone. Match.
- **Price and risk:** a cancellable $19 trial against a $3,200 purchase that has to fit a garage and carry children. Mismatch.
- **Brand familiarity:** the case study does not say. Unknown, counted as mismatch.

One match of four: park it. The reasoning is specific. Buyers facing a large, hard-to-reverse purchase from an unfamiliar brand need more information, so stripping the page and the menu removes what they came for. The "today only" banner is rejected separately, because Altamont has no such deadline.

While reviewing the page, the marketer notices the "Add to cart" control is pale grey text that does not look tappable. That is a broken usability convention. It is fixed the same day, with no test.

## Common Mistakes

- **Treating a published win as proof.** Wins get written up; losses and flat results rarely do. Treat any single case study as one data point.
- **Testing conventions.** Do not spend scarce traffic testing whether readable text beats unreadable text. Fix it.
- **Skipping unknowns.** Missing context counts against the tactic, not for it.
- **Copying the change without the reason.** Ask what visitor problem the change solved for them, then check whether your visitors have that problem.
- **Rejecting everything from outside.** Borrowed ideas are a good source of hypotheses. The check ranks them; it does not ban them.

## Action Step

Pick one tactic you have been meaning to copy from a competitor, a case study or a checklist. Write it as one sentence, classify it, and answer the four questions with match, mismatch or unknown. Apply the rule and write the verdict, implement, test first or park, with one sentence of reasoning.

## Quiz

### Q1. A case study reports that cutting a signup form from seven fields to three raised submissions. It gives no detail on traffic, price or brand. How should you treat it?
- [ ] Implement it, because shorter forms are a known best practice
- [x] Count the unknowns as mismatches and log it as a low-priority idea until your own research supports it
- [ ] Ignore it completely, because case studies are never useful
- [ ] Test it immediately, ahead of everything in your backlog

**Why:** Form length is a persuasion tactic that depends on context, and a source that hides its context scores as mismatched. It stays an idea, not a priority.

### Q2. Your checkout shows form errors only as a red border with no message. A checklist says to explain errors next to the field. What do you do?
- [ ] Run the four-question check before changing anything
- [ ] A/B test error messages against red borders
- [ ] Park it, since the checklist was written for other sites
- [x] Fix it without testing, because it is a usability convention that transfers between sites

**Why:** Telling people what went wrong and how to fix it rests on how people use forms, not on a particular audience's motivations, so it does not need a context check or a test.

### Q3. A tactic matches your site on all four questions, and your page gets very little traffic. What does the rule say?
- [x] Implement it and watch your deciding metric
- [ ] Park it until traffic grows
- [ ] Run a test anyway and stop when one version looks ahead
- [ ] Reclassify it as a usability convention

**Why:** Four matches make it a strong candidate. Without enough traffic to test, the rule is to implement and monitor, recording that the decision was made without a controlled test.
