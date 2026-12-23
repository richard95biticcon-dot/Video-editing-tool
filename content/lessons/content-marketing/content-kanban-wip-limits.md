---
id: "content-marketing/content-kanban-wip-limits"
title: "Run Content on a Kanban Board: Limit Work in Progress and Publish Faster"
track: "content-marketing"
module: 5
order: 1
level: "intermediate"
summary: "Set up a seven-stage content board with a definition of done and a limit for each stage, then cut the days a piece takes to ship by fixing the approval queue."
objectives:
  - "Build a content board with seven stages and a written definition of done for each"
  - "Set work-in-progress limits per stage and use them to decide what to work on next"
  - "Measure cycle time and remove the approval bottleneck with a named approver and a response deadline"
builds_on:
  - "David J. Anderson — Kanban: visualise the work, limit work in progress and manage flow"
  - "Taiichi Ohno — the Toyota Production System: pull-based production signalled by kanban cards"
tags: ["content-operations", "kanban", "workflow", "cycle-time", "approvals"]
updated: "2026-12"
---

## The Core Idea

A content team's output is set by how many pieces it finishes, and the number it finishes falls as the number it has started rises. Every half-done draft takes attention, goes stale and waits on someone. Cap the amount of unfinished work, and the same people publish more, sooner.

## The Baseline

Kanban began in Toyota's factories, where Taiichi Ohno used cards to signal that a station was ready for more parts, so nothing was made until the next step could take it. David J. Anderson adapted the method for knowledge work in his book *Kanban*. Three of his practices matter most here:

- **Visualise the work.** Put every item on a board with one column per stage, so the whole queue is visible at once.
- **Limit work in progress (WIP).** Give each column a maximum number of items. When a column is full, nobody starts anything new in it.
- **Manage flow.** Watch how smoothly items move through the board, not how busy each person looks. A full calendar and a stalled board can exist together.

The result is a pull system: work enters a stage only when that stage has room. Anderson also asks teams to write their working rules down, so nobody has to guess when an item may move.

## The Upgrade

Software teams have tests that say when a task is finished. Content rarely does, which is why "it is nearly there" can last a month. Four adaptations make Kanban work for content.

### 1. Seven stages, each with a definition of done

A card moves right only when the statement for its current stage is true.

| Stage | Done when | Starting limit |
| --- | --- | --- |
| Idea | Topic, target reader and reason for doing it are written in two lines | No limit |
| Brief | The brief is complete and the approver has agreed to it | 3 |
| Draft | A full draft exists with every claim sourced; no gaps marked for later | 1 per writer |
| Edit | Structure, accuracy and voice are fixed; visuals are attached | 2 |
| Approve | The named approver has said yes in writing | 2 |
| Publish | The piece is live, its links work and it is tracked | 2 |
| Distribute | Every item in its distribution plan has gone out | 3 |

The limits are a starting point for a team of two to four. Tighten them if cards still sit; loosen one only when a column is regularly empty while the column before it is full.

### 2. Finish before you start

When a column is at its limit, the people upstream do not begin a new piece. They help clear the blockage: chase the approver, edit a colleague's draft, write the social posts for a piece in Distribute. Read the board from right to left each morning and ask what would move the card closest to done.

### 3. Cycle time is the headline metric

**Cycle time** is the number of calendar days from the brief being agreed to the piece going live. Record it for each piece and report the median each month, plus the age of the oldest card on the board. Pieces published per month tells you what happened; cycle time and oldest card tell you why.

### 4. Fix approval, the usual bottleneck

Approval stalls because it belongs to busy people outside the content team, and often to several of them at once. Two rules:

- **One named approver per piece**, written on the card at the Brief stage. Others may comment; one person decides.
- **An agreed response deadline**, for example two working days. If it passes, the content owner raises it the same day, and the full Approve column stops new drafts, which makes the cost of the delay visible to everyone.

Some teams agree that silence after the deadline counts as approval. Use that only if the approver has agreed to it in writing, and never for pieces that contain legal, pricing or customer claims.

## How to Apply It

1. **Build the board** in any tool with columns, or on a wall. Add the seven stages and paste each definition of done into the column header.
2. **Place every piece in progress** on the board, including the ones people have quietly given up on. Count them.
3. **Set the limits** from the table and mark every column that is over.
4. **Stop starting.** Open no new briefs until each column is within its limit. Park or delete the cards nobody will defend.
5. **Name an approver** on every card and agree the response deadline with each of them directly.
6. **Log two dates per piece:** brief agreed and published. Review median cycle time and oldest card once a month.

## Worked Example

*Hypothetical business; numbers are illustrative.* Loadline sells scheduling software to regional freight carriers. Its content team is a content lead, one writer and a part-time designer. The head of product approves everything.

When the lead puts all current work on a board, there are 14 pieces in progress: six in Draft, five in Approve, three elsewhere. The team published two pieces last month, and the median cycle time for the last ten was 41 days. The oldest card, a customer story, has been awaiting approval for nine weeks.

The lead applies the limits. Draft drops to one for the writer, so five drafts go back to Idea. With Approve at more than double its limit of two, nobody starts anything. Instead the lead meets the head of product, who agrees to a two-working-day deadline in exchange for a brief agreed up front and a promise that only two pieces will ever be waiting. Feature articles stay with the head of product; customer stories move to the account manager who knows the client.

Eight weeks later the board holds six cards. Median cycle time is 16 days and the team has published five pieces in each of the last two months, with no extra hours.

## Common Mistakes

- **Raising a limit the first time it hurts.** The discomfort is the signal. Clear the blockage, then decide whether the number was wrong.
- **Using the board as a status display.** If cards move without the definition of done being met, the board only decorates the old habits. Check the statement before every move.
- **Stopping the board at Publish.** A live piece nobody has distributed is still unfinished. Keep the Distribute column and its limit.
- **Counting output only.** Pieces per month can rise while old cards rot. Always report oldest card age beside it.
- **Approval by committee.** Three approvers means three queues. Collect comments from many, a decision from one.

## Action Step

List every content piece your team has started and not finished. Sort the list into the seven stages, write the count beside each stage, and circle the stage with the most cards. Then write the name of the one person who can clear that stage and send them a two-line message proposing a response deadline.

## Quiz

### Q1. Your Approve column has a limit of two and holds two pieces. The writer has just finished a draft and has a free afternoon. What should the writer do?
- [ ] Start the next brief so the afternoon is not wasted
- [ ] Move the finished draft into Approve anyway, since it is ready
- [x] Help move a card that is further along, such as chasing the approver or preparing distribution assets
- [ ] Raise the Approve limit to three for this week

**Why:** A full column means the system cannot absorb more work, so starting something new only adds to the queue. Effort is better spent on whatever moves an existing card towards done.

### Q2. A team publishes six pieces a month, up from four, but one card has sat in Edit for eleven weeks. Which metric would have exposed the problem?
- [ ] Pieces published per month
- [x] Age of the oldest card on the board
- [ ] Total number of ideas in the backlog
- [ ] Hours worked by the editor

**Why:** Output counts hide stuck items. Oldest card age, reported beside median cycle time, shows work that has stalled while everything else moves.

### Q3. Four directors each want to sign off a product article and it has waited three weeks. Which change follows the lesson?
- [x] Name one of them as approver for the piece, let the others comment, and agree a response deadline
- [ ] Publish without approval because the delay has gone on too long
- [ ] Send daily reminders to all four until each replies
- [ ] Remove the Approve stage from the board to speed things up

**Why:** Approval stalls when the decision is shared. One named decision-maker with a deadline keeps the check and removes the queue.
