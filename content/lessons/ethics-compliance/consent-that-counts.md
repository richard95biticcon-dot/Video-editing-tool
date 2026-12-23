---
id: "ethics-compliance/consent-that-counts"
title: "Consent That Counts: Design Opt-Ins That Are Specific, Informed and Easy to Withdraw"
track: "ethics-compliance"
module: 5
order: 2
level: "intermediate"
summary: "Score any opt-in against a six-point rubric, rewrite it with a wording template, and keep a consent log that proves who agreed to what."
objectives:
  - "Score an existing opt-in against six consent criteria and find what fails"
  - "Write one-purpose opt-in wording that says who is asking, what arrives, how often and how to stop"
  - "Set up a consent log and decide when to hold the high standard in markets that ask for less"
builds_on:
  - "EU General Data Protection Regulation: consent must be freely given, specific, informed and unambiguous, shown by a clear affirmative act, and as easy to withdraw as to give"
tags: ["consent", "opt-in", "gdpr", "privacy", "consent-log"]
updated: "2026-12"
---

## The Core Idea

A ticked box is not consent. Consent is a person understanding a specific request and choosing yes, and you being able to show later that this is what happened. Most opt-ins fail on one of those two halves: the person never really chose, or the business cannot prove what they chose.

## The Baseline

The EU's General Data Protection Regulation (GDPR) sets what is widely treated as the high-water mark. Where a business relies on consent, that consent has to be:

- **Freely given.** A real choice, not a condition of getting something unrelated.
- **Specific.** Tied to a particular purpose, not a blanket permission.
- **Informed.** The person knows who is asking and what will be done.
- **Unambiguous.** Shown by a clear affirmative act. Silence, inactivity and pre-ticked boxes do not count.

Two further requirements complete it. Withdrawing must be as easy as giving, and the business must be able to demonstrate that the person consented.

Consent is not the only lawful ground for handling personal data under the GDPR, and some countries allow limited marketing to existing customers without it. This lesson covers what consent must look like when it is the ground you rely on. It is educational, not legal advice, and rules vary by country.

## The Upgrade

The regulation states the standard. It does not hand you a form. The rubric, template, log and decision rule below are my working translation of it, not official text.

### 1. The six-point consent rubric

Score one point for each yes.

| # | Criterion | The check |
| --- | --- | --- |
| 1 | **Active** | The box starts empty, and nothing happens unless the person acts |
| 2 | **Separate** | One purpose per box, and none of them required to buy, sign up or download |
| 3 | **Named** | It says who will contact them, and any other company is named, not called a partner |
| 4 | **Concrete** | It says what they will receive and roughly how often |
| 5 | **Reversible** | It says how to stop, and stopping takes no more effort than starting did |
| 6 | **Logged** | You record what was shown and when |

Six is the pass mark. Five is a fail, because each point corresponds to something a person or a regulator can later say you got wrong.

### 2. The wording template

```text
[ ] Yes, [company name] can [channel] me [what] ([how often]).
    [How to stop].
```

If one sentence cannot hold your request, you are asking for more than one thing and need a second box.

### 3. The consent log

Wording changes over time, so a timestamp alone proves little. Record, per person and per purpose:

```text
person ID | purpose | wording version | timestamp |
source (page, kiosk, event) | method (box, confirmation link) |
withdrawn at
```

Keep a dated copy of each wording version. The version number in the log then points to the exact sentence the person saw. A confirmation email with a link the person clicks is not a general legal requirement, but it strengthens the record by showing the owner of the address was the one who agreed.

### 4. The decision rule for markets that ask for less

Some places permit marketing email on an opt-out basis. Should you run a lower standard there? Apply this rule:

**Hold the six-point standard everywhere if any one of these is true:**

- You cannot reliably tell where each person lives at the moment they sign up.
- You sell into a strict market now, or plan to within a year.
- The channel is text messaging, or the data is sensitive (health, finances, children).

**Run a lower standard only if** none of those apply, you have the reason in writing, and you still keep the log and one-step withdrawal.

## How to Apply It

1. **Screenshot every opt-in you run.** Checkout, newsletter, lead magnets, event sign-ups, paper forms.
2. **Score each one** against the rubric and note which criteria fail.
3. **Split bundles.** Separate agreement to terms from every marketing purpose, then give each purpose its own empty box.
4. **Rewrite with the template** and assign a version number.
5. **Add the log fields** to your form tool or customer database, and store a dated copy of the wording.
6. **Test withdrawal yourself.** Opt in, then opt out, and count the steps in each direction.
7. **Decide what to do with old contacts** whose consent you cannot evidence. The safe default is to ask them again under the new wording and stop messaging those who do not answer.

## Worked Example

*Hypothetical business; numbers are illustrative.* Copperline Climbing runs an indoor climbing gym. Every new member completes a tablet form at the desk that ends with one box, already ticked:

> I accept the safety waiver and terms and agree to receive offers from Copperline and its partners.

Scored against the rubric: not Active, not Separate, not Named, not Concrete, not Reversible. The tablet stores a time but not the wording, so not Logged either. Zero out of six.

The rewrite pulls the waiver out as its own required signature, since a safety waiver is not a marketing choice. Two empty boxes follow:

```text
[ ] Yes, Copperline Climbing can email me its newsletter and
    course announcements (about 2 emails a month).
    Unsubscribe from the link in any email.

[ ] Yes, Copperline Climbing can text me when a wall is closed
    for route-setting or a class I booked changes (up to 4 texts
    a month). Reply STOP at any time.
```

The partner offers are dropped. If Copperline later wants to share details with a gear shop, that becomes a third box naming the shop.

The log records wording version 2.0, the timestamp, source "front-desk tablet" and method "box". Six out of six.

Under the old form, all 400 of a month's new members were added to the list. Under the new one, suppose 38% tick email and 22% tick texts: 152 email subscribers and 88 text subscribers. The list grows more slowly. Every person on it asked to be there, and Copperline can show the sentence each of them agreed to.

## Common Mistakes

- **Swapping the pre-ticked box for a sentence saying that signing up means you agree.** That is still inactivity. Use an empty box.
- **Logging a yes without the wording.** Store the version, or the record proves nothing once the copy changes.
- **Making the opt-out harder than the opt-in.** If joining took one tap, leaving cannot require a login.
- **Gating a download behind marketing consent and calling it free choice.** Either make the box optional or say plainly that the price of the download is joining the list, and check that this is allowed where you operate.

## Action Step

Pick your highest-volume opt-in. Screenshot it, score it out of six, and rewrite it with the template so each purpose has its own empty box. Then open your form tool and check whether it stores the wording version alongside the timestamp. Write down the one field you need to add.

## Quiz

### Q1. A checkout shows an empty box: "Send me news and offers from us and selected partners." The customer must tick it themselves. Which rubric criteria does it still fail?
- [ ] None, because the box is not pre-ticked
- [ ] Active only
- [x] Named and Concrete, with no stop instruction either
- [ ] Logged only

**Why:** The box is active, but it does not name the partners, say what will arrive or how often, or say how to stop. An empty box is necessary, not sufficient.

### Q2. A US-based shop cannot tell where its newsletter subscribers live, and about a fifth of its orders ship to Europe. Which approach fits the decision rule?
- [x] Hold the six-point standard for everyone
- [ ] Use opt-out for everyone, since the shop is based in the US
- [ ] Guess location from the email domain and apply two standards
- [ ] Stop accepting European subscribers

**Why:** Two triggers apply: location cannot be reliably determined at sign-up, and the shop already sells into a strict market. One high standard is the default.

### Q3. A subscriber complains they never agreed to your emails. Your database shows "opted in: yes" and a date. What is missing?
- [ ] Nothing, a date is enough proof
- [ ] The subscriber's postal address
- [ ] A record of how many emails they opened
- [x] The wording version and source, showing what they were shown when they agreed

**Why:** A yes and a date do not show what the person agreed to. The wording version and source are what turn a database flag into evidence.
