---
id: "conversion-optimization/visual-hierarchy-blur-test-decision-order"
title: "Visual Hierarchy: Make the Eye Land Where the Decision Is"
track: "conversion-optimization"
module: 3
order: 4
level: "intermediate"
summary: "Use a blur test and a three-tier ranking rule to control what visitors see first, and order mobile pages by the four questions every visitor asks."
objectives:
  - "Run a blur test to find which elements actually dominate a page"
  - "Assign every element to a primary, secondary or tertiary tier and set size, contrast and whitespace to match"
  - "Sequence a single-column mobile page by the four visitor questions"
builds_on:
  - "Steve Krug — Don't Make Me Think: clear visual hierarchies"
  - "Nielsen Norman Group — eye-tracking research on scanning, including the F-shaped pattern"
tags: ["visual-hierarchy", "page-design", "mobile-layout", "blur-test", "landing-pages"]
updated: "2026-12"
---

## The Core Idea

Visitors do not read a page from the top left to the bottom right. Their eyes jump to whatever is largest, boldest and most isolated, and they build their understanding from those few stops. If the stops are a stock photo, a cookie notice and a discount badge, that is your page as far as the visitor is concerned, no matter how good the headline is.

## The Baseline

In *Don't Make Me Think*, Steve Krug argues that a page should show its own structure at a glance. Three habits do most of the work: the more important something is, the more prominent it should be; things that are related in meaning should look related, through grouping and shared styling; and things that are part of something else should sit visibly inside it.

Nielsen Norman Group's eye-tracking research adds a warning. On text-heavy pages with little formatting, people often scan in a shape resembling the letter F: across the top, across a shorter line lower down, then down the left edge. NN/g presents this as what happens when a page gives the eye no better guidance, not as a layout to copy.

## The Upgrade

Neither source hands you a way to check the hierarchy you actually have, or a rule for building one when every stakeholder believes their element is the important one. Three tools do.

### Tool 1: The blur test

You cannot judge your own page by looking at it, because you already know where everything is. Remove the knowledge.

1. Take a full-page screenshot.
2. Blur it until no word is legible (an image editor's blur filter works; so does stepping well back from the screen and squinting).
3. Without looking at the original, list the first three things that stand out, in order.

That list is your real hierarchy. Compare it with the list you would want: the main promise, the supporting reason or proof, the action. Every mismatch is a finding.

### Tool 2: The 1-1-rest ranking rule

For each screenful, assign every element to exactly one tier:

| Tier | How many | Treatment |
| --- | --- | --- |
| **Primary** | One | Largest size or strongest contrast on the screen, with the most empty space around it |
| **Secondary** | One | Clearly smaller or quieter than the primary, clearly louder than everything else |
| **Tertiary** | Everything else | One shared, modest style. Nothing in this tier may use the accent colour or exceed the secondary in size |

Three levers set the tier: **size**, **contrast** (colour and weight against the background) and **whitespace** (isolation). The discipline is in the counts. When two things are both primary, neither is. To promote an element, you must demote the one currently holding its tier.

Usually the primary on a first screen is the headline and the secondary is the call to action. Reserve one accent colour for the action and use it nowhere else.

### Tool 3: The four-question order for mobile

On a phone there is one column. Nothing sits beside anything else, so hierarchy becomes sequence: what matters most is what comes first. Desktop layouts collapse into that column in whatever order the code stacks them.

Order the column by the questions a visitor asks, in the order they ask them:

1. **What is it?** The headline and, if useful, an image of the thing itself.
2. **Is it for me?** Who it serves, the situation it fits, the price range.
3. **Can I trust it?** Proof, guarantees, reviews.
4. **What do I do?** The action and what happens after it.

An element that answers none of the four goes to the bottom or goes away.

## How to Apply It

1. **Write the intended order** for your first screen: primary, secondary, then the rest.
2. **Run the blur test** on desktop and phone screenshots. Record the top three for each.
3. **Mark mismatches.** Anything in the blurred top three that is not your intended primary or secondary must be demoted.
4. **Re-tier.** Shrink, mute or remove decoration from the intruders; enlarge or isolate the true primary.
5. **Reorder the mobile column** by the four questions, and label each block with the question it answers.
6. **Blur again**, and ask someone who has never seen the page to point at the first thing they notice. Stop when their answer matches your plan.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kestrel Desks sells a solid-oak standing desk for $890 direct from its workshop. The product page is attractive and the add-to-cart rate is disappointing.

**Blur test, desktop.** The top three that survive the blur: a red "Winter Sale" banner strip, a large lifestyle photo of a plant-filled room in which the desk is barely visible, and a bright green chat bubble. The headline is a thin grey line. The add-to-cart button, styled in the same charcoal as the navigation, disappears completely.

**Re-tier.**

- Primary: the headline, "Solid oak standing desk, built to order in 10 days", set larger and darker, with a product photo showing the desk itself at standing height.
- Secondary: the add-to-cart button, now the only element in the brand's orange.
- Tertiary: the sale notice becomes a plain text line under the price; the chat bubble turns neutral grey; the lifestyle photo moves down the page.

**Mobile order.** The original column ran: sale banner, lifestyle photo, press logos, headline, long description, reviews, price, button. Reordered by the four questions: headline and product photo (what is it), sizes, weight capacity and price (is it for me), review summary and the 10-year frame warranty (can I trust it), button with delivery time (what do I do).

A second blur test returns: desk photo, headline, orange button. Kestrel then tracks add-to-cart rate by device to see whether the change shows up where it was aimed.

## Common Mistakes

- **Making everything bold.** Emphasis is relative; emphasis everywhere is none. Enforce the one-primary, one-secondary counts.
- **Using the accent colour for decoration.** If icons and dividers share the button's colour, the button stops standing out. Keep the accent for the action.
- **Designing desktop and trusting the collapse.** Check the stacked order on a real phone and rearrange it by the four questions.
- **Treating the F-pattern as a template.** It describes scanning on poorly structured pages. Fix the structure instead of placing content along an F.

## Action Step

Screenshot the first screen of your key page on your phone, blur it, and write down the three things that stand out. Next to that list write the three you want. For each mismatch, write one change of size, contrast or whitespace that would fix it. You end with two lists and a short set of design instructions.

## Quiz

### Q1. After blurring a pricing page, the three most visible elements are a "New!" ribbon, a team photo and the footer's newsletter box. The plan toggle and the "Start trial" button are invisible. What is the right first move?
- [ ] Add a second "Start trial" button further down the page
- [x] Demote the ribbon, photo and newsletter box, and give the button a contrast nothing else on the screen has
- [ ] Make every element on the page larger so nothing is missed
- [ ] Move the team photo to the top so it is seen sooner

**Why:** The blurred list shows the wrong elements holding the top tiers. Promotion only works if the intruders are demoted, because prominence is relative.

### Q2. A designer wants the headline, the discount badge and the button all treated as primary on the first screen. What does the ranking rule say?
- [ ] Allow it, as long as each uses a different colour
- [ ] Allow it on desktop but not on mobile
- [ ] Rotate which one is primary each week
- [x] Choose one primary and one secondary; the third takes the shared tertiary style

**Why:** When several elements compete at the top level, none of them leads the eye. The rule forces a choice so the visitor gets a clear starting point.

### Q3. On a phone, a tutoring service's page stacks in this order: awards strip, founder's story, "Book a trial lesson" button, description of the service, parent reviews. Which reorder follows the four-question rule?
- [ ] Button, awards strip, founder's story, description, reviews
- [ ] Founder's story, description, awards strip, reviews, button
- [x] Description of the service, who it suits and price, reviews and awards, button
- [ ] Reviews, awards strip, button, description, founder's story

**Why:** The sequence follows what is it, is it for me, can I trust it, what do I do. Proof placed before the visitor knows what is offered has nothing to attach to.
