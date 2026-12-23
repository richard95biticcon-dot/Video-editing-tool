---
id: "retention-ltv/effort-audit-top-contact-reasons"
title: "Make Staying Effortless: Audit the Five Reasons Customers Have to Contact You"
track: "retention-ltv"
module: 4
order: 4
level: "intermediate"
summary: "Tally why customers contact you, then remove, self-serve or pre-empt the top five reasons and track effort ratings and repeat contacts to confirm it worked."
objectives:
  - "Tally customer contacts and identify the five reasons that create the most effort"
  - "Choose whether to remove, self-serve or pre-empt each reason using a decision order"
  - "Set a rule for AI chat and track an effort rating and repeat-contact rate"
builds_on:
  - "Matthew Dixon, Nick Toman and Rick DeLisi — The Effortless Experience: reducing customer effort builds loyalty more reliably than delight"
tags: ["customer-effort", "support", "self-service", "ai-chat", "retention"]
updated: "2026-12"
---

## The Core Idea

Nearly every message a customer sends you is work they would rather not have done. A handful of reasons usually account for most of that work. Deal with those few at the source and staying with you becomes the easy option, which is what most customers want from a supplier.

## The Baseline

In *The Effortless Experience*, Matthew Dixon, Nick Toman and Rick DeLisi report on large-scale research into customer service interactions. Their central argument runs against a popular belief: going above and beyond to delight customers in service does little for loyalty, while making customers work hard to get a problem solved does a lot of damage. Service interactions, they found, are more likely to push customers away than to bind them closer.

The practical conclusions are to reduce effort instead of chasing delight, to prevent the follow-up contact by solving the next likely issue during the first one, to make self-service work well enough that customers do not have to switch channels, and to measure how easy things were. They popularized the Customer Effort Score for that purpose.

## The Upgrade

The research came from contact centers with large teams and specialist software. A business with one support inbox needs a version that fits on a page. And one thing has changed since the book: cheap AI chat can now be put in front of every customer, which can lower effort or raise it sharply.

### 1. The top-five tally

Pull your last 100 contacts from every channel: email, chat, phone, social messages, questions put to staff in person. Give each one a reason in a few words and count. Rank reasons by volume, then flag any that needed more than one contact to resolve. The top five reasons are your audit.

### 2. The decision order

For each reason, work down this list and stop at the first option that is possible:

| Order | Option | Ask | Example fix |
| --- | --- | --- | --- |
| 1 | **Remove** the cause | Why does this question exist at all? | Reword the confusing invoice line |
| 2 | **Pre-empt** it | Can we answer before they ask? | Send tracking and a delivery date unprompted |
| 3 | **Self-serve** it | Can they do it themselves in under two minutes? | A change-my-plan button |
| 4 | **Speed** it | If a person is needed, how do we answer once? | A saved reply that covers the follow-up question too |

Removal comes first because a problem that never occurs costs the customer nothing. Self-service comes third, not first: it still asks the customer to do work.

### 3. The AI chat rule

```text
An assistant must shorten the path to an answer
and never block the path to a person.
```

In practice: the option to reach a person is visible from the first message, the conversation carries over so the customer does not repeat themselves, and the assistant hands off after one failed attempt instead of looping. Run a simple check by asking your own most common question and counting the steps to a correct answer, then the steps to a person.

### 4. Two measures

- **Effort rating.** One question after an issue closes: "How easy was it to get this sorted?" on a 1 to 5 scale. Watch the share answering 1 or 2.
- **Repeat-contact rate.** The share of issues where the customer got in touch again about the same thing within seven days. This catches the effort that a single-contact rating misses.

## How to Apply It

1. **Export or copy your last 100 contacts** across all channels into one sheet.
2. **Label each with a short reason** and mark whether it took more than one contact.
3. **Rank and take the top five.**
4. **Run each through the decision order** and write the chosen fix, an owner and a date.
5. **Test any chat assistant** against the AI rule using your top five questions.
6. **Add the one-question effort rating** to your issue-closed message.
7. **Re-tally after 30 days.** A fixed reason should fall down the list; if it has not, move to the next option in the order.

## Worked Example

*Hypothetical business; numbers are illustrative.* Lockhaven rents self-storage units at two sites. Two people handle customer contact. Its last 100 contacts break down like this:

| Reason | Contacts | Needed more than one |
| --- | --- | --- |
| How do I add someone to my access list? | 24 | 9 |
| Why was I charged this amount? | 19 | 11 |
| Gate code not working | 14 | 8 |
| How do I get a copy of my rental agreement? | 11 | 2 |
| Move out or change unit | 9 | 6 |

**Access list:** the form sits three pages deep in the online account. Remove: a button on the account home page.

**Charge queries:** the invoice shows one total. Billing changes when a customer adds contents cover or moves to a larger unit, with no warning. Remove and pre-empt: itemized invoices, and a notice showing the new monthly amount at the moment the change is made.

**Gate codes:** usually a code that has not been activated yet after move-in. Pre-empt: text the code with the time it becomes active, and show its status in the online account.

**Rental agreement:** self-serve with a visible download button in the account.

**Moving out or changing unit:** these previously required an email. Self-serve: give notice or request a different unit in account settings.

The chat assistant fails the AI rule: reaching a person takes four messages. It is changed to offer a person from the start and to pass along the conversation.

After 30 days, the share of low effort ratings and the repeat-contact rate are compared with the starting figures, and the tally is run again to find the next five.

## Common Mistakes

- **Writing a help article for a problem you could delete.** Articles are option three. Ask first why the question exists.
- **Counting only tickets.** Questions asked in person, by phone or in social messages are contacts too. Tally every channel.
- **Judging AI chat by how many conversations it contains.** Containment can mean customers gave up. Check repeat contacts and effort ratings for those conversations.
- **Making cancellation the hard path.** Effort at the exit does not keep customers; it adds resentment to a decision already made.
- **Auditing once.** Fixing five reasons promotes five new ones. Re-tally on a schedule.

## Action Step

Open your support inbox and tally the last 30 contacts by reason on a sheet of paper. Circle the most common one and write which option in the decision order applies and the first change you would make.

## Quiz

### Q1. Your most common contact is customers asking where their order is. Which response follows the decision order best?
- [ ] Add an FAQ page explaining typical delivery times for each region and carrier
- [ ] Hire another support agent to answer faster
- [x] Send tracking and an expected date automatically at dispatch
- [ ] Train the chat assistant to answer delivery questions

**Why:** The cause cannot be removed, since customers will always want to know, so pre-empting is the first workable option. The other choices still leave the customer to go looking or to ask.

### Q2. Since launching an AI assistant, ticket volume has fallen 30% but repeat contacts and low effort ratings have risen. What is the most likely reading?
- [x] The assistant is deflecting customers without resolving their issues
- [ ] The assistant is working well, and customers simply dislike being sent surveys
- [ ] Customers have fewer problems than before
- [ ] The effort rating is unreliable and should be dropped

**Why:** Fewer tickets alongside more repeat contacts means people are coming back about the same issue. That pattern points to a blocked or looping path, which breaks the AI chat rule.

### Q3. A reason sits in your top five and you have written a clear help article for it, yet volume has not dropped after 30 days. What next?
- [ ] Rewrite the article with more detail and a screenshot for every step
- [ ] Accept it as a cost of doing business
- [ ] Remove the contact form so customers read the article
- [x] Go back up the decision order: remove the cause or pre-empt the question

**Why:** Self-service is the third option and still demands effort from the customer. If it has not worked, the stronger options of removing or pre-empting deserve another look.
