---
id: "conversion-optimization/self-evident-pages-five-second-check"
title: "Don't Make Me Think: Make Any Page Self-Evident With a Five-Second Check"
track: "conversion-optimization"
module: 1
order: 4
level: "beginner"
summary: "Run a five-person, five-second check on your phone's first screen and use three fixed questions to find out exactly which part of the page is not self-evident."
objectives:
  - "Run a five-second check with five people and three fixed questions, scored pass or fail"
  - "Trace each failed question to the element of the first screen that caused it"
  - "Check the first screen on a phone, where the headline and the action often do not appear together"
builds_on:
  - "Steve Krug — Don't Make Me Think: self-evident pages, scanning and satisficing"
  - "Established usability practice: the five-second test of first impressions"
tags: ["usability", "clarity", "five-second-test", "mobile", "first-screen"]
updated: "2026-12"
---

## The Core Idea

You cannot judge whether your own page is clear, because you already know what it means. The only reliable check is to show it briefly to people who do not, and ask them to tell you what they saw. Five people and a few minutes each will expose a clarity problem that months of internal review will miss.

## The Baseline

Steve Krug's *Don't Make Me Think* rests on a few observations about how people actually use web pages.

- **They scan.** Visitors glance over a page looking for words that match what they have in mind. They do not read from the top.
- **They satisfice.** They click the first option that looks reasonable, not the best one after weighing all of them.
- **They muddle through.** They rarely work out how a page is meant to be used; they guess and carry on.

From this comes his central rule: a page should be **self-evident**. A visitor should understand what it is and how to use it without spending any effort working it out. Where that is impossible, it should at least be self-explanatory with very little thought. Every question mark that forms in a visitor's head, such as whether something is clickable or what a label means, uses up goodwill and attention.

## The Upgrade

The principle is easy to agree with and hard to apply, because "self-evident" is judged by the one person least able to judge it: whoever built the page. The upgrade is a fixed protocol that replaces your judgment with five strangers' answers, plus a correction for the screen most visitors now use.

### The protocol

**Who:** five people who have never seen the page and roughly resemble your audience. Not colleagues, not existing customers.

**What they see:** the first screen only (what is visible before any scrolling), for five seconds, then it is hidden.

**What you ask, in this order, without prompting:**

1. What is being offered?
2. Who is it for?
3. What would you do next?

**Before you start, write an answer key:** the one-sentence answer you expect for each question. Without it you will mark vague answers as close enough.

**Scoring:** each answer is pass or fail against the key. A question passes if at least four of five people pass it.

| Failed question | Usual cause on the first screen | Fix |
| --- | --- | --- |
| What is offered | Headline is a slogan or a mood, not a description | State the thing plainly in the headline; move the slogan lower or cut it |
| Who it is for | Audience never named; imagery generic | Name the audience in the headline or the line under it |
| What to do next | No visible action, several equal actions, or a vague button label | One visually dominant button on the first screen, labelled with the action |

### The phone correction

Most of Krug's examples are desktop pages, where headline, supporting line and button usually share one view; the book's later edition adds a chapter on mobile. On a phone they often do not. A tall image, a sticky header (a menu bar that stays fixed while you scroll), a cookie notice and the browser's own bars can leave room for a headline and nothing else. So run the check with a **screenshot taken on a real phone**, with the notices and bars included, exactly as a first-time visitor sees it. If the action is not in that screenshot, question three will fail no matter how good the button is.

### What the check cannot tell you

It measures comprehension, not persuasion. A page can pass all three questions and still fail to convince. And five people are a smoke alarm, not a statistic: use the result to find problems, never to report a percentage.

## How to Apply It

1. **Take the screenshot** on a phone, arriving the way your main traffic does. Do not dismiss banners first.
2. **Write the answer key** for the three questions.
3. **Recruit five outsiders.** Friends of friends, a community you belong to, or a paid testing panel all work.
4. **Show, hide, ask.** Five seconds, then the three questions. Write answers down word for word. Do not explain or correct.
5. **Score each question** and find any that fewer than four people passed.
6. **Fix only the failed question's element**, using the table, then rerun with five new people. People who saw the old version cannot be reused.

## Worked Example

*Hypothetical business; numbers are illustrative.* Second Wind sells twelve-week online training plans for first-time marathon runners. Its sales page opens with a full-height photo of a runner at sunrise and the headline "Find your stride."

The founder writes her answer key: a coached training plan for a first marathon; for new runners who have entered a race; tap "See the plans." She takes a phone screenshot. It shows a sticky menu bar, the photo, the headline and a cookie notice. The button sits just below the bottom edge.

Five people from a local parents' group take the check. Answers to question one: "running shoes," "a gym," "some kind of fitness app" twice, and "a running coach." The last is closest, but it names neither a plan nor a marathon, so against the key it fails too. No passes. Question two: three say "runners," which she marks as fail against "first-time marathon runners." Question three: four say "scroll down" or "not sure." All three questions fail.

She changes three things. The headline becomes "A 12-week coached plan for your first marathon." The photo is cropped to half height. The button, relabelled "See the 12-week plans," now sits on the first screen above the cookie notice.

A fresh five: question one, five passes. Question two, five passes. Question three, four passes. The page is now self-evident. Whether it persuades is a separate question for later research.

## Common Mistakes

- **Testing with people who know the business.** Their answers come from memory, not the page. Use outsiders.
- **Skipping the answer key.** Decide what counts as a pass before you hear any answers.
- **Using a desktop screenshot.** Test the screen most visitors see, with banners in place.
- **Explaining the page when someone gets it wrong.** Stay silent and write down the wrong answer; that is the finding.
- **Rewriting everything after a fail.** Change the element tied to the failed question, then retest.

## Action Step

Take a phone screenshot of the first screen of your main landing page, notices included. Write your three-line answer key. Then send the screenshot to one person outside your business with the instruction to look for five seconds, close it, and answer the three questions. One response is not a result, but it will tell you whether the full five-person check is urgent.

## Quiz

### Q1. In a five-second check, five of five people correctly say what is offered and who it is for, but only two can say what they would do next. What do you change?
- [ ] Rewrite the headline to be more exciting
- [ ] Add a paragraph explaining the product in more depth
- [ ] Nothing, since most questions passed
- [x] Make one clearly labelled action visible and dominant on the first screen

**Why:** Only the third question failed, and it traces to the action: missing from the first screen, competing with others, or vaguely labelled. The other elements are working.

### Q2. Your page passes all three questions with a fresh group of five. What can you conclude?
- [ ] The page will convert well
- [x] Newcomers can grasp the page quickly; whether it persuades is untested
- [ ] Eighty percent or more of all your visitors will understand the page as these five did
- [ ] No further research is needed on this page

**Why:** The check measures comprehension with a tiny sample. It finds clarity problems but says nothing reliable about persuasion or about percentages of your audience.

### Q3. You are preparing the screenshot. Which version should you show?
- [x] A real phone's first screen as a new visitor meets it, with any cookie notice and sticky bars still showing
- [ ] The desktop design file, because it shows the page as intended
- [ ] A phone screenshot with banners dismissed so the content is visible
- [ ] A full-length capture of the whole page

**Why:** The check must reproduce what a first-time visitor actually sees. Notices and bars often push the action off a phone's first screen, and removing them hides the very problem you are testing for.
