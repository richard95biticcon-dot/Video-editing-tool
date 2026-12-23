---
id: "marketing-automation/self-qualification-questions"
title: "Let Leads Qualify Themselves by Asking Instead of Guessing From Clicks"
track: "marketing-automation"
module: 5
order: 2
level: "intermediate"
summary: "Write three or four qualifying questions, store each answer in a CRM field with a route attached, and watch completion rate so the questions never cost more leads than they sort."
objectives:
  - "Turn the five-star prospect criteria into questions a lead can answer in under a minute"
  - "Map every answer option to a CRM field value and a routing action"
  - "Use form completion rate to decide whether each added question earns its place"
builds_on:
  - "Dean Jackson — the five-star prospect: willing to engage in a dialogue, friendly and cooperative, knows what they want, knows when they want it, and would like your help"
tags: ["qualification", "lead-forms", "declared-data", "lead-routing", "small-business"]
updated: "2026-12"
---

## The Core Idea

If you get forty inquiries a month, behavioral scoring is guesswork: there are too few leads and too few clicks for patterns to mean anything. The reliable alternative is to ask. A few well-chosen questions let people tell you what they want and when, and an answer someone typed is better evidence than any number of page views.

## The Baseline

Dean Jackson describes the lead worth your time as a **five-star prospect**. The five stars are that the person is willing to engage in a dialogue, is friendly and cooperative, knows what they want, knows when they want it, and would like your help getting it.

Two things make this definition useful. First, none of the stars is about demographics or budget; they are all about how the person behaves in a conversation. Second, the stars are discovered by talking. You send a short, low-pressure question, and the reply sorts people for you. Those who answer are in a dialogue; those who answer clearly know what they want. Nobody is pushed or chased.

Jackson teaches this mainly as an email conversation carried on by a person. That works well and takes time, which is where most small teams drop it.

## The Upgrade

Three of the five stars can be captured automatically at the moment of inquiry, as **declared data**: information the lead states themselves, as opposed to data you infer from behavior. The other two (friendly and cooperative, willing to engage) show up only in conversation, so leave them to people.

The tool is a **question-field-route table**. Every question you ask must fill in all four columns, or it does not go on the form.

| Star | Question | CRM field | Route |
| --- | --- | --- | --- |
| Knows what they want | "What do you need help with?" (3-5 options plus "Not sure yet") | Declared need | Chooses the owner and the first reply template |
| Knows when | "When would you like this done?" (ranges, plus "Just researching") | Declared timeline | Sets priority and response-time target |
| Would like your help | "What would be most useful next?" (call, written estimate, send me information) | Requested next step | Books, assigns a task or starts nurture |

Three rules keep it honest.

**Offer an exit on every question.** "Not sure yet" and "Just researching" are valuable answers. Without them, uncertain people pick something at random and pollute your data.

**Use ranges and choices, not open text.** A picklist can drive a route. A sentence cannot, at least not without someone reading it.

**Price each question in lost leads.** Every added question may reduce the share of people who finish the form. Record completion rate (submissions divided by form starts, or by page visits if your tool cannot count starts) for two weeks before a change and two weeks after. The decision rule: keep a question only if the number of sales-ready leads you receive goes up or holds steady while wasted first calls go down. If completion falls and the answers are not changing who gets called, remove the question or move it to the first automated reply, where it costs nothing: "Thanks, one quick question so I send the right thing: when are you hoping to start?"

Never punish an answer. "Just researching" should get a helpful, slower path, not silence. And do not ask anything you will not use; a question whose answer changes nothing is a tax on the lead.

## How to Apply It

1. **Write down your two most common wasted calls.** Each one names a question you should have asked earlier.
2. **Draft three questions**, one each for need, timing and next step. Add a fourth only if a hard constraint exists, such as a service area.
3. **Write the answer options** as mutually exclusive choices, each with an exit option.
4. **Create one CRM field per question** as a picklist whose values match the options exactly.
5. **Attach a route to every value**: owner, priority, and which automation starts. No value may lead nowhere.
6. **Note your current completion rate**, then add the questions one at a time, two weeks apart.
7. **Review monthly**: completion rate, share of leads per answer, and conversion to booked work per answer.

## Worked Example

*Hypothetical business; numbers are illustrative.* Harbour and Oak is a four-person kitchen remodeling firm. Its form asks for name, email, phone and a free-text message. About 50 people a month submit it, and the owner calls every one. Roughly half turn out to live outside the service area, want a single countertop replaced, or are a year away from doing anything.

The owner adds three questions, one every two weeks:

- "What are you planning?" Full kitchen remodel / Cabinets and counters only / Small repair or single item / Not sure yet
- "When would you like work to begin?" Within 3 months / 3 to 6 months / Later than 6 months / Just gathering ideas
- "Which area is the home in?" The four counties served / Somewhere else

Routes: a full remodel or cabinets-and-counters job starting within six months, in area, creates a same-day call task for the owner. "Later than 6 months" and "Just gathering ideas" start a monthly email of finished projects with a revisit date. "Small repair" and "Somewhere else" get an honest automated reply explaining the firm does not take that work, with a suggestion for what kind of tradesperson to look for.

With all three in place, completion has dropped from 6.0 percent of page visitors to 5.2 percent, so 50 monthly leads become about 43. Of those, 21 land in the same-day route, close to the number of worthwhile calls the owner was finding before by phoning all 50. He keeps all three questions and gets back about thirty calls a month.

## Common Mistakes

- **Asking for budget as the first question.** Many people do not know it yet and abandon the form. Ask scope and timing; budget follows from scope.
- **Leaving out the exit option.** Forced choices produce false answers. Add "Not sure yet."
- **Storing answers in a notes field.** Notes cannot trigger a route. Use picklists.
- **Treating slow-timeline answers as rejects.** Route them to nurture with a revisit date instead of dropping them.
- **Adding four questions at once.** You will not know which one cost you leads. Add one at a time.

## Action Step

Copy the question-field-route table and fill it in for your business: three questions, the exact answer options, the CRM field for each, and the route for every option. Check that each option has a route. If you cannot say what an answer would change, cross the question out.

## Quiz

### Q1. You add a timeline question and form completion falls slightly, but the number of leads you actually want to call stays the same and wasted calls drop sharply. What do you do?
- [ ] Remove the question, because any drop in completion is a loss
- [x] Keep it, because sales-ready leads held steady while wasted effort fell
- [ ] Make the question optional and stop routing on it
- [ ] Add two more questions while the form is being changed anyway

**Why:** The decision rule compares sales-ready leads and wasted calls, not raw submissions. Losing only leads you would not have served is the intended effect.

### Q2. A business receives about thirty inquiries a month. Why is asking questions more dependable for it than behavioral scoring?
- [ ] Behavioral scoring is banned for small businesses
- [ ] Questions always raise form completion
- [ ] Clicks can never show interest
- [x] With so few leads and actions, behavior patterns are too thin to trust, while a stated answer is direct evidence

**Why:** Scoring from behavior needs volume to separate signal from noise. Declared answers work with any number of leads.

### Q3. Which question belongs on the form under the rule that every question needs a field and a route?
- [x] "When would you like to start?" with ranges that set call priority
- [ ] "Tell us about yourself" as an open text box
- [ ] "How did you find our website design?" with a star rating
- [ ] "What is your job title?" when title changes nothing about who responds or how

**Why:** Only the timeline question has answer options that can be stored as a picklist and that change what happens next.
