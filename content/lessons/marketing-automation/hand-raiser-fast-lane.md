---
id: "marketing-automation/hand-raiser-fast-lane"
title: "Give Hand-Raisers a Fast Lane and Stop Sending Sales Content Downloads"
track: "marketing-automation"
module: 5
order: 4
level: "intermediate"
summary: "Split leads into a declared-intent lane and an inferred-interest lane, each with its own routing, speed and follow-up rules, and compare conversion to opportunity by lane."
objectives:
  - "Define which actions set a declared-intent field and which never do"
  - "Write lane rules covering routing, response time, follow-up and the conditions for changing lanes"
  - "Compare conversion to opportunity by lane to show whether the split is working"
builds_on:
  - "Chris Walker — demand generation versus lead generation: a content download is not buying intent and should not be handed to sales as if it were"
tags: ["hand-raisers", "declared-intent", "lead-routing", "demand-generation", "lead-nurture"]
updated: "2026-12"
---

## The Core Idea

Someone who asks you for a quote and someone who downloads your checklist have told you two different things. The first asked to talk; the second asked for a document. Treat them the same and you make the buyer wait while a salesperson interrupts the reader. Two lanes with different rules fix both problems.

## The Baseline

Chris Walker built much of his argument about business-to-business marketing on this distinction. In a classic lead generation model, marketing gates content behind a form, counts every form fill as a lead, and passes those leads to sales. Walker's criticism is that the person wanted the content, not a sales conversation. Sales then spends its time chasing people who never asked to be called, conversion from lead to revenue is poor, and marketing is still rewarded because lead volume looks healthy.

His alternative is to measure marketing on people who actually ask to buy, which he calls declared intent, and to give away education freely so that buyers arrive when they are ready. His firm's split-the-funnel analysis reports the two groups separately to show how differently they convert.

The argument is persuasive. It works at the level of strategy and reporting. Many teams agree with it and still have one form handler, one lead queue and one notification going to sales for everything.

## The Upgrade

Make the distinction a field, and let the field decide everything that follows.

### One field, set by a short list

Create a CRM field called **Declared intent** with a date beside it. Only actions in which the person asks for a sales interaction may set it:

- Requesting a demo, quote, proposal or site visit
- Booking a call
- Asking to be contacted, by form, chat, phone or reply
- Asking about pricing for their own situation

Nothing else sets it: not downloads, webinar registrations, newsletter signups or any amount of browsing. If you are tempted to add "viewed the pricing page three times," that is inferred interest. It belongs to the other lane.

### Lane rules

| | Fast lane (declared intent) | Nurture lane (inferred interest) |
| --- | --- | --- |
| Scoring | Skipped. The request is the qualification. | Scored on fit and intent. |
| Routing | Straight to an owner the moment the field is set | No sales owner; owned by marketing automation |
| Speed | Your speed-to-lead playbook: a human attempt within minutes | No call. The requested content is delivered at once. |
| Follow-up | Multi-attempt contact cadence until reached or closed out | Useful, spaced education with a clear way to raise a hand in every message |
| Sales may contact? | Yes | Only after a lane change |

Skipping the score in the fast lane matters. A person who has asked for a quote should never sit below a threshold because they did not click enough emails first. If your fit rules flag an obvious mismatch, let the responder handle it in the first conversation.

### Two ways to change lanes

A nurture-lane lead moves to the fast lane in exactly two cases:

1. **They raise a hand.** Any action from the list above sets the field and triggers routing.
2. **They cross a threshold you have defined**, combining strong fit with fresh high-intent behavior. This does not set Declared intent. It creates a task for a light, permission-seeking outreach: a short personal note offering help, not a call that presumes interest.

Keeping the second path separate preserves the meaning of the field, which is what makes the proof possible.

### The proof

This is Walker's split comparison run on your own lanes. Report **conversion to opportunity by lane** each month: of the leads that entered each lane, what share became a real sales opportunity. Add opportunities per sales hour if you track time. Expect the fast lane to convert far better. If the lanes convert at similar rates, either your declared-intent list is too loose or your nurture lane contains hand-raisers who had no easy way to ask.

## How to Apply It

1. **List every form, chat flow and inbound channel** and mark each as hand-raise or not.
2. **Create the Declared intent field and date**, and set them only from the hand-raise entry points.
3. **Rebuild routing** so the field, not the score, triggers the speed-to-lead sequence.
4. **Remove sales notifications** from every non-hand-raise form.
5. **Add a visible hand-raise option** to content delivery pages and nurture messages, such as "Want a quote for your setup? Ask here."
6. **Define the threshold path** and write the outreach note it uses.
7. **Build the by-lane conversion report** and review it monthly with sales.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northgate IT provides managed IT support to professional offices of 10 to 80 staff. Marketing generates about 140 leads a month, of which roughly 120 are downloads of a security checklist and 20 are requests for an assessment. All 140 go to two salespeople, who phone each one.

Last quarter, 420 leads produced 31 opportunities. Splitting them after the fact: 60 assessment requests produced 24 opportunities, a 40 percent rate. 360 downloads produced 7, under 2 percent. Median response time to an assessment request was over a day, because it queued behind downloads.

Northgate creates the field. Assessment requests now route instantly and get a call within ten minutes in working hours. Downloads receive the checklist and a five-message series on common office security gaps, each ending with one line: "Would an assessment of your office help? Reply to this email." A reply sets Declared intent.

The threshold path is narrow: offices of 10 to 80 staff that view the pricing page and the assessment page in the same week get a two-sentence note from a named salesperson offering to answer questions.

The salespeople stop making about 120 unrequested calls a month and spend that time on 20 requested ones, plus whatever the nurture replies and the threshold path add.

## Common Mistakes

- **Letting the list grow.** Each addition that is not a real request dilutes the fast lane. Hold the line at "asked for a sales interaction."
- **Leaving nurture leads with no way out.** Put a hand-raise option in every message.
- **Calling downloaders anyway "to add value."** They did not ask. Earn the request instead.
- **Judging marketing on total lead count after the split.** Report hand-raisers and opportunities by lane.
- **Burying the demo or quote form** behind long qualification. Hand-raisers should find the fast lane easily.

## Action Step

Write down every way someone can become a lead in your business. Beside each, write H if the person is asking for a sales interaction and N if not. Then check where each N currently sends a notification. Every N that alerts a salesperson is a rule to change this week.

## Quiz

### Q1. A contact has downloaded four guides and attended two webinars but never requested contact. Which lane are they in?
- [ ] Fast lane, because six separate actions add up to serious buying interest that sales should act on
- [x] Nurture lane, because none of those actions is a request for a sales interaction
- [ ] Neither lane, because they should be suppressed
- [ ] Fast lane, as long as their company is a good fit

**Why:** Declared intent is set only by asking for a sales interaction. Volume of content consumption is inferred interest, however much of it there is.

### Q2. After splitting lanes, both convert to opportunity at about the same rate. What does that most likely indicate?
- [ ] The split works and no change is needed
- [ ] Sales is following up too quickly on the fast lane
- [ ] Nurture emails are being sent too rarely
- [x] The declared-intent definition is too loose, or real hand-raisers are stuck in nurture without an easy way to ask

**Why:** A meaningful split should show clearly different conversion. Similar rates mean the field is not separating people who asked from people who did not.

### Q3. A strong-fit nurture lead visits the pricing and quote pages in one week without submitting anything. What should happen?
- [ ] Set Declared intent and start the full call cadence, because two high-intent pages in one week amount to a request
- [ ] Do nothing until they fill in a form
- [x] Trigger a short, personal note offering help, without setting the Declared intent field
- [ ] Move them to the suppress list for browsing without converting

**Why:** Crossing the threshold earns a light, permission-seeking outreach. Keeping the field reserved for real requests protects both the lead's experience and the by-lane report.
