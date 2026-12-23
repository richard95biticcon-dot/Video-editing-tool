---
id: "marketing-ai/autonomy-ladder-for-marketing-agents"
title: "The Autonomy Ladder: Decide How Much an AI Agent May Do Without You"
track: "marketing-ai"
module: 7
order: 4
level: "advanced"
summary: "Give every agent task a rung on a four-level autonomy ladder, with logged passes required to move up, automatic demotion on failure and a short list of actions that always need approval."
objectives:
  - "Assign each agent task one of four autonomy rungs based on its record on that specific task"
  - "Set promotion and demotion rules that depend on logged evidence instead of confidence"
  - "Define the irreversible actions that stay approval-only whatever the track record"
builds_on:
  - "Andy Grove — High Output Management: task-relevant maturity, matching supervision to demonstrated experience with a specific task"
tags: ["ai-agents", "autonomy", "supervision", "task-relevant-maturity", "approval-rules"]
updated: "2026-12"
---

## The Core Idea

Whether to trust an AI agent is the wrong question, because the answer differs for every task it does. Trust is earned one task at a time, by a record you can point to, and it is lost the same way. Some actions never qualify for full trust, because no track record makes a mistake in them cheap.

## The Baseline

In *High Output Management*, Andy Grove describes **task-relevant maturity**: how much experience and demonstrated competence a person has with the particular task in front of them. His point is that there is no single correct management style. Someone new to a task needs structure and specific instructions about what to do, when and how. As they show they can handle it, the manager shifts toward support and two-way discussion. Once their record is strong, the manager agrees objectives and monitors from a distance.

Two details matter most. The maturity belongs to the task, not the person: a strong performer handed something unfamiliar needs close supervision again. And close supervision of a beginner is not distrust. It is the manager doing the job properly.

## The Upgrade

It is tempting to set an agent's autonomy by how impressive it seemed in a trial, then leave it there. Grove's principle becomes usable when each level is defined, movement between levels follows a rule, and some actions are excluded altogether.

### The four rungs

| Rung | The agent | You |
| --- | --- | --- |
| 1. Drafts only | Produces output and takes no action | Do everything with the draft yourself |
| 2. Acts after approval | Prepares the action and waits | Approve or reject each one |
| 3. Acts, spot-checked | Acts on its own | Review a fixed sample on a schedule |
| 4. Acts alone | Acts on its own | Review exceptions and the log |

Rung 4 is open only to tasks that are **reversible** (you can undo the action completely) and **low-stakes** (an error reaches no customer and costs no money).

### Promotion and demotion

Every task starts on rung 1 and keeps a log: date, input, what the agent produced and a pass or fail against criteria written before the first run.

```text
PROMOTION  A task moves up one rung after N consecutive logged
           passes at its current rung. Set N before you start.
           Starting points: 10 for rung 1 to 2, 20 for rung 2 to 3,
           30 for rung 3 to 4. Raise N for higher-stakes tasks.

DEMOTION   One fail: down one rung, pass count back to zero.
           A fail that reached a customer, cost money or broke a
           rule: straight to rung 1, with a written cause before
           any new runs count.

RESET      A new model, a rewritten prompt, a new tool or a new
           kind of input: down one rung, count back to zero.
```

The starting numbers are judgment calls, not benchmarks. What matters is that N is fixed before you see results, that passes are consecutive, and that demotion is automatic so nobody has to argue for it after an incident.

The reset rule is Grove's task-specific point applied to software. An agent on a changed model or prompt is a different worker on that task, and its old record does not transfer.

### The approval-only list

Three kinds of action are capped at rung 2 no matter how long the run of passes:

- **Spending money:** raising budgets, launching paid campaigns, buying anything.
- **Messaging customers or prospects:** emails, texts, direct messages, replies.
- **Publishing under the brand name:** posts, pages, public review responses.

These share one property. They cannot be fully taken back, and the cost of a rare bad error is far larger than the minutes saved by skipping approval. A long clean record lowers the chance of an error. It does nothing to the size of one.

## How to Apply It

1. **List every task the agent does** as a separate line. "Handles reviews" is several tasks: reading, tagging, drafting replies and posting them.
2. **Mark each line** reversible or not, and customer-facing or not. Any line on the approval-only list gets a ceiling of rung 2.
3. **Write pass criteria** for each task before looking at more output.
4. **Start everything on rung 1** unless you already hold a log that meets the promotion rule.
5. **Set N for each promotion** and write it next to the task.
6. **Log every run** with a pass or fail. For rung 3, fix the sample in advance, such as every fifth action.
7. **Apply demotion and reset the day they are triggered**, and review the whole ladder monthly.

## Worked Example

*Hypothetical business; details are illustrative.* Wickfield is an online shop for candle-making supplies, run by two people. The owner, Priya, has set up an agent with access to the support inbox, the review platform and the ad account reports. It had been posting replies to reviews unreviewed until it told an unhappy customer a refund was on its way when none had been approved.

Priya splits the work into four tasks and builds a ladder.

| Task | Reversible | Ceiling | Current rung | Evidence |
| --- | --- | --- | --- | --- |
| Tag incoming support emails by topic | Yes | 4 | 3 | 20 consecutive passes at rung 2; now checking every fifth tag |
| Weekly ad performance summary for Priya | Yes, internal | 4 | 2 | 6 of the 20 passes needed; one earlier fail for a wrong date range |
| Draft replies to product reviews | Not once posted | 2 | 2 | 10 consecutive passes at rung 1; Priya approves each before posting |
| Suggest ad budget changes | No, spends money | 2 | 1 | New task; suggestions only |

Her pass criteria for review replies: no promise of a refund, replacement or timeline; usage advice matches the product safety sheet; the reply addresses what the reviewer actually said.

Three weeks later Priya moves to a newer model. Under the reset rule, every task drops one rung with its count at zero: email tagging to rung 2, the ad summary and review replies to rung 1. Budget suggestions, already on rung 1, restart their count. Tagging climbs back within a month. Review replies return to rung 2 after ten clean drafts and stay there permanently, which costs her a few minutes a day.

## Common Mistakes

- **One autonomy setting for the whole agent.** Rate each task separately, since a record on one says nothing about another.
- **Counting passes that were not consecutive.** Eighteen of twenty is a fail rate you have not explained. The count restarts after any fail.
- **Promoting after a good week.** Set N first and wait for it, however good the outputs look.
- **Treating demotion as punishment to be avoided.** It is the system working. Apply it the same day.
- **Granting an exception to the approval-only list for a busy period.** Busy periods are when errors are least likely to be noticed. Keep the list fixed.

## Action Step

Write down every task one of your AI agents or automations performs, one per line. Next to each, write its current rung, whether it is reversible and the evidence you hold for that rung. Circle any task sitting above rung 2 with no log, and move it down today.

## Quiz

### Q1. An agent has drafted and sent 60 consecutive correct replies to customer enquiries under your approval. It asks nothing of you but a click each time. What rung should this task be on?
- [ ] Rung 4, because the record is far beyond any promotion threshold
- [ ] Rung 3, with a spot-check of every tenth reply
- [x] Rung 2, because messaging customers is on the approval-only list
- [ ] Rung 1, until the record reaches 100

**Why:** Messaging customers is capped at rung 2 whatever the track record. A clean record lowers the chance of an error, not the cost of one.

### Q2. A task on rung 3 has 25 consecutive passes toward the 30 needed for rung 4. You rewrite its prompt to handle a new product line. What happens to the task?
- [ ] It keeps its 25 passes, because the task is the same
- [x] It drops to rung 2 and its count returns to zero
- [ ] It is promoted, because the new prompt is an improvement
- [ ] It drops to rung 1 permanently

**Why:** The reset rule treats a rewritten prompt as a different worker on the task. The earlier record was earned by a system that no longer exists.

### Q3. A colleague says close review of every output from a new reporting agent is a waste, since the agent is clearly very capable. Which reply follows from Grove's principle?
- [ ] Agree, because capable workers should be left alone
- [ ] Review everything it ever does, because software cannot be trusted
- [ ] Skip the log, but check the reports when something looks odd
- [x] Capability in general is not a record on this task, so it starts supervised and earns less supervision through logged passes

**Why:** Task-relevant maturity belongs to the specific task. Supervision is set by demonstrated results on it and loosens as the evidence builds.
