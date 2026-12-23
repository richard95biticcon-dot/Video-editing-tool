---
id: "sales-pages-vsl/vsl-page-player-button-timing-text-version"
title: "The VSL Page: Player, Button Timing and the Text Version Underneath"
track: "sales-pages-vsl"
module: 7
order: 5
level: "advanced"
summary: "Set up the page around your VSL with a button-timing rule by traffic temperature, a player viewers can control, a text letter below, and a four-link chain that shows where sales are lost."
objectives:
  - "Decide when the order button appears for each traffic source using a temperature rule"
  - "Configure the player with controls, visible runtime and a click-to-play poster frame"
  - "Read play rate, offer reach, button clicks and purchases as one chain and locate the weakest link"
builds_on:
  - "Established practice among VSL marketers: a minimal page with a video and an order button that appears when the offer is made"
tags: ["vsl", "landing-pages", "conversion", "page-layout", "measurement"]
updated: "2026-12"
---

## The Core Idea

The page around a VSL (video sales letter) makes decisions on the viewer's behalf: whether they can see how long it is, whether they can skip, when they are allowed to buy, and what happens if they will not watch at all. Each of those settings should be chosen from who is arriving, not copied from a template built for one kind of traffic.

## The Baseline

The classic VSL page is almost empty. There is a headline, a video, and little else: no navigation, no long copy, often no visible player controls. The order button is hidden when the page loads and appears at the moment in the video where the offer is made. The reasoning is that a cold visitor who sees a price and a buy button before hearing the argument will judge the price with nothing to weigh it against, and that fewer things on the page means fewer ways to wander off. This is widely used practice with no single originator.

## The Upgrade

That page was designed for one visitor: a stranger from a cold ad who knows nothing about the product. Send anyone else there and it works against you. The subscriber who already decided to buy has to sit through the video to find the button. The returning visitor from yesterday has to start again. The person on a train with no headphones has nothing to read. And hidden controls with no runtime read, to a wary buyer, like a page with something to hide.

Rebuild the page from four decisions.

### 1. Button timing by temperature

| Who is arriving | Button | Reason |
| --- | --- | --- |
| Cold traffic that has not heard of the problem's solution or of you | Appears when the offer starts | The price needs the argument first |
| Warm traffic: your email list, followers, retargeted visitors | Visible from page load, below the player | Some have already decided; do not make them wait |
| Returning visitors and anyone who clicked a link that named the price | Visible from page load | They came to buy or to check a detail |
| Mixed or unknown | Visible from page load | Blocking a ready buyer costs more than showing a price early |

To apply this you need separate page versions or a rule keyed to the link, such as a tag on links sent to your list. A delay is a sequencing choice, not a concealment: the price must still be stated plainly in the video and in the text below, and nothing about the total cost should first appear at checkout.

### 2. Controls and runtime on by default

Show the play bar, let viewers pause, rewind and skip, and display the length. A viewer who can see that the video runs eleven minutes can decide to commit; one who cannot will assume it is endless. You lose the ability to force a linear watch. You gain viewers who chose to be there, and a retention graph that reflects real interest.

### 3. A click-to-play poster frame

Browsers commonly restrict autoplay with sound, and behaviour differs by browser and device, so a page that depends on autoplay will fail unpredictably. Design for a deliberate click instead. The poster frame, the still image shown before play, should carry three things: a short line of text stating the payoff of watching, the runtime, and an obvious play button. The click also gives you a clean count of plays.

### 4. The full text letter beneath the player

Place the complete written argument under the video, introduced with a plain line such as "Prefer to read? The full letter is below." It serves people who cannot or will not watch, people who watched and want to check a detail, and anyone using a screen reader. The layout itself is covered in Sales Letter, VSL or Hybrid: Choose the Format Your Buyer Will Actually Finish; the point here is that the text must be a real letter with its own buttons, not a transcript dump.

### Read the page as a chain

```text
Visitors
  -> Play rate        = plays / visitors
  -> Offer reach      = viewers who reach the offer start / plays
  -> Button click rate = button clicks / visitors
  -> Purchase rate    = purchases / button clicks
```

| Weak link | Look at first |
| --- | --- |
| Play rate | Headline, poster frame, match with the ad or email |
| Offer reach | Video length and the stretch before the offer |
| Button clicks | The offer itself, button visibility, the text version |
| Purchases after click | The order form |

Because the text version lets people buy without watching, button clicks are divided by visitors, not by viewers. Split the chain by traffic source; an average across cold and warm visitors hides both problems.

## How to Apply It

1. **List your traffic sources** and label each cold, warm or returning.
2. **Set button timing** per source using the table. If you cannot separate sources, show the button from page load.
3. **Turn on player controls and visible runtime.**
4. **Build the poster frame** with a payoff line, the runtime and a play button, and switch off any reliance on autoplay.
5. **Add the text letter** under the player with its own order buttons.
6. **Set up four events**: play, reaching the offer timestamp, button click, purchase.
7. **After a meaningful number of visitors per source, fill in the chain** and work on the weakest link only.

## Worked Example

*Hypothetical business; numbers are illustrative.* Threefold Pricing is a $480 course that teaches independent personal trainers to build and present training packages. Its page uses the classic setup: no controls, autoplay, and a button that appears at 13:00 in an 18-minute video. Traffic is half cold ads, half the founder's email list.

Out of 2,000 visitors, Kwame, the founder, counts 600 plays, 150 viewers reaching the offer, 45 button clicks and 12 purchases. Splitting by source changes the picture: the 1,000 list subscribers produce only 5 of those sales, and several have replied to emails asking where the link to buy is.

He makes two versions. List links carry a tag that shows the button immediately; ad traffic keeps the delay. Both versions get controls, a visible "18 min" runtime, a poster frame reading "How to price three packages so the middle one sells", and the full letter underneath.

Over the next 2,000 visitors:

| Link | Cold ads (1,000) | Email list (1,000) |
| --- | --- | --- |
| Plays | 290 | 340 |
| Reached the offer | 70 | 120 |
| Button clicks | 22 | 95 |
| Purchases | 6 | 27 |

The list now buys without being made to wait, and a share of its clicks come from the text version. For cold traffic the weak link is clear: only 70 of 290 viewers reach the offer. That sends Kwame back to the video's length and time budget, not to the button.

## Common Mistakes

- **One timing setting for all traffic.** Segment by link, or default to visible.
- **Hiding controls to force the watch.** It raises distrust and distorts your retention data. Show them.
- **Relying on autoplay.** Build a poster frame that earns a click.
- **Pasting a raw transcript as the text version.** Edit it into a letter with subheads, proof and buttons.
- **Dividing button clicks by viewers.** Readers buy too; use visitors as the base.

## Action Step

Write down your three largest traffic sources and label each cold, warm or returning. Beside each, write whether the button should be delayed or visible under the rule, then open your page and note which of the four settings (timing, controls and runtime, poster frame, text letter) does not yet match.

## Quiz

### Q1. You are emailing a launch offer to subscribers who have followed you for a year, and the email states the price. How should the button behave on the VSL page?
- [ ] Appear only when the offer starts in the video
- [x] Be visible from page load
- [ ] Appear only after the video ends
- [ ] Be removed, with purchase by email reply only

**Why:** Warm visitors who already know the price include people ready to buy; making them wait blocks sales and gains nothing.

### Q2. Your chain shows a strong play rate, but few viewers reach the offer, and button clicks are low. Where do you work first?
- [ ] The order form fields
- [ ] The poster frame and headline
- [ ] The colour of the button
- [x] The video itself: its length and what happens before the offer

**Why:** The first weak link is offer reach; later links cannot be judged until viewers are getting to the offer.

### Q3. A colleague suggests hiding the play bar and runtime so viewers cannot skip ahead. What is the strongest objection?
- [x] It signals something to hide, frustrates ready buyers, and makes the retention data less honest
- [ ] It is impossible on any video host
- [ ] It makes the video file larger
- [ ] Viewers never skip ahead anyway

**Why:** Visible controls and runtime are a trust default; removing them trades the viewer's goodwill for a forced watch and muddies what the numbers mean.
