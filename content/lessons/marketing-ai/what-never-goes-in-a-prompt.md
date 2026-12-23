---
id: "marketing-ai/what-never-goes-in-a-prompt"
title: "What Never Goes in a Prompt: A Red-Amber-Green Rule for Client and Customer Data"
track: "marketing-ai"
module: 1
order: 5
level: "beginner"
summary: "Classify what you handle as red, amber or green, vet each AI tool with four questions, and redact before you paste so the work gets done without exposing anyone."
objectives:
  - "Classify marketing information into green, amber and red before it reaches an AI tool"
  - "Assess any AI tool with four questions that stay valid when products and plans change"
  - "Redact a document by replacing names with roles and exact figures with ranges while keeping it useful"
builds_on:
  - "Established information-security practice: data classification into tiers such as public, internal, confidential and restricted, each with handling rules"
tags: ["data-privacy", "ai-policy", "client-confidentiality", "redaction", "data-classification"]
updated: "2026-12"
---

## The Core Idea

Pasting text into a hosted AI tool sends it to another organisation's systems. Most of the time that is harmless; sometimes it hands over a customer's personal details or a client's unannounced plans. A simple colour rule, decided in advance, removes the judgment call from the moment when you are in a hurry.

This lesson is educational, not legal advice. Privacy and confidentiality rules differ by country and by contract.

## The Baseline

Organisations that take security seriously do not treat all information alike. The long-established practice is **data classification**: sort information into a small number of tiers, commonly something like public, internal, confidential and restricted, and attach handling rules to each. Public material can go anywhere. Restricted material is limited to named people and approved systems. The value of the scheme is that nobody has to reason from first principles each time; they look up the tier and follow its rule.

The practice is sound, but it was written for file servers and email, usually by an IT or legal team, and often lives in a policy few marketers have read. It rarely answers the question that now comes up many times a day: may I paste this into that?

## The Upgrade

Three tools translate classification into something you can apply at the keyboard.

### 1. The paste rule

| Colour | What it covers | Rule |
| --- | --- | --- |
| **Green** | Anything already published: your website, live ads, public reviews, press releases, published prices | Any tool |
| **Amber** | Internal but not personal: campaign plans, unpublished copy, aggregate performance data, budgets, strategy documents | Company-approved tools only |
| **Red** | Customer personal data (names, emails, phone numbers, addresses, order histories, support transcripts with identifying detail, health or financial details); client secrets (unannounced launches, pricing under negotiation, anything under a confidentiality agreement); credentials (passwords, API keys, login links) | Never pasted. Redact first, or do the work without AI. |

Two tie-breakers. If one line in a document is red, the whole document is red until that line is removed. And if you are unsure between two colours, pick the stricter one.

An organisation may formally approve a specific tool for some personal data under a proper agreement. That is a decision for whoever is accountable for data protection, made in writing. It is never a decision made by an individual at the prompt box.

### 2. The tool checklist

Product names, plans and default settings keep changing, so memorising which tool is "safe" does not last. Four questions do. Answer them from the provider's current terms and your account settings, not from memory.

```text
1. TRAINING   Is what I enter used to train or improve the provider's models?
              Can that be turned off, and is it off?
2. RETENTION  How long is my input kept, and can I delete it?
3. VISIBILITY Who else can see it: workspace colleagues, admins,
              shared chat history, the provider's reviewers?
4. OWNERSHIP  Is this a company-managed account under a business agreement,
              or a personal account I signed up for myself?
```

A tool is **approved for amber** only when all four answers are known, written down, and acceptable to whoever owns the risk: your employer, or for client material, the client. A personal account fails question 4 for any amber work, whatever the other answers are.

### 3. The redaction routine

Most tasks do not need the red parts. The model can find themes in complaints without knowing who complained.

- **Names become roles.** "Leila Haddad at Elm Court Opticians" becomes "the practice manager at an optician client".
- **Exact figures become ranges.** "Revenue of 1,284,000" becomes "revenue between 1 and 1.5 million".
- **Identifiers are removed.** Emails, phone numbers, addresses, order and account numbers are deleted outright.
- **Rare details are generalised.** A description precise enough to point to one person is still personal data without the name.
- **Keep a key outside the tool** if you need to map roles back to real names later.

Then re-read once, asking whether a stranger could work out who or which company this is.

## How to Apply It

1. **List the ten kinds of information you handle most** and give each a colour.
2. **List every AI tool you use**, including features built into your email, documents and design software.
3. **Run the four questions on each tool** and record the answers with today's date. Unknown answers count as failing.
4. **Write the allowed pairs:** which colours may go into which tools.
5. **Practise redaction on one real document** so the routine takes minutes when you need it.
6. **Recheck when something changes:** a new tool, a new client contract, a change in a provider's terms.

## Worked Example

*Hypothetical business; details are illustrative.* Harbor and Pine is a three-person marketing studio. One client is a chain of physiotherapy clinics; another is a flooring firm about to announce a new showroom.

Jo, the account lead, wants AI help with three things on Monday.

**Rewriting the flooring firm's published service page.** Green. Any tool will do.

**Planning the showroom launch campaign.** The opening date and location are unannounced, and the client contract includes a confidentiality clause. Red as it stands. Jo redacts: "a home-improvement client opening a second location in the spring". That brief is now amber and goes into the studio's business account, which passed all four questions last month. It does not go into the free personal account on her phone.

**Finding themes in 300 physiotherapy patient feedback forms.** Names, emails and descriptions of injuries: personal and health-related. Red, and redaction is not a quick job here, because free-text comments mention conditions, dates and staff by name. Jo asks the clinic's manager how they want it handled. The clinic exports the comments with identifying fields removed and has a staff member strip remaining names from the text, and confirms in writing that the studio's approved tool may be used for the result. Only then does Jo run the analysis.

## Common Mistakes

- **Treating a paid plan as proof of safety.** Paying changes some answers, not all. Run the four questions.
- **Removing the name and leaving the rest.** A job title, a town and a rare detail can identify a person just as well.
- **Forgetting screenshots and attachments.** A dashboard image with customer emails in view is red, the same as the text would be.
- **Sharing credentials "just to debug".** Replace keys and passwords with a placeholder; if one slips through, change it immediately.

## Action Step

Write a one-page paste rule for yourself: three colour rows with two examples each from your own work, the AI tools you use with their four answers, and the allowed colour for each tool. Date it and pin it where you write prompts.

## Quiz

### Q1. You want AI to summarise a spreadsheet of campaign results. It contains aggregate click and conversion totals by channel, plus one tab listing the email addresses of webinar attendees. How do you classify the file?
- [ ] Amber, because nearly all of the content is aggregate performance data
- [x] Red until the attendee tab is removed, after which the rest is amber
- [ ] Green, because campaign results are not sensitive
- [ ] Red permanently, because it once contained personal data

**Why:** One red element makes the whole document red; removing the personal data leaves internal performance figures, which are amber.

### Q2. A colleague says a new AI writing tool is fine for unpublished client strategy because it is popular and well reviewed. What is missing?
- [ ] Nothing; wide adoption is a reasonable test
- [ ] A side-by-side test showing that the tool writes better strategy documents than the one you use now
- [ ] A comparison of its price against other tools
- [x] Written answers on training use, retention, visibility and whether the account is company-managed

**Why:** Approval for amber material rests on the four checklist answers being known and accepted by whoever owns the risk, not on popularity.

### Q3. You redact a customer complaint to "a customer" but keep that she is the only female head brewer in a named small town. What is the problem?
- [x] The remaining details can still identify her, so the text is still personal data
- [ ] Nothing; removing the name is sufficient
- [ ] The complaint is now too vague for the model to use
- [ ] Redacted text may only be used in personal accounts

**Why:** Redaction is judged by whether a stranger could work out who it is; a rare combination of details identifies someone as surely as a name.
