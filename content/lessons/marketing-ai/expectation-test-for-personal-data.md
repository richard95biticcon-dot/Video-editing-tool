---
id: "marketing-ai/expectation-test-for-personal-data"
title: "The Expectation Test: Personalize With Data People Knowingly Gave You"
track: "marketing-ai"
module: 6
order: 3
level: "intermediate"
summary: "Sort every data point in a personalized message into volunteered, observed or inferred, then apply three questions that remove anything a recipient would find intrusive."
objectives:
  - "Classify each data point behind a personalized message as volunteered, observed or inferred"
  - "Apply the three-question expectation test and decide whether to use, generalize or drop each point"
  - "Write prompt rules that stop AI from inferring or revealing sensitive traits"
builds_on:
  - "Seth Godin — Permission Marketing: messages earn attention when they are anticipated, personal and relevant"
  - "Helen Nissenbaum — Privacy in Context: information carries the norms of the setting it was shared in"
tags: ["personalization", "privacy", "permission-marketing", "customer-data", "trust"]
updated: "2026-12"
---

## The Core Idea

A message feels personal when it uses what someone told you, and intrusive when it reveals what you worked out about them. AI widens the gap between those two, because it can assemble and infer far more than any customer knowingly handed over. Screen each data point before it reaches the message, not after the complaint.

## The Baseline

In *Permission Marketing*, Seth Godin set permission against interruption. Instead of buying attention from strangers, you earn the right to keep talking to people who have agreed to hear from you. He described the messages that result as **anticipated** (people expect them), **personal** (they relate to the individual) and **relevant** (they are about something the person cares about). Permission is granted in steps and can be withdrawn at any time, so each message has to be worth receiving.

## The Upgrade

Godin's three words were written when "personal" mostly meant using what a customer had told you. Today a model can read a purchase history, a support thread and a public profile and produce a confident guess about someone's income, health, relationship or state of mind. Use that guess and the message is certainly personal. It is no longer anticipated, which is the word that protected the customer.

Helen Nissenbaum's work on privacy supplies the missing piece. Her idea of contextual integrity holds that information is shared under the norms of a particular setting, and that harm comes from moving it into a setting where those norms do not apply. A delivery address given for shipping is not an invitation to comment on the neighbourhood.

Put the two together and you get a screen with two parts.

### Part 1: classify the data

| Class | Definition | Default rule |
| --- | --- | --- |
| **Volunteered** | The person typed, said or selected it for you | Use for the purpose it was given |
| **Observed** | You recorded their behavior with your own product, site or emails | Use in general terms, only where a reasonable customer would expect you to have noticed |
| **Inferred** | You or a model derived it from other data | May shape which message is chosen; is never stated to the person. Sensitive inferences are not made at all |

Sensitive means health, pregnancy, finances, religion, sexuality, ethnicity, immigration status, relationship breakdown, bereavement and anything similar. Many privacy laws give some of these special protection, and the categories and rules differ by country. This lesson is educational, not legal advice; check the rules where your customers live.

### Part 2: the three questions

Ask them of every data point that would appear in, or steer, the message.

1. **Did they give it to us?** If not, it is observed or inferred and the stricter rule applies.
2. **Would they expect this use?** Judge by the setting in which you got it, not by what your privacy policy technically permits.
3. **Would we be comfortable telling them how we knew?** Write the sentence out: "We know this because…". If you would not print that sentence under the message, do not use the data.

Three yeses: use it. A no on question 2 or 3: **generalize** (say less than you know) or **drop** it.

### Carry the rule into the prompt

```text
Use only these fields: [list].
Do not state or imply anything about the recipient that is not in these fields.
Do not infer health, finances, family circumstances or emotional state.
Refer to browsing or usage only in general terms, never with times, counts or sequences.
If a field is empty, write the sentence without it.
```

## How to Apply It

1. **List every field** that feeds the message or the choice of who receives it, including anything a model is asked to derive.
2. **Label each one** V, O or I. If you are unsure whether a customer supplied it, treat it as observed.
3. **Run the three questions** and write the "we know this because" sentence for each field.
4. **Decide: use, generalize or drop.** Strike every sensitive inference outright, and remove the step that produces it.
5. **Restrict the model's inputs.** Pass only approved fields. A model cannot leak data it was never given.
6. **Add the prompt rules** above and read a sample of output looking specifically for things the recipient never told you.
7. **Offer the door.** Where personalization rests on observed data, tell people plainly and let them switch it off.

## Worked Example

*Hypothetical business; details are illustrative.* Burrow and Bowl sells pet food on subscription. It plans an AI-written monthly email for each of 9,000 subscribers and feeds the model the whole customer record. A test batch produces this line: "We noticed you paused Biscuit's senior joint formula after eleven years together — we're so sorry for your loss."

The pet may have died. Or the owner switched brands. Either way the customer never told the company anything. The team runs the screen.

| Data point | Class | "We know this because…" | Decision |
| --- | --- | --- | --- |
| Pet's name and species | V | You entered it at sign-up | Use |
| Current food and delivery schedule | V | You chose it | Use |
| Skipped two deliveries | O | Our order system shows it | Generalize: offer an easy way to adjust or pause, no commentary |
| Pet has probably died | I, sensitive | We guessed from your orders | Drop; stop generating it |
| Switched to cheapest plan, so money is tight | I, sensitive | We guessed from your plan change | Drop |
| Browsed puppy food six times this week | O | We tracked your page views | Generalize: show the puppy range in the email, without saying why |

The model now receives four fields instead of the full record. Subscribers who skip deliveries get a plain message: change, pause or cancel in one click, no reason required. The account page gains a "tell us what's changed" option, so anything personal the company knows next time will be something the customer chose to share.

## Common Mistakes

- **Treating "legal" as "expected".** Consent buried in a policy does not make a use feel anticipated. Apply question 2 honestly.
- **Reciting observed behavior back in detail.** "You viewed this three times last night" is accurate and unsettling. Act on it quietly or generalize.
- **Giving the model the whole record "for context".** Pass only the approved fields.
- **Assuming a correct inference is a safe one.** Being right about someone's pregnancy or debt is worse, not better, when they did not tell you.
- **Enriching from outside sources without saying so.** Data pulled from social profiles or brokers fails question 1 and usually question 3.

## Action Step

Open one personalized message you send now and list every data point it relies on, including the rule that selects recipients. Label each V, O or I and write the "we know this because" sentence beside it. Mark each one use, generalize or drop, and make the change to at least one.

## Quiz

### Q1. A fitness app's model flags users whose logged runs have stopped for six weeks and drafts: "Recovering from an injury? Here's a gentle plan." How should the screen treat this?
- [ ] Use it, because the run data is the user's own
- [x] Drop the injury guess and send a neutral restart message that does not speculate
- [ ] Keep it but add "we may be wrong"
- [ ] Use it only for users over forty

**Why:** The gap is observed data; the injury is a sensitive inference about health. The neutral message uses what you know without stating what you guessed.

### Q2. Which data point is safest to state directly in a message?
- [ ] The time of day a customer usually opens your emails
- [ ] A model's estimate of their household income
- [ ] Their employer, found on a public profile
- [x] The delivery day they selected in their account

**Why:** It is volunteered and being used for the purpose it was given, so it passes all three questions.

### Q3. Your team argues that a use of browsing data is fine because the privacy policy covers it. What does the expectation test add?
- [x] Whether a reasonable customer would anticipate that use and whether you would explain openly how you knew
- [ ] Nothing; policy coverage settles the question
- [ ] A requirement to remove all observed data
- [ ] A rule that only names may be used

**Why:** Policy coverage answers a legal question. The test asks about the customer's experience, which is what determines whether the message builds or costs trust.
