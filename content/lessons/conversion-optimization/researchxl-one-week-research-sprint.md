---
id: "conversion-optimization/researchxl-one-week-research-sprint"
title: "The ResearchXL Method: Six Kinds of Evidence to Gather Before You Touch a Page"
track: "conversion-optimization"
module: 2
order: 1
level: "beginner"
summary: "Run a one-week research sprint across six evidence types and finish with a findings log in which only twice-confirmed issues become test candidates."
objectives:
  - "Name the six evidence types in ResearchXL and what each one can and cannot tell you"
  - "Plan a time-boxed one-week research sprint that a single marketer can finish"
  - "Sort findings into five buckets using a two-source triangulation rule"
builds_on:
  - "Peep Laja (CXL) — ResearchXL: six research methods and five buckets for sorting findings"
tags: ["conversion-research", "researchxl", "research-sprint", "triangulation", "findings-log"]
updated: "2026-12"
---

## The Core Idea

A page change made without research is a guess, and guesses cost you weeks of traffic each time they miss. Before you edit anything, collect evidence from several directions about where visitors drop off and why. One kind of evidence can mislead you; two kinds that agree rarely do.

## The Baseline

Peep Laja, founder of CXL, built ResearchXL as a structured way to diagnose a site before optimizing it. It has six parts:

| Evidence type | What it answers |
| --- | --- |
| Technical analysis | Does the site work on every device and browser, and is it fast enough? |
| Heuristic analysis | What does a trained reviewer notice about clarity, friction, anxiety and distraction? |
| Web analytics analysis | Where in the path are visitors lost, and which groups are lost most? |
| Mouse-tracking analysis | What do click maps (where people click), scroll maps (how far they scroll) and session replays (playbacks of single visits) show people doing? |
| Qualitative surveys | What do visitors and recent buyers say stopped or nearly stopped them? |
| User testing | Where do people struggle when you watch them attempt a task? |

Every issue found is then sorted into one of five buckets: **test** (worth an experiment), **instrument** (tracking is missing or wrong), **hypothesize** (a problem is evident but the solution is not), **just do it** (an obvious fix needing no test) and **investigate** (more digging required).

The strength of the framework is coverage. Analytics shows where, surveys and user tests show why, and the technical pass catches the faults that make everything else irrelevant.

## The Upgrade

Run in full, ResearchXL suits a specialist who can spend weeks on one site. If you are the whole marketing team, the full version never gets started. A time box makes it finishable, and a confirmation rule keeps it honest.

### 1. A one-week sprint with a hard time box

Nine hours across five days. When a box runs out, you stop and write down what you have.

| Day | Step | Time box | Output |
| --- | --- | --- | --- |
| Mon | Technical: walk the path on two phones and one laptop; run a speed report | 90 min | List of faults |
| Mon | Launch one on-page poll and one buyer question so answers collect all week | 30 min | Live poll |
| Tue | Analytics: drop-off at each step of the path, by device and source | 90 min | Top two leak points |
| Wed | Heuristic review of the two leak points only | 60 min | Written observations |
| Thu | Mouse tracking: 20 replays that reached a leak point and left | 90 min | Counted behaviors |
| Fri | User testing: three people attempt the main task aloud | 90 min | Stuck points |
| Fri | Read poll answers; build the findings log | 90 min | Sorted log |

Analytics runs before the heuristic review on purpose: it tells you which two pages deserve your judgment, so you do not review the whole site.

### 2. The triangulation rule

Each of the six methods counts as one independent source. For every issue, record which sources showed it, then apply this rule:

```text
Two or more independent sources agree  -> TEST (or JUST DO IT if the fix is obvious and low-risk)
One source only                        -> INVESTIGATE, and name the second source to check
Anything broken or mismeasured         -> JUST DO IT / INSTRUMENT, no second source needed
Problem confirmed, solution unclear    -> HYPOTHESIZE
```

Two reviewers agreeing is not two sources; it is one method used twice. A heuristic hunch plus a matching survey theme is two.

The exception matters: a button that fails in one browser, or a form submit that is not being tracked, is a fact. Fix it the day you find it.

## How to Apply It

1. **Pick one conversion path**, such as ad to landing page to form to thank-you page. Do not research the whole site.
2. **Block the seven sessions** in your calendar before Monday, with the time boxes above.
3. **Create the findings log** as a sheet with these columns: issue, page or step, sources that showed it, bucket, next action.
4. **Log as you go.** Write one row per issue during each session, in plain observable terms ("phone number field rejects spaces"), not interpretations ("form is annoying").
5. **Merge duplicates on Friday.** When two rows describe the same issue from different methods, combine them and list both sources.
6. **Assign buckets with the rule**, then sort: just do it and instrument first, test second, investigate last.
7. **Ship the just-do-it items the following week** before designing any experiment.

## Worked Example

*Hypothetical business; numbers are illustrative.* Pinecrest Movers is a household moving company that gets leads through a quote-request page fed by search ads. The marketing manager, working alone, runs the sprint on that one path.

Friday's log has 14 rows. After merging, nine issues remain:

- **Move-size dropdown** has seven options in trade terms. Seen in replays (11 of 20 sessions opened it more than once) and in user testing (two of three people could not tell which size was theirs). Two sources: **test** an "I'm not sure" option with a room-count guide.
- **"What happens after I submit?"** appears in nine of 31 poll answers and was asked aloud by one tester. Two sources: **test** a next-step line beside the button.
- **Submit button hidden behind the keyboard** on one phone. A fault: **just do it**.
- **Form-start event fires twice** in analytics. **Instrument**.
- **Top-of-page photo feels generic.** The manager's own heuristic note, nothing else supports it: **investigate**, with a poll question named as the second source to check.

The manager had planned to redesign the top of the page first. The log puts it last.

## Common Mistakes

- **Starting with the method you enjoy.** Watching replays is more fun than checking browsers. Follow the order; faults come first.
- **Counting agreement inside one method as confirmation.** Three replays showing the same thing is still one source. Look for a different method.
- **Researching every page.** Depth on one path beats a thin pass over twenty pages.
- **Letting the sprint stretch.** If a box overruns, the sprint becomes a month. Stop, log, move on.
- **Skipping the instrument bucket.** If tracking is wrong, next quarter's research rests on bad numbers. Repair it now.

## Action Step

Open a blank sheet and create the findings log with its five columns. In the first row, write the one conversion path you will research. Then put the seven sessions in next week's calendar with their time boxes, and write the buyer question you will launch on Monday, adapting this one to your action: "What nearly stopped you from requesting a quote?"

## Quiz

### Q1. Your heuristic review says the pricing table is confusing. Nothing in analytics, replays, polls or user tests points to it yet. Where does it go?
- [ ] Test, because a trained review is enough to justify an experiment
- [ ] Just do it, because confusing tables should always be simplified
- [x] Investigate, with a named second source to check
- [ ] Delete it from the log until someone complains

**Why:** A single-source issue stays in investigate under the triangulation rule. Naming the second source to check keeps it alive without letting one opinion drive a test.

### Q2. On Monday you find the checkout button does nothing in one mobile browser. What is the right move?
- [x] Fix it straight away; faults do not need a second source
- [ ] Wait until Friday to see whether surveys mention it
- [ ] Set up an A/B test of the working and broken versions
- [ ] Log it under hypothesize until the cause is understood

**Why:** A functional fault is a fact, not an interpretation. It goes to just do it immediately, because no persuasion work matters on a path that does not function.

### Q3. Two colleagues independently review the landing page and both flag the headline as vague. How many sources is that under the rule?
- [ ] Two, because two people reached the conclusion separately
- [ ] Zero, because heuristic reviews do not count as evidence
- [ ] Three, counting the headline itself
- [x] One, because both used the same method

**Why:** Independence comes from different evidence types, not different people. Two heuristic reviews share the same blind spots, so the issue still needs support from another method.
