---
id: "marketing-automation/chat-qualify-and-route-in-real-time"
title: "Use Chat to Qualify and Route in Real Time Without Trapping People in a Bot"
track: "marketing-automation"
module: 6
order: 4
level: "intermediate"
summary: "Design a website chat that sends each question to a script, an AI agent or a person, always offers a human exit, saves answers to the CRM and is judged by two numbers."
objectives:
  - "Sort chat questions between a scripted flow, an AI agent and a person using a decision rule"
  - "Design a handoff that passes context and tells the visitor honestly what happens next"
  - "Map chat answers to CRM fields and track chat-to-booked rate and handoff abandonment"
builds_on:
  - "David Cancel and Dave Gerhardt — Conversational Marketing: real-time conversations that qualify and route buyers while they are on the site"
tags: ["chat", "conversational-marketing", "ai-agents", "lead-routing", "human-handoff"]
updated: "2026-12"
---

## The Core Idea

Chat earns its place when it gets a ready buyer to the right person faster than a form could. It loses its place the moment a visitor feels stuck talking to software that cannot help and will not let them leave. Design the exits and the handoff first; the clever answers come second.

## The Baseline

In *Conversational Marketing*, David Cancel and Dave Gerhardt argue that the standard lead process makes buyers wait at exactly the moment they are most interested: fill in a form, then wait for an email, then wait for a call. Their alternative is to open a conversation while the person is still on the site. A chat widget, staffed by people and helped by simple bots, greets the visitor, asks a few qualifying questions, and either books a meeting with the right salesperson or connects them live. The conversation itself is the qualifying mechanism, and bots are there to get people to humans faster, not to replace them.

## The Upgrade

The original playbook assumed bots that followed a fixed decision tree. Chat tools now include AI agents that write free-form answers from your documentation. That makes chat far more capable, and it adds new ways to fail: a confident wrong answer about price, a loop of apologies, a visitor who cannot tell whether anyone is there. Five additions bring the playbook up to date.

### 1. A three-way rule for who answers

For each type of question visitors ask, check two things: can a wrong answer cost money or trust, and is the right answer the same for everyone?

| Question type | Wrong answer is costly? | Same answer for everyone? | Send to |
| --- | --- | --- | --- |
| Qualifying and routing ("how many employees?") | No | Fixed options | **Scripted flow** |
| Product and how-to questions covered in your docs | Low | Yes, documented | **AI agent** |
| Pricing exceptions, contract terms, complaints, anything legal or account-specific | Yes | No | **Person** |
| Anything the AI agent cannot ground in a source | Unknown | Unknown | **Person** |

Scripts suit qualifying because fixed choices produce clean data. AI agents suit breadth. People suit judgment and accountability.

### 2. A human exit at every step

Every message the visitor sees includes a visible way to reach a person, and typing something like "agent" or "human" always works. Add an automatic exit as well: after two answers the visitor marks unhelpful, or two rephrasings of the same question, the chat offers a person without being asked.

### 3. Plain disclosure

The first message says the assistant is automated. No human names, no fake typing delay, no photo of a staff member on a bot. When a person joins, say so.

### 4. Answers go to fields, not just a transcript

A transcript attached to a contact is hard to route on and hard to report on. Each qualifying answer writes to a named CRM field with fixed values, and the handoff carries a short summary so nobody asks the visitor to repeat themselves.

### 5. Two measures

- **Chat-to-booked rate** = meetings booked or live conversations completed, divided by chats where the visitor sent at least one message.
- **Abandonment at handoff** = visitors who left after asking for or being offered a person but before one responded, divided by all handoffs.

The second number shows whether your human exit actually works.

### The handoff script

```text
During staffed hours:
"I'm connecting you with [role]. They can see what you've told me,
so you won't need to repeat it. Typical wait right now: about __ minutes."

Outside staffed hours:
"Our team is offline until [time, time zone]. You can book a slot
here: [link], or leave your email and [role] will reply by [time]."
```

Only show a wait time you actually measure.

## How to Apply It

1. **Pull your last 100 chat or inquiry questions** and group them into types.
2. **Run each type through the three-way rule** and write the assignment in a table.
3. **Write a scripted qualifier of three or four questions** with button answers, and map each to a CRM field.
4. **Limit the AI agent to documented sources** and give it a list of topics it must hand off.
5. **Add the human exit and the automatic exit**, then write both versions of the handoff script.
6. **Test with five realistic visitors**, including one angry customer and one who types "talk to a person" as the first message.
7. **Review both measures every two weeks** and read ten abandoned handoff transcripts each time.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tallybook sells expense-reporting software to companies with 10 to 200 employees. Visitors often closed its long decision-tree chat at the fourth question, so the marketing lead, Jonas, rebuilds it. The opening message reads: "Hi, I'm Tallybook's automated assistant. I can answer product questions or get you to our team. You can ask for a person at any time."

The scripted qualifier asks three things, each with buttons: employee count (`employee_band`), how they handle expenses today (`current_solution`), and when they want to switch (`switch_timeframe`). Routing rule: 50 or more employees and a timeframe within three months gets a live sales handoff during staffed hours; everyone else is offered a demo booking link and can keep asking questions.

The AI agent answers from the help center. It must hand off any question about discounts, contract length, the tax treatment of an expense in a specific jurisdiction, or a reimbursement error on an existing account.

After six weeks, 420 visitors have sent at least one message and 63 have booked or completed a sales conversation, a chat-to-booked rate of 15 percent. Of 90 handoffs, 27 were abandoned, or 30 percent. Reading the transcripts, Jonas finds most abandoned handoffs happened around lunchtime, when one salesperson covered chat alone. He adds a second person to that hour and switches to the offline script whenever nobody has accepted a chat within three minutes.

## Common Mistakes

- **Hiding the human option to "deflect" conversations.** A deflected buyer is a lost buyer. Keep the exit visible and measure abandonment.
- **Letting the AI agent discuss price exceptions or commitments.** Route anything costly-if-wrong to a person.
- **Saving only the transcript.** Write answers to fields so routing and reporting can use them.
- **Promising a live person you do not have.** Outside staffed hours, say so and offer booking.

## Action Step

Open your own site chat in a private browser window. Type a pricing-exception question, then type "can I talk to a person?" Time how long it takes to reach someone or get an honest offline message, and note whether you had to repeat anything. Write the two fixes that would have saved you the most time.

## Quiz

### Q1. A visitor asks the chat whether you can waive the setup fee for a two-year commitment. Where should this go?
- [ ] The scripted flow, with a button for "yes" or "no"
- [ ] The AI agent, since it has the published pricing page as a source and can quote the standard fees from it
- [x] A person, because a wrong answer is costly and the right answer depends on the deal
- [ ] A form, so sales can reply by email later

**Why:** Pricing exceptions fail both tests in the rule: errors cost money or trust, and the answer is not the same for everyone. That is a human question.

### Q2. Chat-to-booked rate is healthy, but abandonment at handoff is 45 percent. What does that tell you?
- [ ] The qualifying questions are too easy
- [x] Visitors who want a person are leaving before one arrives, so staffing or the offline path needs work
- [ ] The AI agent should handle more questions to reduce handoffs
- [ ] The chat widget should be hidden on high-traffic pages

**Why:** High handoff abandonment means the human exit is not delivering a human in time. Fix coverage, wait-time honesty or the offline alternative.

### Q3. Why store chat qualifying answers in CRM fields with fixed values instead of relying on the transcript?
- [ ] Transcripts cannot be saved in most tools
- [ ] Fixed values make the chat feel more personal
- [ ] It removes the need for a human handoff
- [x] Fields can drive routing, scoring and reports, and spare the visitor from repeating themselves

**Why:** Structured answers are usable by automation and by the next person in the conversation. A transcript has to be read by someone before it is useful.
