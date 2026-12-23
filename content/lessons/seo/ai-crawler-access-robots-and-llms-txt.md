---
id: "seo/ai-crawler-access-robots-and-llms-txt"
title: "AI Crawler Access: Decide Who Can Read Your Site, and Verify It"
track: "seo"
module: 8
order: 4
level: "advanced"
summary: "Sort AI agents into three kinds, set an allow or block policy that fits your business model, and confirm in your server logs that the policy is actually being followed."
objectives:
  - "Distinguish training crawlers, search-index crawlers and user-triggered fetchers and what blocking each one costs"
  - "Write a robots.txt policy for AI agents that matches how your business earns money"
  - "Check server logs to confirm that allowed agents get through and blocked agents stay out"
builds_on:
  - "Martijn Koster — the Robots Exclusion Protocol: a robots.txt file tells crawlers which parts of a site they may request"
  - "Jeremy Howard — the llms.txt proposal: a plain-text guide to a site's key content for language models"
tags: ["ai-search", "robots-txt", "ai-crawlers", "llms-txt", "server-logs"]
updated: "2026-12"
---

## The Core Idea

"Block AI" and "allow AI" are both too blunt. Different AI agents visit your site for different purposes, and one of those purposes is the thing that gets you into answers. Decide access by purpose, write it down in robots.txt, and then check your logs, because a policy you have not verified is only an intention.

## The Baseline

Martijn Koster proposed the Robots Exclusion Protocol in 1994: a text file at the root of a site, robots.txt, in which the owner lists which crawlers may request which paths. It later became a formal internet standard. Two properties matter here. It addresses crawlers by their **user-agent** name, and it is a request that well-behaved crawlers honor, not a lock. The lesson *Control What Gets Indexed: Robots.txt, Noindex and Canonicals Without the Mix-Ups* covers the syntax for search engines; the same file now governs AI agents.

Jeremy Howard proposed **llms.txt** in 2024: a Markdown file at /llms.txt that summarizes a site and links to its most important content in a form that is easy for a language model to read.

## The Upgrade

The baseline gives you the mechanism but not the decision. Three additions do.

### 1. Separate three kinds of agent

| Kind | What it does | What blocking costs you |
| --- | --- | --- |
| **Training crawler** | Collects content to train future models | Your content is less likely to shape what models know; no direct effect on live answers |
| **Search-index crawler** | Builds the index an assistant searches when it answers | You cannot be retrieved or cited in that assistant's search-backed answers |
| **User-triggered fetcher** | Fetches a page because a person asked the assistant about it or pasted its link | The assistant cannot read your page for a user who asked about you |

Several large operators publish separate agent names for these purposes. At the time of writing, for example, OpenAI documents GPTBot for training, OAI-SearchBot for search and ChatGPT-User for user-initiated requests, and Google offers a Google-Extended token that controls use of content for its AI models separately from Googlebot. Names and behaviour change, so read each operator's current documentation before you edit the file, and note that some operators say user-triggered fetches may not follow robots.txt in the same way as automated crawling.

### 2. Choose by business model

| If you earn from | Training crawlers | Search-index crawlers | User-triggered fetchers |
| --- | --- | --- | --- |
| Selling products or services (content is marketing) | Allow, or your choice | Allow | Allow |
| Selling the content itself (subscriptions, licensing) | Block | Allow on free pages, block on paid paths | Allow on free pages |
| Advertising against page views | Your choice; weigh licensing options | Allow, and watch referrals | Allow |
| Confidential or regulated material | Block | Block those paths | Block those paths |

The training column is partly a values and licensing decision; reasonable owners differ. The common error is blocking all three kinds to prevent training, which also removes you from the answers.

### 3. Verify in the logs

Robots.txt is voluntary and user-agent names can be faked. Pull a week of server or CDN logs and, for each AI agent, check request volume, which paths were requested and the status codes returned. Two failures are common: a blocked agent still requesting pages, and an allowed agent receiving 403 errors from a firewall or bot-protection rule nobody remembered. For agents whose operators publish IP ranges, compare the addresses to confirm the visitor is genuine. If an agent ignores the file, block it at the server or CDN.

### llms.txt, honestly

It costs an hour, and it may help agents that choose to read it. Its effect on visibility in AI answers is unproven, and adoption by major assistants is not something you can count on. Publish one if you like; do not put it ahead of access policy or content work, and do not report it as an SEO result.

## How to Apply It

1. **Inventory.** List the AI user agents in last month's logs with request counts.
2. **Classify** each as training, search-index or user-triggered using the operator's documentation. Mark the undocumented ones "unknown".
3. **Pick your row** in the business-model table and write the policy in one sentence per kind.
4. **Edit robots.txt** with a group per agent. Keep paid or private paths disallowed for everyone.
5. **Check other layers.** Review CDN, firewall and bot-protection settings so they match the policy.
6. **Verify after seven days** in the logs, then recheck quarterly and whenever an operator announces a new agent.

## Worked Example

*Hypothetical business; numbers are illustrative.* Saltmarsh Kitchen sells a meal-plan membership. Free recipes bring in new members; plans under /members/ are the paid product.

**Policy:** block training crawlers, since the content is what it sells; allow search-index crawlers and user-triggered fetchers on free recipes; disallow /members/ for all.

```text
User-agent: GPTBot
Disallow: /

User-agent: OAI-SearchBot
Allow: /
Disallow: /members/

User-agent: ChatGPT-User
Allow: /
Disallow: /members/

User-agent: *
Disallow: /members/
```

Similar groups follow for the other operators in the inventory.

**Verification, seven days later:**

- The documented training crawler made 14 requests, all for robots.txt. Policy followed.
- The search-index crawler made 420 requests, but 60 returned 403. That is 14 percent of an allowed agent's requests refused. The cause was a bot-protection rule on the CDN; an exception fixes it.
- An undocumented agent made 310 requests to recipe pages and never requested robots.txt. It is blocked at the CDN.

Without the log check, Saltmarsh would have believed its policy was working while an allowed crawler was being turned away and an unknown one was reading everything.

## Common Mistakes

- **One rule for all AI agents.** Classify by purpose first, then decide per kind.
- **Trusting robots.txt as enforcement.** It is a request. Use server-level blocks for agents that ignore it, and authentication for anything truly private.
- **Forgetting the CDN.** A default bot-blocking setting can override the file. Check status codes for the agents you meant to allow.
- **Copying an agent list from an old article.** Names change. Confirm against the operators' own documentation on the day you edit.
- **Expecting llms.txt to move visibility.** Treat it as an optional courtesy with unproven effect.

## Action Step

Open your robots.txt and list every AI user agent it mentions. Next to each, write training, search-index or user-triggered, and allow or block. Then write the one-sentence policy your business model calls for and circle any line in the file that contradicts it.

## Quiz

### Q1. A consultancy whose website exists to win clients has blocked every AI user agent to keep its articles out of model training. What is the main consequence?
- [ ] Its Google rankings will fall
- [ ] Nothing changes, because robots.txt does not apply to AI agents
- [x] Assistants that search the web can no longer retrieve or cite its pages
- [ ] Its articles will be removed from models that were already trained

**Why:** Blocking search-index crawlers and user-triggered fetchers along with training crawlers removes the site from search-backed answers, which is the visibility a marketing site wants.

### Q2. Your robots.txt allows a search-index crawler, but the logs show a fifth of its requests returning 403. Where do you look first?
- [x] Firewall, CDN and bot-protection rules that may be refusing the agent
- [ ] The llms.txt file
- [ ] The page titles and meta descriptions
- [ ] The crawler operator's training policy

**Why:** A 403 means the server refused the request, which robots.txt cannot cause; another layer is overriding the policy.

### Q3. A colleague proposes spending the quarter's SEO budget on a detailed llms.txt because "it gets you into AI answers". What is the accurate position?
- [ ] Agree, since llms.txt is now a required standard
- [ ] Refuse, since llms.txt is harmful to rankings
- [ ] Agree, provided robots.txt blocks all crawlers first
- [x] It is a cheap optional step with unproven effect, so do it quickly if at all and put the budget into access policy and content

**Why:** llms.txt is a proposal, not an adopted standard with demonstrated impact, so it should not displace work with clearer value.
