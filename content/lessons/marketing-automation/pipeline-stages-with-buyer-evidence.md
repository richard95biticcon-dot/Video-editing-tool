---
id: "marketing-automation/pipeline-stages-with-buyer-evidence"
title: "Define Pipeline Stages by What the Buyer Did, Not What You Hope"
track: "marketing-automation"
module: 2
order: 3
level: "beginner"
summary: "Rewrite each pipeline stage around something the buyer verifiably did, add the fields that prove it, and set an age limit that flags stuck deals."
objectives:
  - "Rewrite seller-activity stages as buyer-evidence stages with clear exit criteria"
  - "Choose the two or three required fields that prove a deal belongs in each stage"
  - "Set a stage age limit that automatically creates a decision task when a deal sits too long"
builds_on:
  - "Established sales-management practice: a deal pipeline divided into stages, each with exit criteria"
tags: ["crm", "pipeline", "deal-stages", "exit-criteria", "sales-process"]
updated: "2026-12"
---

## The Core Idea

"Proposal sent" tells you what you did. It says nothing about whether the buyer is any closer to buying. A pipeline is only useful for forecasting and for triggering automation when each stage records a step the buyer took, because the buyer's steps are the ones that lead to a sale.

## The Baseline

Standard sales-management practice divides the path from first conversation to signed deal into a handful of **stages**, shown as columns in the CRM. Each stage has **exit criteria**: the conditions that must be true before a deal moves to the next column. There is no single originator; this is how sales teams have been managed for decades.

The practice works for good reasons. Stages give a team shared language, show where deals pile up, and let a manager estimate what is likely to close. In most small businesses, though, the stages are named after the seller's to-do list: *contacted, meeting held, proposal sent, negotiating*. The exit criterion is simply "I did the thing".

## The Upgrade

Seller-activity stages fail in a predictable way. You can send a proposal to someone who never asked for one. The deal moves forward, the forecast grows, and nothing real has changed. Three changes fix this.

### Change 1: Name the buyer evidence

For each stage, ask: **what did the buyer say or do that I could show to a sceptical colleague?** An email, a calendar acceptance, a completed form, a named person, a stated date. If the only evidence is your own action or your own feeling, it is not a stage yet.

| Seller-activity stage | Buyer-evidence stage | Evidence |
| --- | --- | --- |
| Contacted | Problem confirmed | Buyer described the problem in their own words and agreed to a next conversation |
| Meeting held | Fit and timing confirmed | Buyer named who decides and a date they want this solved by |
| Proposal sent | Proposal reviewed | Buyer responded to the proposal with questions, changes or a decision meeting |
| Negotiating | Terms agreed | Buyer accepted price and scope in writing |

### Change 2: Require the fields that hold the evidence

Each stage gets two or three fields that must be filled before a deal can enter it. Keep it that short. The fields are the evidence, written where automation and reports can read them: *Problem in buyer's words*, *Decision maker*, *Target decision date*. Most CRMs can block a stage change until required fields are complete.

### Change 3: Put an age limit on every stage

A deal that sits is a deal you are losing without knowing it. Set a maximum number of days per stage. When a deal passes it, the CRM creates a task for the owner with exactly three choices:

```
Stage age limit reached on [deal name] — [X] days in [stage].
Choose one today:
1. Advance: record the new buyer evidence and move it forward.
2. Step back: the evidence no longer holds; move it to the stage it does support.
3. Close: mark it lost with a reason, or recycle it with a revisit date.
```

To set the limit, look at deals you won and find the typical number of days they spent in each stage, then start with roughly double that. This is a starting rule to adjust, not a benchmark. With no history, make an honest guess and revisit it after 20 closed deals.

## How to Apply It

1. **List your current stages** and write next to each whether it describes a seller action or a buyer action.
2. **Rewrite each seller-action stage** by finishing the sentence "The buyer has...". Aim for four to six open stages.
3. **Pick two or three required fields per stage** that capture the evidence, and make them required on entry.
4. **Set an age limit per stage** from your won-deal history or a best guess.
5. **Build one automation per stage:** when days-in-stage exceeds the limit, create the three-choice task for the deal owner.
6. **Re-sort existing deals.** Move each open deal to the stage its evidence supports, even when that means moving it backwards.
7. **Review monthly** which stage triggers the most age-limit tasks. That is where your process, not your reps, needs work.

## Worked Example

*Hypothetical business; numbers are illustrative.* Hallam Ridge Solar installs rooftop systems for warehouses and small factories. Its pipeline reads *New lead, Site visit done, Quote sent, Chasing, Won*. There are 38 deals in "Quote sent" worth a combined $1.9 million on paper, and the owner has stopped believing the total.

The rewritten stages:

| Stage | Buyer evidence | Required fields | Age limit |
| --- | --- | --- | --- |
| Problem confirmed | Buyer shared 12 months of energy bills | Annual energy spend; Site address | 10 days |
| Site assessed | Buyer hosted the survey and confirmed who signs off | Decision maker; Roof ownership (own / lease) | 14 days |
| Quote reviewed | Buyer replied to the quote or booked a review call | Target decision date; Finance route (cash / loan / lease) | 21 days |
| Terms agreed | Buyer accepted price and install window in writing | Agreed price; Install month | 14 days |

Re-sorting is uncomfortable. Of the 38 "Quote sent" deals, only 11 have any reply from the buyer, so 11 go to Quote reviewed. Nine never had a confirmed decision maker and step back to Problem confirmed. The remaining 18 have had no buyer response for over two months and are closed with a reason or given a revisit date.

The pipeline total drops sharply, and for the first time it is a number the owner can plan installer capacity around. In the first month the age-limit task fires most often in Site assessed, which reveals a process gap: surveys happen with facilities staff, while the finance director who signs is never invited. The survey booking form gains a question asking who approves the spend.

## Common Mistakes

- **Counting your own email as evidence.** Sending is not receiving. Wait for the reply, the booking or the answer.
- **Requiring eight fields per stage.** People will type nonsense to get past the gate. Two or three fields that truly prove the stage are enough.
- **Never moving a deal backwards.** If the decision maker leaves or the date slips indefinitely, the evidence is gone. Step it back.
- **Setting age limits and ignoring the tasks.** The task must force one of three choices. A "follow up" task that gets snoozed changes nothing.
- **Renaming stages without re-sorting deals.** Old deals carry old optimism into the new columns. Re-sort on day one.

## Action Step

Write your current stages down the left side of a page. Next to each, complete the sentence "The buyer has..." with something you could show a colleague as proof. For any stage where you cannot finish the sentence, draft the replacement stage name and the one field that would hold its evidence.

## Quiz

### Q1. A rep sends a detailed proposal after a first call and wants to move the deal to "Proposal reviewed". The buyer has not replied. Where does the deal belong?
- [ ] Proposal reviewed, because the proposal is the hard part
- [ ] Terms agreed, because the buyer has not objected
- [x] It stays in its current stage until the buyer responds to the proposal
- [ ] Closed lost, because silence means no

**Why:** Stages record buyer actions. Sending a proposal is seller activity; the deal advances only when the buyer engages with it.

### Q2. Your won deals typically spent about six days in "Fit and timing confirmed". Using the lesson's starting rule, what age limit do you set and what happens when it is exceeded?
- [x] About 12 days, after which a task asks the owner to advance, step back or close the deal
- [ ] Six days, after which the deal is automatically marked lost
- [ ] About 60 days, to avoid annoying reps with tasks
- [ ] No limit, because every deal is different

**Why:** Roughly double the typical won-deal time gives room for normal variation while still catching stalls. The limit triggers a human decision, never an automatic loss.

### Q3. After the redesign, the age-limit task fires far more often in one stage than in any other. What is the most useful conclusion?
- [ ] The reps working that stage need to chase harder
- [ ] The age limit for that stage should be removed
- [ ] Those deals should all be moved forward to clear the backlog
- [x] Something in the process at that stage is failing to produce the buyer evidence, and that is worth investigating

**Why:** A concentration of stalls in one stage points to a process gap, such as the wrong person in the meeting, more than to individual effort.
