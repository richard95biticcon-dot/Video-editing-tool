---
id: "ethics-compliance/dark-pattern-funnel-audit"
title: "Audit Your Funnel for Dark Patterns Before a Customer or Regulator Does"
track: "ethics-compliance"
module: 4
order: 4
level: "intermediate"
summary: "Walk your sign-up, checkout, consent and cancellation flows as a first-time phone user, score each screen on a ten-item checklist, and leave with a fix list ordered by harm."
objectives:
  - "Recognise ten common deceptive patterns on a real screen"
  - "Run a walk-through audit of four flows and rate each finding by the money or data at risk"
  - "Produce a fix list ordered by harm, including patterns that arrived through templates, plugins and old experiments"
builds_on:
  - "Harry Brignull — coined the term dark patterns (now deceptive patterns) and catalogued the main types"
tags: ["dark-patterns", "deceptive-design", "funnel-audit", "checkout", "ux-ethics"]
updated: "2026-12"
---

## The Core Idea

A dark pattern is an interface choice that gets people to do something they did not intend: pay for something, share something, or stay subscribed. Most funnels that contain them were not designed to deceive. The patterns came in one at a time, through a theme, a plugin, or a test that "won". You find them by going through the funnel the way a stranger does.

## The Baseline

Harry Brignull, a user-experience specialist, coined the term **dark patterns** and built a public catalogue of them; he now prefers the name **deceptive patterns**. Naming the tricks made them possible to discuss, criticise and regulate.

The types he has catalogued, across versions of the list, include **sneak into basket** (an item is added that the buyer did not choose), **hidden costs** (charges revealed late in checkout), **confirmshaming** (the decline option is worded to make the user feel foolish or guilty), **trick wording** (confusing language that leads to the wrong choice), **preselection** (a default that favours the seller) and **hard to cancel** (joining is easy, leaving is an obstacle course).

Regulators in several countries now use this vocabulary, and the practices can breach consumer and privacy law. The detail varies by country; this lesson is educational, not legal advice.

## The Upgrade

A catalogue is a field guide: it names a pattern once you have spotted it, and is silent on what is in your funnel today or what to fix first. The audit below is my own method built on Brignull's naming: a walk-through protocol, a ten-item checklist and a harm score.

### 1. The walk-through protocol

- Use a **phone**, in a private browsing window, logged out, on mobile data.
- Use a real card and a new email address, and **complete** each flow.
- Walk four flows: **sign-up, checkout, consent** (cookies and marketing permissions) and **cancellation or refund**.
- **Screenshot every screen**, including the emails and texts that follow.
- Ask someone outside marketing to do the walk as well. You know where the small print is; they do not.

### 2. The ten-item checklist

My adaptation: six types from Brignull's catalogue named above, plus four more that are widely recognised in design practice and in current catalogues of deceptive patterns. Score every screenshot against all ten.

| # | Pattern | What to look for |
| --- | --- | --- |
| 1 | Sneak into basket | Anything in the order the user did not add |
| 2 | Hidden costs | A total higher than the first price shown |
| 3 | Preselection | A ticked box or chosen option that costs money or shares data |
| 4 | Confirmshaming | A decline link that insults or guilts |
| 5 | Trick wording | Double negatives; a tick that means "no" |
| 6 | Visual interference | The decline or cheaper option is faint, tiny or below the fold |
| 7 | Fake urgency or social proof | Timers, stock counts or activity notices with nothing behind them |
| 8 | Forced action | An account, app install or data field demanded for something that does not need it |
| 9 | Nagging | The same request repeated after a clear no |
| 10 | Hard to cancel | Leaving takes more steps, or a different channel, than joining |

### 3. The harm score

For each finding:

- **Stake (1 to 3):** 1 = annoyance only; 2 = a one-off charge or a marketing permission; 3 = a recurring charge, or personal data shared with third parties.
- **Reach (1 to 3):** 1 = few users see it; 2 = a sizeable minority; 3 = nearly everyone in that flow.

**Harm = stake x reach.** Sort from highest to lowest. Scores of 6 or 9 are fixed first, whatever the conversion data says. Record the **source** of each finding (theme, plugin, experiment, deliberate decision), because the source tells you what else to check.

## How to Apply It

1. **Book 90 minutes** and one outside walker.
2. **Walk the four flows** on a phone and save numbered screenshots.
3. **Score each screenshot** against the ten items. Log each hit: flow, screen, pattern, what happens.
4. **Rate stake and reach**, multiply, and sort.
5. **Trace each finding to its source** in theme settings, the plugin list and the experiment log.
6. **Write the fix** for each as a specific change with an owner and a date, and re-walk the flow after release.

## Worked Example

*Hypothetical business; numbers are illustrative.* Mossgate Nursery sells garden plants online and runs a Plant Club membership at $9 a month. The marketing lead and a friend with no connection to the business each walk the four flows on a phone. Their combined log:

| Finding | Pattern | Stake | Reach | Harm | Source |
| --- | --- | --- | --- | --- | --- |
| Cancelling the Plant Club requires a phone call in office hours; joining took two taps | 10 | 3 | 3 | 9 | Deliberate decision, three years old |
| Cookie banner: large green "Accept all", grey text link for "Manage" | 6 | 3 | 3 | 9 | Consent plugin default |
| "Plant care guarantee, $3.50" pre-ticked in the basket | 1 and 3 | 2 | 3 | 6 | Growth experiment; the test ended and the winning variant stayed |
| Newsletter box reads "Untick if you would prefer not to miss offers" | 5 | 2 | 3 | 6 | Theme default |
| Discount pop-up decline link: "No thanks, I like paying full price" | 4 | 1 | 3 | 3 | Pop-up plugin template |
| Review request emailed four times after an order | 9 | 1 | 2 | 2 | Review plugin setting |

The team had been debating the pop-up wording, which scores 3. The audit puts two findings at 9 ahead of it. The fix list, in order:

1. Add an online "Cancel membership" button in the account page, confirmed in two taps. Owner: operations.
2. Give "Reject all" the same size, colour and position as "Accept all".
3. Untick the care guarantee and show its price next to the box.
4. Rewrite the newsletter box as "Send me offers by email", unticked.
5. Change the decline link to "No thanks".
6. Cut the review request to one email and one reminder.

Five of the six came from defaults, plugin settings or a forgotten test. The nursery adds a standing rule: whenever a plugin is installed or an experiment ends, the affected flow is re-walked.

## Common Mistakes

- **Auditing on a desktop while logged in.** You skip the screens new users see and the small-screen layout where decline options vanish. Use a phone, logged out.
- **Stopping at the purchase.** Cancellation and consent hold the highest stakes. Walk all four flows.
- **Ranking by how embarrassing a pattern looks.** Confirmshaming is easy to spot and usually low harm. Rank by stake times reach.
- **Excusing a pattern because a test favoured it.** Tricking people often lifts a short-term number. A harm score of 6 or more overrides the test result.

## Action Step

Take out your phone, open a private window and go through your own cancellation or refund flow from start to finish. Count the steps, compare the number with your sign-up flow, screenshot each screen, and write down every checklist item you hit with a stake and reach score.

## Quiz

### Q1. An audit finds two issues: a guilt-tripping decline link on a pop-up seen by every visitor, and a pre-ticked $4 monthly add-on in checkout seen by every buyer. Which is fixed first under the harm score?
- [ ] The decline link, because more people see it
- [x] The pre-ticked add-on, because a recurring charge is the top stake
- [ ] Neither, until an A/B test shows which of the two is costing more conversions
- [ ] Both are equal, since each affects everyone in its flow

**Why:** Reach is 3 for both within their flows, but the add-on's stake is 3 against 1, giving 9 versus 3. The list is ordered by harm, not by visibility.

### Q2. Why does the protocol ask for someone outside the marketing team to walk the flows too?
- [ ] To share the workload across departments
- [ ] Because outsiders usually know more about design law and consumer regulation
- [ ] So that the audit is finished faster
- [x] Because the people who built the funnel no longer notice what is hidden

**Why:** Familiarity hides the patterns. A first-time user's confusion is the evidence the audit is trying to capture.

### Q3. A team discovers a pre-ticked insurance box that nobody remembers approving; it was the winning variant of an experiment two years ago. What does the audit say to do beyond unticking it?
- [x] Record the source and re-walk the affected flow whenever an experiment ends or a plugin is added
- [ ] Re-run the experiment to confirm it still wins
- [ ] Leave it ticked for existing customers only
- [ ] Remove experiments from the business altogether

**Why:** The source shows how patterns enter unnoticed. A standing re-walk rule catches the next one, and experiments remain useful when their winners are checked against the checklist.
