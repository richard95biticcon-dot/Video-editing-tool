---
id: "email-marketing/authentication-spf-dkim-dmarc-rollout"
title: "Prove You Are You: A Staged Rollout for SPF, DKIM and DMARC"
track: "email-marketing"
module: 6
order: 2
level: "advanced"
summary: "Inventory every service that sends as your domain, split your mail streams, and move DMARC from monitoring to enforcement in steps without losing legitimate email."
objectives:
  - "Describe in plain language what SPF, DKIM and DMARC each prove and how alignment ties them together"
  - "Build a sender inventory and separate marketing and transactional mail onto different subdomains"
  - "Plan a staged move to an enforced DMARC policy with a written rule for when to advance"
builds_on:
  - "Google and Yahoo — 2024 bulk sender requirements: authenticate with SPF, DKIM and DMARC, offer one-click unsubscribe, keep complaints low"
tags: ["deliverability", "email-authentication", "dmarc", "spf-dkim", "sending-domain"]
updated: "2026-12"
---

## The Core Idea

Anyone can type your domain into the From line of an email. Authentication is how a mailbox provider checks that a message claiming to be from you really is. Without it your mail is treated with suspicion; with it set up carelessly, your own invoices and password resets can be the ones that get rejected. So the skill is not knowing the acronyms. It is sequencing the rollout.

## The Baseline

In 2024 Google and Yahoo began enforcing requirements for bulk senders. In outline: authenticate your mail with SPF and DKIM, publish a DMARC record, make the visible From domain match the authenticated one, let people unsubscribe from marketing mail in one click, and keep spam complaints under the threshold each provider publishes. Other providers have moved the same way. The thresholds and definitions get revised, so read the current published guidance; the direction is stable.

The three standards, in plain terms:

| Standard | What it is | What it proves |
| --- | --- | --- |
| SPF | A DNS record listing the servers allowed to send for a domain | This server is permitted to send for this domain |
| DKIM | A cryptographic signature on each message, checked against a public key in DNS | This message was signed by the domain and not altered on the way |
| DMARC | A DNS record stating a policy and a reporting address | What to do with mail that fails, and where to send reports about it |

DMARC adds **alignment**: the domain that passed SPF or DKIM must match the domain the reader sees in the From line. A message passes DMARC if at least one of the two passes and aligns. The policy has three settings: `none` (report only), `quarantine` (treat failures as spam) and `reject` (refuse them).

## The Upgrade

A checklist tells you where to end up. It does not tell you how to get there without blocking your own mail. Most damage comes from one cause: a service nobody remembered was sending as the company domain. The rollout below is built around finding those first. You, the marketer, own the plan; a technical helper edits the DNS.

### Stage 0: the sender inventory

List every system that sends email with your domain in the From line. Ask finance, support, sales and product, not only marketing.

| Service | Mail type | From address | Owner | SPF aligned | DKIM aligned |
| --- | --- | --- | --- | --- | --- |

### Stage 1: split the streams

Send marketing from one subdomain and transactional mail (receipts, password resets, account notices) from another, with person-to-person mail on the main domain. Reputation and reporting attach largely to the domain used, so a complaint spike on a promotion is less likely to drag receipts down with it, and each report becomes easier to read.

### Stage 2: monitor

Publish DMARC with policy `none` and a reporting address. Providers send daily aggregate reports listing every source using your domain and whether it passed. The raw files are XML; use a DMARC report reader to summarise them.

### Stage 3: fix, then tighten in steps

Every legitimate source showing a failure gets DKIM signing with your domain, or is moved to a subdomain, or is retired. Then tighten: quarantine a fraction of failing mail using the percentage setting, then all of it, then reject.

### The advance rule

```text
Advance one step only when, for 14 consecutive days of reports:
  - every service in the inventory passes DMARC with alignment
  - no unrecognised source sends meaningful volume that
    might be legitimate
  - no team has reported missing mail
If any condition fails: hold, fix, restart the 14 days.
If legitimate mail is being lost: step back one level the same day.
```

### The brief for your technical helper

```text
Goal: DMARC at p=reject on [domain] by [date], no legitimate
mail lost.
Attached: sender inventory (service, mail type, owner).
Please: 1) enable DKIM signing with our own domain in each
service; 2) set up [news.domain] for marketing and
[mail.domain] for transactional; 3) confirm SPF for each stays
within the DNS lookup limit; 4) publish DMARC at p=none with
reports going to [address]; 5) send me the report summary each
Monday. I will decide when we advance, using the attached rule.
```

## How to Apply It

1. **Check where you stand.** Send a campaign to your own mailbox and view the message headers; look for the SPF, DKIM and DMARC results and whether the domains match your From address.
2. **Run the inventory** with one person from each team. Expect to find more senders than you guessed.
3. **Choose the subdomains** and tell your platform support what you are doing; most have a guided setup.
4. **Publish DMARC at `none`** and collect two weeks of reports before judging anything.
5. **Fix failures one service at a time**, ticking the inventory columns as each passes.
6. **Advance by the rule**, and write the date of each step in the inventory.
7. **Add a standing check:** no new tool may send as the domain until it is in the inventory and signing correctly.

## Worked Example

*Hypothetical business; details are illustrative.* Tallyhouse makes payroll software for independent restaurants. Its marketer, Ines, is told that newsletters are reaching spam and asks the company's part-time IT contractor for help.

The inventory turns up six senders, not the two she expected: the newsletter platform, the product itself (payslip notices), the helpdesk, the sales team's outreach tool, the billing system and staff mailboxes. Monitoring begins. After two weeks the report summary shows the newsletter and staff mail passing, but the billing system and helpdesk failing alignment: both sign with their vendor's domain, not Tallyhouse's.

Had the policy gone straight to reject, customer invoices would have been refused. Instead the contractor turns on custom DKIM in both tools, the newsletter moves to a `news` subdomain, and payslip notices and invoices to a `mail` subdomain. The reports also show a small unknown source, which turns out to be a spoofing attempt, exactly what enforcement is for.

Ines applies the advance rule: 14 clean days, then quarantine at 25 percent, 14 more, quarantine in full, then reject. A step is held once, when the sales tool is replaced mid-rollout and the new one fails for four days. The whole move takes about three months, and no customer email is lost.

## Common Mistakes

- **Jumping straight to reject.** It blocks forgotten legitimate senders. Monitor first and advance by the rule.
- **Stopping at `none` forever.** Monitoring alone tells receivers nothing about what to do with forgeries. Set a date for enforcement.
- **Piling services into one SPF record.** SPF allows a limited number of DNS lookups and breaks past it. Rely on aligned DKIM per service and use subdomains.
- **Treating it as a one-time project.** Every new tool is a new sender. Keep the inventory alive.
- **Expecting authentication to fix unwanted mail.** It proves identity, not welcome. Complaints still decide placement.

## Action Step

Create the six-column inventory table and fill in every sending service you can name from memory. Then message one person each in finance, support and sales with a single question: which tools send email to customers from our domain? Add their answers. The finished list is the attachment for your technical brief.

## Quiz

### Q1. Your DMARC reports show the billing tool failing alignment while everything else passes. You are at policy `none` and planned to move to quarantine this week. What do you do?
- [ ] Move to quarantine on schedule, since most mail passes
- [x] Hold, enable signing with your own domain in the billing tool, and restart the 14-day count
- [ ] Remove the DMARC record until billing is fixed
- [ ] Skip quarantine and go to reject so the problem surfaces faster

**Why:** The advance rule requires every inventoried service to pass; tightening now would send real invoices to spam.

### Q2. Why put marketing and transactional mail on separate subdomains?
- [ ] It doubles the sending volume you are allowed
- [ ] It hides marketing mail from spam filters
- [ ] It removes the need for DKIM on transactional mail
- [x] It limits how far a reputation problem in one stream spreads, and makes reports easier to read

**Why:** Reputation attaches largely to the sending domain, so separation protects critical mail from a marketing misstep.

### Q3. A colleague says the domain is now at reject, so deliverability is solved. What is the accurate reply?
- [x] Authentication proves the mail is ours; placement still depends on complaints and engagement
- [ ] Correct, authenticated mail always reaches the inbox
- [ ] Reject only matters for transactional mail
- [ ] We should now lower the policy to none to be safe

**Why:** Authentication establishes identity so that reputation can be attached to it; the reputation itself is still earned by how recipients respond.
