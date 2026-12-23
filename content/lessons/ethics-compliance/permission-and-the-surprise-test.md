---
id: "ethics-compliance/permission-and-the-surprise-test"
title: "The Surprise Test: Use Customer Data Only in Ways People Expected When They Shared It"
track: "ethics-compliance"
module: 5
order: 1
level: "beginner"
summary: "List every way you use customer data, run three questions on each, and sort the uses into expected, explain first, and do not do."
objectives:
  - "Explain why data shared in one context cannot be assumed usable in another"
  - "Run the surprise test on each pairing of a data source and a use"
  - "Sort data uses into expected, explain first, and do not do, and act on each group"
builds_on:
  - "Seth Godin — Permission Marketing: permission is a privilege that makes messages anticipated, personal and relevant"
  - "Helen Nissenbaum — Privacy in Context: contextual integrity, the idea that an information flow should match the norms of the context it came from"
tags: ["privacy", "permission", "customer-data", "contextual-integrity", "trust"]
updated: "2026-12"
---

## The Core Idea

People do not hand you data in general. They hand you a piece of information for a reason, in a setting, and they carry a quiet expectation about what happens next. When your use matches that expectation, nobody notices. When it does not, the customer feels watched, and no privacy policy repairs that feeling. So the working question is not only "are we allowed to?" but "would they be surprised?"

## The Baseline

Seth Godin's *Permission Marketing* argues that attention you have been invited to use is worth far more than attention you interrupt. He describes permission-based messages as anticipated, personal and relevant, and he treats permission as a privilege the customer can take back, not a right the marketer owns. An email address in your database is not permission. An expectation of hearing from you is.

Helen Nissenbaum, a privacy scholar, supplies the missing half in *Privacy in Context*. Her theory of **contextual integrity** says privacy is not about secret versus public. Every setting carries norms about how information should move. You tell a doctor things you would not tell an employer, and the same fact becomes a violation when it travels from one to the other. A flow of information is appropriate when it matches the norms of the context in which the information was shared.

Godin tells you what you earn when people expect to hear from you. Nissenbaum tells you why a perfectly accurate, lawfully held piece of data can still be misused.

## The Upgrade

Neither idea gives you a procedure, and a principle without one loses every argument with a targeting option that is already switched on. The surprise test is my combination of the two into a sorting tool. It is not a framework from either author.

**The unit of review is a pairing: one data source plus one use.** "Email address from the checkout" plus "order confirmation" is one pairing. The same email address plus "uploaded to an ad platform" is a different one, and gets its own verdict.

Ask three questions of each pairing:

1. **Told?** At the moment they shared it, did we say we would do this, somewhere they would actually have read?
2. **Same context?** Does this use serve the purpose they shared the data for, and stay with the parties they shared it with?
3. **Said aloud?** Could we tell this person, face to face, in one plain sentence, exactly what we are doing, without them wincing?

Then sort:

| Verdict | When | What you do |
| --- | --- | --- |
| **Expected** | Yes to all three | Carry on |
| **Explain first** | A no on Told or Same context, yes on Said aloud | Say it at the point of collection and offer a choice before you start |
| **Do not do** | A no on Said aloud, or the data came from somewhere the person never gave it to you | Stop, and delete what the use depended on |

**The sensitivity escalator.** If the data reveals anything about health, money trouble, family circumstances, precise location, or a child, move the verdict one step stricter. Expected becomes explain first. Explain first becomes do not do.

Two patterns fail this test again and again although they are widely available as product features. **Retargeting a sensitive purchase or enquiry** moves private information onto screens other people can see. **Enrichment**, which means buying extra facts about a person from a third party and attaching them to an email address, gives you data the person never chose to share with you at all.

One boundary: the test sits on top of the law, not in place of it. A use can pass and still need formal consent where you operate, and a use can be lawful and still fail. This is educational, not legal advice, and privacy rules differ by country.

## How to Apply It

1. **List your data sources.** Every place personal information enters: forms, checkout, bookings, support chat, site tracking, events, anything bought in.
2. **List your uses.** Every message, audience, report and handoff to another company that draws on that data.
3. **Write the pairings** as rows: source, data, use.
4. **Answer the three questions** for each row with yes or no. Write the Said-aloud sentence out in full; if you find yourself softening it, record a no.
5. **Apply the escalator**, then assign the verdict.
6. **Act.** Rewrite the collection point for every explain-first row. Switch off every do-not-do row and remove the data it relied on.
7. **Watch the reaction.** Track unsubscribes, spam complaints and "how did you get my details?" replies by campaign. A spike on one use is the test telling you a row was sorted too generously.

## Worked Example

*Hypothetical business; details are illustrative.* Tidewater Hearing runs two hearing-care clinics and offers a free online hearing check that emails each person their result. Its marketing lead lists eight pairings.

| Source and data | Use | Verdict |
| --- | --- | --- |
| Booking form: phone | Appointment reminder by text | Expected |
| Online check: email, result | Email the result | Expected |
| Purchase record | Reminder that a service visit is due | Expected |
| Purchase record | Request for a review after fitting | Expected |
| Online check: email | Monthly newsletter | Explain first |
| Clinical record: date of birth | Birthday discount email | Explain first |
| Online check: email list | Upload to a social platform for ads | Do not do |
| Any email | Buy age and income data to pick who is shown premium devices | Do not do |

Four expected, two explain first, two do not do.

The newsletter would be an ordinary explain-first case anywhere. The birthday email looked harmless, but the date came from a clinical record, so the escalator moved it up from expected. The ad upload failed Said aloud: nobody at the clinic would tell a visitor that their hearing result had earned them adverts on a feed their family might scroll past. Enrichment failed because customers never gave Tidewater their income.

The fixes: the result form gains an unticked box reading "Also send me Tidewater's monthly hearing-care email." The booking form asks, optionally, "Want a birthday treat from us? Tell us the day and month." The ad audience and the data purchase are cancelled.

## Common Mistakes

- **Treating the privacy policy as the answer to "Told?"** Almost nobody reads it. Count only what was said at the point of collection.
- **Reviewing data types instead of pairings.** "We hold email addresses" tells you nothing. The use is what surprises people.
- **Softening the Said-aloud sentence.** "We personalise your experience" is not the sentence. "We bought your income bracket" is.
- **Assuming accuracy makes it welcome.** The more precisely a message shows what you know, the more unsettling it can be.
- **Running the test once.** Each new tool, integration or audience feature creates new pairings. Re-run it whenever you add one.

## Action Step

Take your three most recent campaigns. For each, write one row: where the audience data came from, what you used it for, and the Said-aloud sentence in full. Answer the three questions and assign a verdict. If any row lands outside expected, write the line of wording you will add at the collection point, or the name of the audience you will switch off today.

## Quiz

### Q1. A bookshop collects email addresses at the till for digital receipts. It wants to send those customers a weekly recommendations email. What does the surprise test say?
- [ ] Expected, because the customer gave the address willingly
- [x] Explain first: offer the recommendations email as a clear choice when the address is collected
- [ ] Do not do, because receipts and marketing can never share an address
- [ ] Expected, as long as the privacy policy mentions marketing

**Why:** The address was shared for a receipt, so the new use fails Told and Same context, but it is easy to say aloud and not sensitive. That is the explain-first group.

### Q2. A debt-advice service could build an ad audience from people who used its repayment calculator. The ads would be accurate and relevant. Which verdict fits?
- [ ] Expected, because relevance is what permission marketing asks for
- [ ] Explain first, because a note in the footer would cover it
- [ ] Expected, because the calculator was free to use
- [x] Do not do, because it reveals money trouble and moves the data out of the context it was shared in

**Why:** Financial distress triggers the sensitivity escalator, and the use puts private information on screens others can see. Relevance does not make a flow appropriate.

### Q3. Your team sorts a use as expected, but each send produces a cluster of replies asking how you got the person's details. What is the right response?
- [x] Treat the replies as evidence the row was sorted too generously and move it to explain first or stop
- [ ] Ignore them, because the three questions were all answered yes
- [ ] Add a longer paragraph to the privacy policy
- [ ] Send the campaign less often so fewer people reply

**Why:** The test predicts surprise; the replies measure it. When the measurement disagrees with your prediction, the measurement wins and the verdict gets stricter.
