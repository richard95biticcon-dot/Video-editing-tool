---
id: "cold-outreach/sending-infrastructure-setup"
title: "Set Up Sending Infrastructure That Protects Your Main Domain"
track: "cold-outreach"
module: 7
order: 1
level: "intermediate"
summary: "Size, configure and test dedicated sending domains and mailboxes so a cold campaign can never put your invoices and client email at risk."
objectives:
  - "Explain what SPF, DKIM and DMARC each prove to a receiving mail server"
  - "Calculate how many sending domains and mailboxes a planned cold email volume needs"
  - "Verify every record with a test message before a single prospect is contacted"
builds_on:
  - "Established practice: authenticating email with SPF, DKIM and DMARC"
  - "Established practice: sending cold outreach from dedicated domains and mailboxes kept apart from the main business domain"
tags: ["deliverability", "email-authentication", "sending-domains", "cold-email", "dmarc"]
updated: "2026-12"
---

## The Core Idea

A receiving mail server asks two questions about every message: is this sender who it claims to be, and has this sender behaved well before? Infrastructure answers the first question and isolates the second. Authenticate properly and you are allowed into the queue; send cold email from a separate domain and a bad campaign cannot drag down the address your customers and invoices depend on.

## The Baseline

Three DNS records do the authenticating. DNS is the public directory attached to a domain name, and each record is a line of text you add to it.

- **SPF** (Sender Policy Framework) lists the services allowed to send mail for your domain. A receiver compares the sending server with that list.
- **DKIM** (DomainKeys Identified Mail) attaches a cryptographic signature to each message. The receiver fetches your public key from DNS and confirms the message was signed by your domain and not altered on the way.
- **DMARC** ties the two together. It checks that the domain a reader sees in the From line matches the domain that passed SPF or DKIM, a match known as alignment. It also publishes your instruction for failures (`none`, `quarantine` or `reject`) and an address where receivers send reports.

The second half of established practice is separation. Cold outreach goes out from dedicated domains, usually close variations of the brand name, each with a small number of mailboxes. Reputation is tracked largely per domain, so damage stays on the outreach domain.

## The Upgrade

Most setup guides are lists of clicks inside one provider's dashboard. They go stale when the dashboard changes, and they stop at "add the record" without proving it works. Three additions fix that.

### 1. Learn the principle each record serves

| Record | The question it answers | It is working when |
| --- | --- | --- |
| SPF | Is this server allowed to send for the domain? | Headers show `spf=pass` |
| DKIM | Did this domain sign the message, unaltered? | Headers show `dkim=pass` with your sending domain |
| DMARC | Does the visible From domain match what passed? | Headers show `dmarc=pass` and reports arrive |

Whatever a provider renames or tightens, those three questions stay the same. If a new requirement appears, ask which question it serves and you will know where to look.

### 2. Size the setup with a rule, not a guess

Pick a per-mailbox ceiling for cold sends, counting first emails and follow-ups together. Thirty a day is a conservative working ceiling many senders use; it is a planning assumption, not a provider rule, so go lower if in doubt.

```text
Mailboxes = planned cold emails per day / per-mailbox ceiling   (round up, then add 1 spare)
Domains   = mailboxes / 3                                      (round up)
```

The spare mailbox lets you rest one without cutting volume. Capping at three mailboxes per domain limits how much sending rides on any single reputation. If the formula returns more than you can monitor weekly, the plan is too big, not the formula too strict.

### 3. Test each record with a real message

A record that exists is not the same as a record that works. The checklist in the next section ends every step with a test.

## How to Apply It

1. **Run the sizing rule** and write down the number of domains and mailboxes before buying anything.
2. **Register the domains.** Choose names a prospect would recognise as you. Point each one to your real website with a redirect so a curious prospect lands somewhere legitimate. Never imitate another company's name.
3. **Create the mailboxes** with real names and a profile photo and signature that match the person sending.
4. **Add SPF.** One SPF record per domain, listing only the services that send for it. *Test:* look up the record with a DNS checker and confirm there is exactly one and it reports no errors.
5. **Turn on DKIM** in your mailbox provider and publish the key it gives you. *Test:* send a message to an account you own at a different provider and read the full headers for `dkim=pass`.
6. **Publish DMARC** starting at `p=none` with a reporting address you will read. *Test:* the same headers should show `dmarc=pass`; within a few days aggregate reports should arrive. Tighten the policy once reports show only your own services sending.
7. **Send a placement test.** Mail a plain message from each mailbox to personal accounts at the major providers your prospects use and note inbox or spam.
8. **Record it.** Keep a sheet with domain, mailboxes, record status, test date and result.

## Worked Example

*Hypothetical business; numbers are illustrative.* Castlebrook Workwear supplies staff uniforms to bakeries and food plants. Two salespeople plan 40 new prospects a day between them, each getting a first email and three follow-ups. At steady state that is about 160 cold emails a day.

- Mailboxes: 160 / 30 = 5.3, rounded up to 6, plus 1 spare = **7**
- Domains: 7 / 3 = 2.3, rounded up to **3**

They register three variations of the company name, redirect each to the main site, and create seven mailboxes across them.

The test step catches two problems. On the first domain the header shows `spf=pass` but `dkim=fail`: the key had been pasted with a line break in the middle. On the second, a DNS checker finds two SPF records, one added by the website host and one by the mail provider, which makes SPF fail outright. They merge the two into a single record and retest. Only when all seven mailboxes show three passes and land in the inbox on the placement test does the first sequence go live. The main domain, which carries order confirmations and invoices, has sent no cold email at all.

## Common Mistakes

- **Sending cold email from the main domain "just to start".** Start on the dedicated domain, even at ten emails a day.
- **Publishing two SPF records.** Receivers treat that as an error. Combine every sending service into one record.
- **Treating setup as finished when the DNS panel saves.** It is finished when a real message shows three passes in its headers.
- **Buying more domains to outrun bad results.** More infrastructure spreads a weak list or message across more reputations. Fix the cause first.
- **Leaving DMARC reports unread.** They are the only place you will see someone else sending as you, or one of your own tools failing.

## Action Step

Send one email from the mailbox you use for outreach today to a personal account at a different provider. Open the full headers (often labelled "show original" or "view source") and write down the result next to SPF, DKIM and DMARC. Any line that does not say `pass` is your first fix; then run the sizing rule for the volume you plan next month.

## Quiz

### Q1. You plan 90 cold emails a day in total and use a ceiling of 30 per mailbox. What does the sizing rule give you?
- [ ] 3 mailboxes on 1 domain
- [x] 4 mailboxes on 2 domains
- [ ] 9 mailboxes on 3 domains
- [ ] 1 mailbox on a brand-new domain

**Why:** 90 / 30 = 3, plus one spare is 4 mailboxes; 4 / 3 rounds up to 2 domains.

### Q2. A test message shows spf=pass and dkim=pass, but dmarc=fail. What is the most likely cause?
- [ ] The message body was too long
- [ ] The domain is too new to pass anything
- [ ] The recipient marked the message as spam
- [x] The domain in the visible From line does not match the domains that passed SPF and DKIM

**Why:** DMARC checks alignment between the From domain and the authenticated domains, so both checks can pass for a different domain while DMARC still fails.

### Q3. Your mailbox provider announces new sender requirements next year. What is the soundest response?
- [x] Work out which of the three authentication questions the change serves, then rerun the header test
- [ ] Register a fresh set of domains and start again
- [ ] Move cold sending back to the main domain because it has an older, more established reputation with providers
- [ ] Wait until reply rates fall before checking anything

**Why:** Requirements change but the questions they serve do not; a real test message shows immediately whether you still pass.
