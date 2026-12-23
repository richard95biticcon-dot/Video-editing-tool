---
id: "customer-research/sample-size-saturation-stop-rule"
title: "How Many Interviews Are Enough? A Stop Rule Based on Saturation"
track: "customer-research"
module: 1
order: 5
level: "beginner"
summary: "Replace a guessed interview count with a running saturation tracker that tells you, segment by segment, when another call will not teach you more."
objectives:
  - "Explain saturation and why new themes taper off as interviews accumulate"
  - "Keep a saturation tracker and apply a two-in-a-row stop rule for each segment"
  - "Distinguish the five-user rule for usability testing from sample size for buying-motive research"
builds_on:
  - "Barney Glaser and Anselm Strauss — The Discovery of Grounded Theory: theoretical saturation"
  - "Greg Guest, Arwen Bunce and Laura Johnson — How Many Interviews Are Enough? (2006): new themes appear early and then taper off"
tags: ["customer-research", "sample-size", "saturation", "interviews"]
updated: "2026-12"
---

## The Core Idea

The right number of interviews is not a number you pick beforehand. It is the point at which further conversations stop telling you anything new. You can see that point arrive if you keep a simple log after every call, and you cannot see it if you do not. Stop by evidence, and you avoid both quitting after three calls and grinding through twenty out of habit.

## The Baseline

The sociologists Barney Glaser and Anselm Strauss introduced **theoretical saturation** in *The Discovery of Grounded Theory* in 1967. In their approach, a researcher keeps gathering data on a category until new cases stop adding to what is understood about it. The stopping point comes from the data, not from a quota set in advance.

For decades that idea was cited far more often than it was measured. In 2006 Greg Guest, Arwen Bunce and Laura Johnson tested it in a paper titled *How Many Interviews Are Enough?* Working with a set of sixty interviews, they tracked when each new code (a label for a recurring idea) entered their codebook, the running list of those labels. The large majority appeared within the first twelve interviews, and the broad overarching themes were visible within about the first six.

The authors were careful about conditions: their participants were a fairly similar group asked a consistent set of questions. They did not offer twelve as a universal answer.

## The Upgrade

Marketers tend to take one of two shortcuts: carry "twelve" around as a magic number, or borrow a different number from a different field. Both skip the actual method, which is to watch for saturation yourself. Here is how to do it with a table and one rule.

### The saturation tracker

After each interview, list the themes you heard and mark which are new. A **theme** is a distinct trigger, struggle, alternative, anxiety or desired outcome. The same theme in different words does not count as new.

```text
SEGMENT: ______________________   QUESTION: ______________________

#   Participant   New themes heard in this interview         New   Total   Streak
1   ________      ______________________________________     __    __      0
2   ________      ______________________________________     __    __      _
3   ________      ______________________________________     __    __      _

Streak = interviews in a row with zero new themes.
```

### The stop rule

> Stop interviewing a segment once two interviews in a row add no new themes, and not before the fifth interview.

The floor of five exists because two similar people early on can produce a false streak. Past the floor, two quiet calls in a row are a reasonable signal that the next one will mostly repeat what you have.

### Restart when the segment changes

Saturation belongs to one kind of person answering one kind of question. If you move from, say, first-time buyers to people who cancelled, the streak returns to zero and the count starts again in a new tracker. The same applies if you change the research question partway through. Being saturated on why people buy says nothing about why they leave.

### Do not import the five-user rule

The advice that five participants are enough comes from usability research, associated with Jakob Nielsen and Tom Landauer. It concerns how many test users are needed to uncover most of the usability problems in a design, where many people stumble at the same spots in the same interface. It was never a statement about buying motives. People arrive at a purchase from different situations, with different triggers and alternatives, so motives vary more than interface problems do. Five can be the floor for your tracker. It is not the finish line.

### When the streak never comes

If you pass twelve interviews in one segment and new themes still appear in most calls, the segment is too broad or the question too loose. Split the segment or narrow the question.

## How to Apply It

1. **Define the segment and the question** in one line each at the top of the tracker.
2. **Recruit in small batches** of three or four, so you can stop without cancelling a full calendar.
3. **Fill in the tracker within an hour of each call,** while you can still tell a new theme from a rephrased one.
4. **Keep a running theme list** beside the tracker and check each candidate against it before marking it new.
5. **Update the streak** and apply the stop rule from interview five onward.
6. **Before stopping, check for difference.** Make sure your last two participants were not near-copies of each other. If they were, do one more with someone who differs in a way that matters.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernhill Spanish offers live online Spanish lessons for adults at $240 a month. The founder, Oksana, wants to know what prompts people to sign up, and has set aside time for "about twenty interviews." She starts with one segment: students who enrolled in the last two months for work reasons.

| # | New themes | New | Total | Streak |
| --- | --- | --- | --- | --- |
| 1 | Relocation date set; failed with an app; fear of speaking in meetings; wants a fixed weekly slot | 4 | 4 | 0 |
| 2 | Employer reimburses tuition; embarrassed in front of in-laws | 2 | 6 | 0 |
| 3 | Tried a cheaper tutor who kept cancelling | 1 | 7 | 0 |
| 4 | None | 0 | 7 | 1 |
| 5 | Needs a certificate for a visa file | 1 | 8 | 0 |
| 6 | None | 0 | 8 | 1 |
| 7 | None | 0 | 8 | 2 |

After interview seven the streak is two. Participants six and seven work in different industries and are moving to different countries, so she stops this segment with eight themes.

She then opens a second tracker for students learning for family and heritage reasons. Its first call produces three themes that never came up in the work segment, which confirms the restart was needed. That segment saturates at six. Thirteen interviews in total, each stop backed by the tracker.

## Common Mistakes

- **Counting rewordings as new.** "Nervous on calls" and "afraid to speak in meetings" are one theme. Check the running list first.
- **Carrying a streak across segments.** A new kind of participant means a new tracker starting at zero.
- **Updating the tracker in one sitting at the end.** By then the interviews have blurred together and everything looks familiar.
- **Treating saturation as proportion.** It tells you the range of themes is probably covered, not how common each one is. Counting that is survey work.

## Action Step

Create the tracker in a spreadsheet with the six columns shown above. If you have done any customer calls in the last few months, fill it in from your notes in the order the calls happened and work out your current streak. Write one line underneath: stop, continue, or split the segment.

## Quiz

### Q1. Your tracker for one segment shows new themes of 5, 3, 1, 0, 0 across five interviews, and the last two participants were quite different from each other. What should you do?
- [ ] Do seven more to reach twelve, the standard number
- [x] Stop this segment; the floor and the streak are both met
- [ ] Stop all research, because the whole market is now understood
- [ ] Continue until you reach twenty to be safe

**Why:** Five interviews are done and two in a row added nothing, with varied participants. The result covers this segment only, not every segment.

### Q2. A colleague says, "Five interviews is always enough, that's the established rule." What is the accurate response?
- [ ] Agree, because the rule has been validated for all research
- [ ] Disagree, because the real rule is twelve
- [ ] Agree, provided the five are your best customers
- [x] That figure concerns finding usability problems in a design, and buying motives vary more, so use a saturation tracker instead

**Why:** The five-user guideline addresses a different question in a different field. For motives, five is a sensible floor and the streak decides the rest.

### Q3. You have done fourteen interviews with "small business owners" and nearly every call still surfaces new themes. What is the best move?
- [ ] Keep going until the themes stop, however long it takes
- [ ] Stop now and report whatever you have as complete
- [x] Split the segment into narrower groups or tighten the question, and track each separately
- [ ] Switch to counting only themes mentioned by three or more people, and stop once that list stops growing

**Why:** A streak that never arrives signals a segment that is too broad or a question that is too loose. Narrowing it lets each tracker reach saturation.
