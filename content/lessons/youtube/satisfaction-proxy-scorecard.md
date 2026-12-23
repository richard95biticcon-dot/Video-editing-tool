---
id: "youtube/satisfaction-proxy-scorecard"
title: "Measure Satisfaction, Not Just Watch Time: A Proxy Scorecard"
track: "youtube"
module: 7
order: 5
level: "advanced"
summary: "Score each video on five visible signs of viewer satisfaction, fix the weakest sign with a matched action, and stop padding videos for minutes nobody valued."
objectives:
  - "Explain why YouTube distinguishes valued watch time from watch time and what that means for creators"
  - "Score a video on five satisfaction proxies measured against your own channel norm"
  - "Choose a specific corrective action for each weak signal without stretching video length"
builds_on:
  - "Cristos Goodrow, YouTube — On YouTube's Recommendation System: from clicks to watch time to valued watch time informed by satisfaction surveys"
tags: ["youtube-analytics", "viewer-satisfaction", "scorecard", "comments", "trust"]
updated: "2026-12"
---

## The Core Idea

Minutes watched and minutes valued are different quantities. A viewer can sit through twelve minutes waiting for an answer and leave irritated. YouTube tries to measure the difference and does not show you its measurement, so you need your own estimate built from signals you can see.

## The Baseline

YouTube has described the evolution of its recommendation system publicly, most fully in a company blog post by Cristos Goodrow, writing as a YouTube vice president of engineering. The account runs in three stages. Early recommendations leaned on clicks, but a click does not show that the video was actually watched. The system then moved to watch time, on the reasoning that time spent is a better sign of value than a click. Watch time turned out to be imperfect as well, because people sometimes watch things they later regret, so YouTube began surveying viewers about videos they had watched and used the answers to estimate what it calls valued watch time. The post also names other signals the system considers, such as sharing, likes and dislikes.

The practical message for a creator: the system is trying to predict whether a viewer will be glad they watched. It is not simply counting minutes.

## The Upgrade

Survey responses are invisible to you. Five proxies are not. None is the survey, and none is known to carry a specific weight in recommendations. Their value is to you: together they estimate whether people were glad they watched.

### The five-signal scorecard

Score each signal against your own channel median from the last ten to twenty videos: 0 for below, 1 for about normal, 2 for clearly above.

| Signal | How to measure it | If it is weak, do this |
| --- | --- | --- |
| Returning viewers | Returning viewers on this video relative to your norm | Check whether the topic served your core audience; schedule the next video for them |
| Likes and shares | Each per 1,000 views, compared with your median | Find the most useful moment and make it easier to pass on: a clear takeaway, a standalone section |
| Comment content | Code 30 comments (see below); share that are positive | Read the negative codes and fix the named cause |
| Next-video clicks | End-screen click rate against your median | Rewrite the ending to hand off to one specific video |
| Subscribers per 1,000 views | Subscribers gained, divided by views, times 1,000 | State what the channel offers next, at the moment of highest value, not at the start |

Total out of 10. **8 to 10:** viewers valued it; make more in this vein. **5 to 7:** mixed; fix the lowest signal. **Under 5:** do not repeat the approach, whatever the watch time says.

### Coding comments

Counting comments measures noise. Reading them measures satisfaction. Take the first 30 genuine comments and tag each one:

- **A, Applied:** "I tried this and it worked"
- **T, Thanks:** gratitude or praise for the content
- **Q, Question:** a follow-up that shows engagement
- **C, Confused:** did not understand, or could not find the answer
- **D, Disappointed:** "too long", "get to the point", "the title said…"
- **O, Off-topic**

A and T are positive. Q is neutral and a source of ideas. A cluster of C or D is the clearest dissatisfaction signal you will ever get, because the viewer wrote down the reason.

### The no-padding rule

**Never add length that the promise does not need.** Run every section through one test: if this were cut, would a viewer who clicked on the title notice something missing? If not, cut it. Watch time earned by delaying an answer, repeating points or stretching to reach a length target raises one number while lowering the five that reflect trust.

When watch time and the scorecard disagree, believe the scorecard.

## How to Apply It

1. **Set your medians.** For your last ten to twenty videos, record the four numeric signals at day 28 and find the middle value of each.
2. **Score the video** 0, 1 or 2 on each numeric signal.
3. **Code 30 comments** with the six tags. Score 2 if positives clearly outnumber C and D, 1 if roughly balanced, 0 if C and D dominate.
4. **Add the total** and note the lowest signal.
5. **Apply the matched action** from the table to the next video.
6. **Run the cut test** on the next script before filming.
7. **Keep the scores in one sheet** so you can see which topics and formats score highest over time.

## Worked Example

*Hypothetical business; numbers are illustrative.* Wet Edge Studio teaches watercolor painting and sells an online beginner course. Its channel medians: 20 likes and 2 shares per 1,000 views, 1.0 percent end-screen click rate, 4 subscribers per 1,000 views.

**Video 1, "Stop Muddy Colors: The Full Guide"** runs 18 minutes and has the channel's best watch time. Scorecard: returning viewers 1, likes and shares 0 (11 likes, 0.6 shares), comments 0 (of 30 coded: 4 T, 5 Q, 6 C, 12 D, 3 O, with several asking where the actual method starts), next-video clicks 0, subscribers 1. **Total: 2.** The method begins at minute seven, after supply reviews and a long story.

**Video 2, "Clean Color Mixing in Three Steps"** runs seven minutes with lower total watch time. Scorecard: returning viewers 2, likes and shares 2 (34 and 5), comments 2 (11 A, 12 T, 5 Q, 1 C, 1 D), next-video clicks 1, subscribers 2. **Total: 9.**

On watch time alone, the owner would have made more 18-minute guides. The scorecard points the other way. The next video uses the three-step format, and its ending is rewritten to hand off to a specific video on painting a simple sky, aimed at the one signal that scored only 1.

## Common Mistakes

- **Treating watch time as the goal.** It is an input to a judgment about value. Check it against the scorecard.
- **Counting comments without reading them.** Thirty complaints and thirty thank-yous are the same number. Code them.
- **Asking for likes to lift the score.** A proxy you manipulate stops telling you anything. Leave the signals natural.
- **Comparing with other channels.** Audiences differ in how freely they like, share and comment. Use your own median.
- **Assuming a proxy is a ranking factor.** You are estimating viewer satisfaction for your own decisions, not reverse-engineering the system.

## Action Step

Open your video with the highest watch time from the last three months. Code its first 30 comments with the six tags and count each letter. Then score the other four signals against your recent median and write the total out of 10, with the one action matched to the lowest signal.

## Quiz

### Q1. A 20-minute video has your best watch time ever, but comments cluster around "took forever to get to it" and likes per 1,000 views are half your norm. What should you conclude?
- [ ] The video is your new model, because watch time is what matters
- [x] Viewers watched without valuing it; shorten the route to the answer next time
- [ ] The comments come from a vocal minority and can be ignored
- [ ] You should ask viewers to like the video more often

**Why:** High watch time with disappointed comments and weak likes is the gap between watch time and valued watch time. The scorecard, not the minutes, reflects satisfaction.

### Q2. You are editing a script and one section adds two minutes but would not be missed by anyone who clicked on the title. What do you do?
- [ ] Keep it to lift average view duration
- [ ] Move it to the beginning so viewers see it first
- [x] Cut it
- [ ] Keep it but speed up the footage

**Why:** The no-padding rule's cut test says length the promise does not need should go. Padding trades trust for a temporary rise in one metric.

### Q3. A video scores well on likes, comments and returning viewers but end-screen clicks are below your median. Which action matches?
- [ ] Make the video longer
- [ ] Change the thumbnail
- [ ] Add a subscribe request to the first ten seconds
- [x] Rewrite the ending to give one specific reason to watch one particular next video

**Why:** Each weak signal has a matched action. Low next-video clicks is a hand-off problem at the end of the video, not a packaging or length problem.
