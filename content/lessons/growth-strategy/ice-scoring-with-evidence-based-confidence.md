---
id: "growth-strategy/ice-scoring-with-evidence-based-confidence"
title: "Prioritize with ICE - Then Fix Its Biggest Flaw, Made-Up Confidence"
track: "growth-strategy"
module: 6
order: 2
level: "intermediate"
summary: "Rank your backlog with ICE, but score confidence by the type of evidence behind each idea and scale impact by reach so the loudest idea stops winning."
objectives:
  - "Score a backlog on impact, confidence and ease using anchored scales"
  - "Replace gut-feel confidence with a score set by the kind of evidence an idea has"
  - "Apply a reach adjustment when ideas touch audiences of very different sizes"
builds_on:
  - "Sean Ellis — Hacking Growth: the ICE score for ranking growth ideas"
  - "Itamar Gilad — the Confidence Meter: confidence scored by strength of evidence"
  - "Intercom — the RICE framework: adding reach to prioritization"
tags: ["ice-score", "prioritization", "confidence-meter", "rice", "growth-backlog"]
updated: "2026-12"
---

## The Core Idea

ICE is a fast way to rank ideas, but one of its three numbers is usually invented on the spot. Confidence tends to measure how much the person scoring likes the idea. Tie that number to the evidence an idea has, and the ranking starts to reflect what you know instead of who argued best.

## The Baseline

Sean Ellis introduced ICE as the scoring step of the growth process described in *Hacking Growth*. Every idea in the pipeline gets three ratings from 1 to 10:

- **Impact:** how much the idea would move the target metric if it worked.
- **Confidence:** how sure you are that it will work.
- **Ease:** how little time and effort it takes to test.

The three are averaged into one score, and the highest scorers are tested first. Ellis is clear that the point is speed. ICE is a rough sort that stops a team from debating forever, not a precise forecast.

## The Upgrade

ICE has two weak spots, and each has a known repair from a different source.

### Repair 1: confidence comes from evidence, not enthusiasm

Product coach Itamar Gilad built a tool called the Confidence Meter, which assigns confidence according to the kind of evidence supporting an idea. Opinions sit near zero and results from real tests sit near the top. His version has many levels; the simplified four-level scale below is an adaptation for a small growth backlog.

| Evidence behind the idea | Confidence score |
| --- | --- |
| **Opinion:** you or a colleague believe it, or a competitor does it | 1 |
| **Anecdote:** a handful of customers said or did something that supports it | 3 |
| **Data:** your own numbers, a survey or a pattern across many customers supports it | 5 |
| **Test result:** a small test of yours, or an earlier experiment on the same audience, supported it | 8 |

Scores of 9 and 10 are reserved for an idea you have already tested and are simply repeating. The scorer does not choose the number. They state the evidence, and the table gives the number.

This changes behavior in a useful way. The only route to a higher score is to go and get better evidence, which is exactly what you want an excited person to do.

### Repair 2: scale impact by reach when audiences differ

ICE's impact rating quietly mixes two things: how strongly a change affects the people who meet it, and how many people meet it. Intercom's RICE framework separates them by adding **reach**. You do not need all of RICE. Borrow reach only when ideas in the same backlog touch audiences that differ by more than about two to one.

```
Reach share      = people who will meet this change in a month
                   / people who will meet the widest-reaching idea in a month
Adjusted impact  = Impact x Reach share
Priority score   = (Adjusted impact + Confidence + Ease) / 3
```

Rate impact as the effect on the people reached, then let reach share shrink it.

### Repair 3: three rules for the conversation afterward

Scores sort the discussion; they do not end it.

1. **Discuss only the top five.** Everything below waits.
2. **Any override is written down** with a reason, next to the score it overrode.
3. **High impact with confidence of 1 or 3 becomes a research task,** not a test and not a rejection. Ask what the cheapest step is that would raise it one level.

## How to Apply It

1. **Anchor the impact and ease scales** in writing before scoring. For example, ease 10 means live within a day with no help, 5 means about a week, 1 means over a month or needs a developer.
2. **Fill in the evidence column first** for every idea, using one of the four labels. Then copy the confidence score from the table.
3. **Rate impact** as the effect on the people who will encounter the change, assuming it works.
4. **Estimate monthly reach** for each idea. If the widest and narrowest differ by more than two to one, calculate reach share and adjusted impact.
5. **Compute the priority score and sort.** Review the top five together and log any override with its reason.
6. **Pull out the research tasks:** every idea with adjusted impact of 6 or more and confidence of 3 or less gets a named next step to gather evidence.

## Worked Example

*Hypothetical business; numbers are illustrative.* Planproof sells drawing-review software to small architecture firms. Its two-person marketing team has three ideas at the top of the backlog and had scored them by feel.

| Idea | Evidence | I | Monthly reach | Reach share | Adj. I | C | E | Score |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Rewrite the enterprise pricing page | Opinion: the founder dislikes it | 8 | 300 | 0.05 | 0.4 | 1 | 6 | 2.5 |
| Add a two-minute demo video to the homepage | Anecdote: four prospects asked to see it working before booking a call | 5 | 6,000 | 1.00 | 5.0 | 3 | 5 | 4.3 |
| Setup checklist email on day two of the trial | Data: trials that upload a drawing set in week one convert at about three times the rate of those that do not | 7 | 400 | 0.07 | 0.5 | 5 | 9 | 4.8 |

Under gut scoring, the pricing page rewrite led with confidence of 9, because the founder was certain. With the evidence scale it falls to last place.

The checklist email edges ahead despite low reach, because it is nearly free to try and backed by the team's own data. A 4.8 against a 4.3 is too close to call on the score alone, so the team settles the order by judgment and writes the reason beside the scores: trial users are far closer to paying than homepage visitors, so the email goes first and the video second. That is a legitimate use of judgment, and it is on the record.

The pricing page is not thrown away, and with an adjusted impact of 0.4 it is not a research task under the rule either. It stays in the backlog at confidence 1, with a note on the cheapest evidence that would raise it: five session recordings and three conversations with lost enterprise prospects.

## Common Mistakes

- **Scoring confidence before stating evidence.** Reverse the order. Evidence label first, number second.
- **Treating a competitor's tactic as data.** You cannot see whether it works for them. It scores 1.
- **Reading meaning into small gaps.** A 4.8 and a 4.3 are a tie. Use the score to form a shortlist, then decide.
- **Letting one person score alone.** Have two people score impact and ease separately, then talk about the gaps larger than three points.
- **Dropping every low-confidence idea.** Big ideas often start with thin evidence. Send them to research instead.

## Action Step

Take the top five ideas in your backlog. Next to each, write one of the four evidence labels and replace whatever confidence number was there with the score from the table. Re-sort the five and write one sentence on what changed and why.

## Quiz

### Q1. Your most senior colleague is certain a new landing page will double signups and wants confidence scored at 9. No customer has asked for it and there is no data. What score does it get?
- [x] 1, because the only support is opinion
- [ ] 9, because seniority reflects experience
- [ ] 5, as a compromise between the two views
- [ ] 0, and the idea is removed from the backlog

**Why:** The scale assigns confidence by evidence type, and opinion scores 1 regardless of who holds it. The idea stays and can earn a higher score with evidence.

### Q2. Idea A would strongly affect the 200 people a month who reach your cancellation page. Idea B would mildly affect the 10,000 people a month who see your homepage. How should you compare them?
- [ ] Rank A first, because stronger effects always win
- [ ] Rank B first, because bigger audiences always win
- [ ] Average the two impact ratings and treat the ideas as equal
- [x] Rate impact on the people reached, multiply by each idea's reach share, and compare the adjusted figures

**Why:** The audiences differ by far more than two to one, so reach has to be separated from impact before the ideas can be compared fairly.

### Q3. An idea has adjusted impact of 8 but confidence of 1. What is the right next step?
- [ ] Run it as a full experiment immediately because the upside is large
- [ ] Delete it because it scores poorly
- [x] Define the cheapest step that would raise its evidence one level
- [ ] Raise the confidence score to 5 so that it ranks where it deserves to

**Why:** High potential with weak evidence calls for cheap evidence-gathering, which either earns the idea a higher score or exposes it early.
