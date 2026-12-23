---
id: "conversion-optimization/mobile-conversion-thumbs-interruptions-audit"
title: "Mobile Conversion Is a Different Page: Design for Thumbs, Interruptions and Slow Connections"
track: "conversion-optimization"
module: 4
order: 5
level: "intermediate"
summary: "Compare mobile and desktop completion at every step to find where the gap opens, then audit that step for reach, tap targets, call to action, input types and resumability."
objectives:
  - "Run a step-by-step gap analysis that shows where mobile visitors fall behind desktop visitors"
  - "Audit a mobile step against five checks covering reach, tap targets, call to action, inputs and resuming"
  - "Test a conversion path inside the in-app browsers that social traffic actually uses"
builds_on:
  - "Luke Wroblewski — Mobile First: design for the constraints of the small screen first"
  - "Paul Fitts — Fitts's law: time to reach a target depends on its size and distance"
  - "Steven Hoober — observational research on how people hold and touch their phones"
tags: ["mobile", "mobile-conversion", "gap-analysis", "in-app-browsers", "usability"]
updated: "2026-12"
---

## The Core Idea

"Mobile converts worse than desktop" is not a finding. It is a total that hides where the loss happens. Somewhere along the path there is usually one step where phone visitors drop away much faster than desktop visitors, and that step has a specific, physical cause: something hard to reach, hard to tap, slow to load or impossible to resume. Find the step first, then audit it.

## The Baseline

Three ideas underpin mobile design.

**Luke Wroblewski's *Mobile First*** argues for designing the small-screen version before the large one. A phone has little space, an unreliable connection and a distracted user, and those constraints force you to decide what matters. Designing for desktop and then squeezing produces the opposite: everything kept, nothing usable.

**Fitts's law**, from the psychologist Paul Fitts, says that the time needed to hit a target depends on how far away it is and how big it is. Small, distant targets are slow and error-prone. On a touchscreen the pointer is a fingertip, which is wider and less precise than a mouse cursor.

**Steven Hoober's** observational research on phone use found that people do not hold a phone in one fixed way. They use one hand, cradle it in one hand while tapping with the other, or use two thumbs, and they shift between these as the task changes. His work also indicates that people tend to be most comfortable and accurate touching the central area of the screen, with the edges and corners harder to hit.

Together: on a phone, decide what matters, make it large, and put it where it is easy to touch.

## The Upgrade

These principles tell you how to design. They do not tell you where your existing path is failing, and they predate two facts of current traffic: sessions are constantly interrupted, and a large share of social visitors never see your site in a normal browser.

### Part 1: the gap analysis

List each step of the path. For each device, calculate the share of sessions that continue from one step to the next, then divide.

```
Step completion (device) = sessions reaching step N+1 / sessions reaching step N
Gap ratio                = mobile step completion / desktop step completion
```

A ratio near 1.0 means phones do as well as desktops at that step. **The step with the lowest ratio is where the gap opens, and it is the only step you audit first.**

One caution: compare like with like. Phone traffic often comes from colder sources than desktop traffic. Run the comparison within one traffic source where you can, so that you are measuring the device and not the audience.

### Part 2: the five-check audit

Run it on the gap step, holding a real phone in one hand.

| Check | Question | Fail looks like |
| --- | --- | --- |
| **Reach** | Can you complete the step without stretching to a top corner? | The key control is top-left or top-right |
| **Tap targets** | Is every control large enough and far enough apart to hit first time? | Tiny date cells, text links stacked tightly, a small checkbox |
| **Persistent call to action** | Is the next action visible without scrolling back? | The button is at the bottom of a long page, or hidden by the keyboard |
| **Input types** | Does each field bring up the right keyboard and accept autofill? | Letter keyboard for numbers; address typed by hand |
| **Resume** | If you leave for thirty seconds and return, is your progress still there? | The page reloads and the cart or form is empty |

For tap targets, the major mobile platforms' design guidelines have long recommended a minimum of roughly a fingertip's width, in the range of 44 to 48 points, with spacing between targets. Check the current guidance and treat it as a floor.

The resume check matters because phone sessions are broken by messages, calls and app switching. Test it: begin the step, switch to another app, lock the phone, come back.

### Part 3: test where the traffic really arrives

A link tapped inside a social or messaging app usually opens in that app's own built-in browser, not the phone's main browser. In-app browsers can lack the visitor's saved passwords, saved cards and autofill, may not show wallet payment buttons, can lose the page when the visitor leaves the app, and sometimes handle pop-ups and cookie banners differently. Their behaviour changes with app updates, so do not rely on a list; test.

Send yourself your own link in each app that drives meaningful traffic, tap it there, and run the five checks again. Throttle your connection, or use mobile data in a weak-signal spot, and watch how long the gap step takes to become usable.

## How to Apply It

1. **Write out the path** as four to six steps, each with a trackable event.
2. **Pull four full weeks** of step counts by device, within your largest traffic source.
3. **Calculate the gap ratio** for each step and mark the lowest.
4. **Run the five-check audit** on that step in the phone's main browser.
5. **Repeat inside the in-app browser** of your top social source, on a slow connection.
6. **Fix the failed checks on that one step**, simplest first.
7. **Recalculate the gap ratio** after two to four matched weeks and move to the next-lowest step.

## Worked Example

*Hypothetical business; numbers are illustrative.* Greenfork delivers weekly prepared meals by subscription. Most new visitors come from short video ads on a social app. Within that paid social traffic, 4.9% of desktop sessions and 2.1% of mobile sessions start a subscription.

Step completion looks like this:

| Step | Desktop | Mobile | Gap ratio |
| --- | --- | --- | --- |
| Landing to plan chosen | 14% | 13% | 0.93 |
| Plan chosen to meals selected | 71% | 66% | 0.93 |
| Meals selected to delivery details | 80% | 44% | 0.55 |
| Delivery details to payment complete | 62% | 55% | 0.89 |

The gap opens at one step. The founder audits it in the social app's browser, one-handed.

- **Reach:** pass.
- **Tap targets:** fail. The delivery-day picker is a small calendar grid; she hits the wrong day twice.
- **Persistent call to action:** fail. "Continue" sits below the fold and is covered by the keyboard while typing the postcode.
- **Input types:** fail. The postcode field opens a letter keyboard, and no address autofill is offered in the in-app browser.
- **Resume:** fail. Switching to messages and back reloads the page with the selected meals gone.

Fixes: delivery days as five large buttons, a Continue bar fixed above the keyboard, correct input type plus a postcode address lookup, and the selection saved to the device so a reload restores it. A month later the step's mobile completion is 63% and the gap ratio is 0.79. The remaining steps were left untouched.

## Common Mistakes

- **Treating the mobile rate as one problem.** Break it into steps and find the lowest gap ratio before changing anything.
- **Testing by narrowing a desktop browser window.** That checks layout, not thumbs, keyboards or interruptions. Use a real phone, one-handed.
- **Testing only in the main browser.** If traffic arrives from social apps, test inside them.
- **Comparing devices across different traffic sources.** Hold the source constant or you will blame the phone for a colder audience.
- **Adding a sticky bar that covers content.** A persistent call to action must not hide fields, error messages or the cookie notice. Check it with the keyboard open.

## Action Step

Write your conversion path as four to six steps in a sheet. From your largest traffic source, enter the sessions reaching each step on phone and on desktop over the last four full weeks, then calculate step completion and the gap ratio for each row. Circle the lowest ratio, do that one step on your phone with one hand, and note which of the five checks fail.

## Quiz

### Q1. Mobile converts at 2% and desktop at 5%. Gap ratios by step are 0.95, 0.91, 0.52 and 0.94. What do you do next?
- [ ] Redesign the whole mobile site, since the overall rate is less than half of desktop
- [ ] Shift budget to desktop traffic
- [ ] Audit the first step, because it has the most visitors
- [x] Audit the third step on a real phone, where mobile visitors fall behind

**Why:** The overall difference is concentrated in one step. The lowest gap ratio tells you where to run the audit.

### Q2. Your form works perfectly in the phone's main browser, yet completions from a social app are poor. What should you check first?
- [x] How the form behaves inside that app's built-in browser, including autofill, wallet buttons and returning after leaving
- [ ] Whether the form's button colour contrasts enough
- [ ] Whether desktop visitors have the same problem
- [ ] Whether the form has too many fields

**Why:** Social links usually open in an in-app browser, which can lack autofill and saved payment details and may lose the page on app switching.

### Q3. A visitor is halfway through booking on a phone when a call comes in. Two minutes later they reopen the browser and the page reloads empty. Which check failed, and what is the fix?
- [ ] Reach; move the button to the centre of the screen
- [ ] Tap targets; enlarge the booking buttons
- [x] Resume; save progress so that a reload restores the selections
- [ ] Input types; set the numeric keyboard

**Why:** Phone sessions are routinely interrupted, so a step that cannot be resumed forces the visitor to start again, and many will not.
