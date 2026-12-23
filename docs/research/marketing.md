# 04 - Marketing brain: research notes

Read on 2026-12-22. **How these were read:** loading pages directly was blocked by the session's network policy
(ads.tiktok.com, support.google.com, services.google.com, developers.facebook.com all failed to resolve). Everything below
came through the search tool, mostly restricted to the platform's own domain, which returns quoted text from the page.
"Official" means the quote came from the platform's or regulator's own domain. It does not mean the live page was opened.
Before launch, open each official link once and check the number.

---

## 1. Placement specs

### Meta (ads)

| Fact | Status | Source |
|---|---|---|
| Reels 9:16: keep ~14% top, ~35% bottom, ~6% each side free of text, logos, key elements. Recommended 1440 x 2560 | Official (Reels image ad guide) | https://www.facebook.com/business/ads-guide/update/image/instagram-reels |
| Reels: "Keep the bottom 35% of your 9:16 creative free of text, logos, and other key elements" | Official | https://developers.facebook.com/documentation/ads-commerce/marketing-api/creative/reels-ads |
| Stories video: ~14% (250 px) top and ~20% (340 px) bottom free. 1 second to 60 minutes. Under 35 s plays in full, longer may be split into cards | Official | https://en-gb.facebook.com/business/ads-guide/update/video/instagram-story |
| Facebook Feed video: 4:5, 1440 x 1800, 1 s to 241 min, 4 GB | Official | https://www.facebook.com/business/ads-guide/update/video |
| **Instagram Feed video: recommended ratio is now 9:16 at 1080 x 1920**, 1 s to 60 min, 4 GB | Official | https://www.facebook.com/business/ads-guide/update/video/instagram-feed |
| Carousel video cards: up to 240 min | Official | https://www.facebook.com/business/ads-guide/update/carousel |
| 4 GB max for all videos; max length varies by placement from 15 s to 240 min | Official | https://en-gb.facebook.com/business/help/1596868350601716 |
| Reels ads up to 15 minutes, 4 GB | Reported (Sprout Social, QuickFrame) | https://sproutsocial.com/insights/instagram-ad-sizes/ , https://quickframe.com/blog/instagram-video-ad-specs |
| An organic Reel can only be boosted / reused as an ad if under 90 s | Official | https://www.facebook.com/help/instagram/570215404599013 |
| March 2026: one shared 9:16 safe zone across FB/IG Stories and Reels, built on the Reels margins | Reported only, no Meta announcement found | https://billo.app/blog/meta-ads-safe-zones |
| Reels: lower-right action buttons also cover part of the bottom 40% of the frame | Reported, no Meta page found | https://adkit.so/tools/safe-zones/instagram |
| Reels ads that were 9:16 video, with audio, key elements in the safe zone: 34.5% lower cost per result than image ads on Reels | Official, vendor's own split tests | https://www.facebook.com/business/ads/facebook-instagram-reels-ads |

No published margin exists for 4:5 or 1:1 Feed. The 54 px (5%) buffer in platforms.ts is ours.

### Instagram (organic Reels)

- Record up to 20 minutes, and "Reels over 3 minutes won't be recommended to new audiences." Official: https://help.instagram.com/225190788256708
- Upload ratio 1.91:1 to 9:16, at least 30 FPS and 720 px. Official: https://help.instagram.com/1038071743007909
- Meta publishes **no** safe zone for organic posts. Tools apply the ad margins and widen the right side to 120 px for the button column. Reported: https://www.socialync.io/tools/safe-zones/instagram-reels
- Reels with visible watermarks, borders or logos are shown less; low-effort edits do not make a repost original. Official: https://creators.instagram.com/original-content-guidelines , https://creators.instagram.com/faq

### TikTok

- Auction In-Feed: 9:16 at 540 x 960 or larger, .mp4/.mov/.mpeg/.3gp/.avi, up to 10 minutes, 500 MB, 516 kbps or more. Official: https://ads.tiktok.com/help/article/tiktok-auction-in-feed-ads
  - Conflict: another version of the same article says 5-60 s, 21-34 s recommended. Reservation page says 5-60 s, 9-15 s recommended.
- Spark Ads: no restriction on length; caption comes from the organic post, up to 4 lines. Same page.
- Safe zone: TikTok states no numbers. It depends on caption length and add-ons and ships as downloadable zip files. Same page.
  - Measured from the official "In-Feed Standard LTR" template by several tools that agree: **240 top, 660 bottom, 120 left and right at 1080 x 1920**, plus a 180 px button column inside the right margin from y = 840 (so the right 300 px is unsafe from there down).
  - With an anchor and a 4-line caption: 252 top, ~1014 bottom.
  - Reported: https://www.manypixels.co/blog/social-media-design/tiktok-ad-specs , https://adkit.so/tools/safe-zones/tiktok , https://www.socialync.io/tools/safe-zones/tiktok

### Posts that are not ads

**No platform publishes numbers for these.** What follows comes from tools and guides that measure screenshots, read as search excerpts on 23 December 2026: the pages themselves could not be opened from here. They disagree with each other, and the real margin moves with the length of the post's text, the phone and the version of the app. All in pixels at 1080 x 1920.

| Where | Top | Bottom | Right | Reported by |
| - | - | - | - | - |
| TikTok | 108 to 240 | 220 to 660 (two checkers say 320 and 480) | 120 to 140 | https://www.socialync.io/tools/safe-zones/tiktok , https://adaptlypost.com/blog/social-media-safe-zones-2027-complete-guide , https://www.poster.ly/tools/tiktok-safe-zone-checker , https://www.revid.ai/tiktok-safe-zone |
| Instagram Reels | often the ad's 14% (270) | often the ad's 35% (672) | 65 to 120 | https://www.revid.ai/instagram-reels-safe-zone , https://www.hopperhq.com/blog/instagram-reel-size/ , https://zeely.ai/blog/master-instagram-safe-zones/ |
| YouTube Shorts | 120 to 288 | 300 to 672 (one guide says 450) | 192 | https://www.overseeros.com/blog/youtube-shorts-safe-zone-guide , https://reap.video/blog/short-form-video-safe-zones , https://postplanify.com/tools/youtube-shorts-safe-zone-checker , https://www.revid.ai/youtube-shorts-safe-zone |

What `posts` in `platforms.ts` uses is **ours**, in the middle of these: 220 top, 384 bottom, 120 right (160 on Shorts). It holds for a post with a short text. An ad always gets the larger margins above, because its text and its button take more room. Measure it once on a real phone before a client's channel depends on it.

### YouTube

- Google publishes a 1080 x 1920 safe-area diagram as an image. No text values. Official page: https://support.google.com/google-ads/answer/13547298
  - Transcribed by several tools as **288 top, 672 bottom, 48 left, 192 right**. Reported: https://strikesocial.com/blog/maximize-ad-visibility-and-cut-through-the-noise-with-safe-zone-guides/ , https://adwave.com/tools/safe-zones , https://www.revid.ai/youtube-shorts-safe-zone
- Shorts can be up to 3 minutes. Official: https://support.google.com/youtube/answer/15424877
- Chapters: a list of times in the description that begins at 00:00, at least three of them in rising order, each chapter 10 seconds or longer. Times written by hand replace the automatic ones. A channel with a strike gets none. Official, read as a search excerpt on 23 December 2026: https://support.google.com/youtube/answer/9884579
- Shorts ads: Google "strongly recommends" under 60 s, and 10-30 s for action. Official: https://support.google.com/google-ads/answer/16041697
  - Conflict between Google's own pages: the FAQ says ads play to the 180 s mark then loop (https://support.google.com/google-ads/answer/16041383), the asset page says only the first 60 s play in the Shorts feed.
- Skippable in-stream: skip after 5 s, no hard maximum (under 3 min recommended), 15 s recommended length at 1920 x 1080. Bumper: 6 s or less. 256 GB. Official: https://support.google.com/google-ads/answer/2375464 , https://support.google.com/google-ads/answer/17091270 , https://support.google.com/google-ads/answer/11462260
- In-stream 16:9 overlay: ~12% top, ~22% bottom, skip button bottom right. Reported (one source): https://cropink.com/tool/youtube-ads-safe-zone-checker

### Snapchat

- 1080 x 1920, 3-180 s, video 1 GB or less, .mp4/.mov H.264. Official: https://businesshelp.snapchat.com/s/article/top-snap-specs
- Buffers: 150 px top and 330 px bottom (app install); 382 px bottom when offer details/disclaimer are on. Official: https://businesshelp.snapchat.com/s/article/specs-app-install , https://businesshelp.snapchat.com/s/article/offer-details-disclaimers
- 3-5 s often drives action; hero message in the opening frame; 64% of Snap Ads viewed with sound on. Official but old pages: https://businesshelp.snapchat.com/s/article/snap-ads-practices

### Pinterest

- Video ads: 4 s to 15 min, 6-15 s recommended, 2 GB, .mp4/.mov/.m4v; 1:1, 2:3, 4:5 or 9:16. Official: https://help.pinterest.com/en/business/article/pinterest-product-specs
- Safe zone 270 top, 65 left, 195 right, 790 bottom on 9:16. Official: https://help.pinterest.com/en/article/review-pin-specs . **Caveat:** the page does not say outright that it covers video ads.
- Some people watch with sound off, do not rely on audio. Official: https://business.pinterest.com/en-gb/blog/video-ads-pinterest-high-intent-shoppers/

### LinkedIn

- 4:5 recommended for vertical (9:16 gets side borders), 1:1, 16:9, 9:16. 3 s to 30 min, 75 KB to 500 MB. Official: https://business.linkedin.com/advertise/ads/sponsored-content/video-ads/specs (an older help page still says 200 MB)
- 15-30 s qualifies for all placements. Official: https://www.linkedin.com/help/lms/answer/a1459174
- About 79% watch with sound off. LinkedIn's own guidance: https://business.linkedin.com/advertise/ads/sponsored-content/video-ads/tips
- No published safe zone. 80 px comes from https://adkit.so/tools/safe-zones/linkedin

---

## 2. Ad policy

### Personal attributes (Meta) - official
https://transparency.meta.com/policies/ad-standards/objectionable-content/privacy-violations-personal-attributes/
Ads may not assert or imply race, ethnicity, religion, beliefs, age, sexual orientation, gender identity, disability, physical or mental health, vulnerable financial status, voting status, union membership, criminal record or name.
Not allowed: "Are you Christian?", "Are you 18 years old?", "Do you have diabetes?", "Are you a convicted felon?", "Meet other seniors". **Allowed:** "you/your" without the attribute; "Meet seniors".

### Health, body, before/after
- Meta: weight, diet, cosmetic ads must target 18+; no negative self-perception; no timeframe promises without qualifiers; before/after of cosmetic procedures is restricted, idealised results not allowed. https://transparency.meta.com/policies/ad-standards/restricted-goods-services/health-wellness/ , https://www.facebook.com/business/help/2489235377779939
- Meta: no claims to cure, heal or eliminate diabetes, cancer, Alzheimer's, HIV and similar. https://transparency.meta.com/policies/community-standards/fraud-and-scams/
- TikTok: no exaggerated results ("Get slim legs right away"), no cures for incurable diseases, no wrinkles vanishing in a before/after, no absolute terms ("Number 1 song on TikTok"), and for financial products "Get money in 10 seconds" is listed as an exaggerated promise. https://ads.tiktok.com/help/article/tiktok-ads-policy-misleading-and-false-content
- TikTok: a "Performance Promise + Time Limit" claim may be restricted. https://ads.tiktok.com/help/article/tiktok-advertising-policies-ad-creatives-landing-page
- TikTok: no claim that a product alone causes weight loss without diet or exercise; updated May 2026 with tighter body-image wording. https://ads.tiktok.com/help/article/tiktok-ads-policy-weight-management , https://ads.tiktok.com/help/article/update-to-weight-management-and-body-image-policy-may-2026
- Pinterest: **all weight-loss language and imagery is banned** (only approved US/Canada GLP-1 healthcare advertisers excepted); before/after weight imagery banned. https://policy.pinterest.com/en/advertising-guidelines
- FTC: health claims generally need randomised controlled human trials; "clinically tested" implies proven. https://www.ftc.gov/business-guidance/resources/health-products-compliance-guidance
- FDA does not approve cosmetics or supplements. https://www.fda.gov/consumers/consumer-updates/it-really-fda-approved

### AI disclosure - changed a lot in 2026
- **New York**: ads with a "synthetic performer" must disclose it conspicuously, in force since 9 June 2026. $1,000 first violation, $5,000 after. Audio-only ads and pure translation are exempt. https://www.nysenate.gov/legislation/laws/GBS/396-B , https://www.governor.ny.gov/news/governor-hochul-signs-legislation-protect-consumers-and-boost-ai-transparency-film-industry . Penalty amounts seen in the bill summary, not the codified excerpt. A pending bill (A11683) would require the label for the whole time the performer is on screen.
- **EU AI Act Article 50**: deepfake disclosure applies since 2 August 2026, no intent to deceive needed. https://www.goodwinlaw.com/en/insights/publications/2026/08/alerts-technology-dpc-eu-ai-act-transparency-obligations-now-in-force , https://www.eversheds-sutherland.com/en/italy/insights/when-must-advertisers-disclose-the-use-of-ai (law firms, not the Official Journal)
- **TikTok**: "This ad contains AI-generated content" toggle is mandatory for fully AI or significantly AI-edited media; undisclosed ads are rejected or restricted. Background removal, colour, denoise are exempt. The toggle does not cover Spark Ads, which use the organic label. https://ads.tiktok.com/help/article/about-ad-disclaimers-in-tiktok-ads-manager
- **Meta**: since 1 June 2026 it detects third-party AI tools from industry-standard signals and adds "AI info" itself. Self-disclosure is still required for political/social-issue ads. https://transparency.meta.com/enforcement/taking-action/transparency-for-ai-generated-media/
- **Google Ads**: since July 2026 there is an AI label setting, and labels inside the creative are allowed. Names EU, India and New York rules. https://support.google.com/adspolicy/answer/17257106
- **YouTube organic**: disclose realistic altered or generated content. https://support.google.com/youtube/answer/14328491

### Testimonials - the biggest risk for an AI ad tool
- FTC rule 16 CFR 465 (in force 21 Oct 2024): no reviews or testimonials by someone who does not exist, or who did not have the experience; civil penalties for knowing violations. FTC says an AI avatar is not a "consumer review" but **can be a prohibited fake testimonial**. https://www.ftc.gov/business-guidance/resources/consumer-reviews-testimonials-rule-questions-answers
- Expert endorsers must have the expertise and have used it. https://www.ecfr.gov/current/title-16/chapter-I/subchapter-B/part-255

### Offers, brands, functions
- Ad price and discount must match the landing page (TikTok). https://ads.tiktok.com/help/article/tiktok-ads-policy-misleading-and-false-content
- False urgency is on the EU UCPD blacklist; UK CMA targets timers that reset; FTC lists it as a dark pattern. https://twobirds.com/en/insights/2023/uk/taking-the-pressure-off , https://acm.nl/en/node/23838
- Free trials: total cost, when billing starts, how to cancel, before consent (FTC Act s.5; the 2024 click-to-cancel rule was vacated in July 2025). https://www.federalregister.gov/documents/2026/03/13/2026-04952/rule-concerning-the-use-of-prenotification-negative-option-plans
- TikTok bars its logo and "TikTok Bestseller", and "Swipe up to learn more" when swiping does nothing. https://ads.tiktok.com/help/article/tiktok-ads-policy-intellectual-property-infringement , https://ads.tiktok.com/help/article/tiktok-ads-policy-ad-format-and-functionality
- Meta: no implied endorsement by a Meta brand. https://transparency.meta.com/policies/ad-standards/intellectual-property-infringement/brand-endorsement
- Comparisons need evidence, no "subjective negative judgements" about a named brand (TikTok). "Dupe"/"replica" is high risk. https://ads.tiktok.com/resources/help/article/tiktok-ads-policy-intellectual-property-infringement
- Google bars clickbait ("Click here to find out") and improbable results as the likely outcome. https://support.google.com/adspolicy/answer/15936667
- Meta demotes engagement bait: asking for a comment with a letter or number, "like, follow, share". https://transparency.meta.com/features/approach-to-ranking/content-distribution-guidelines/engagement-bait/
- "Eco-friendly" unqualified is nearly impossible to substantiate (FTC Green Guides). https://www.ftc.gov/business-guidance/resources/environmental-claims-summary-green-guides
- Restricted goods: Meta CBD needs LegitScript + written permission, THC prohibited, prescription drugs need authorisation; payday loans of 90 days or less prohibited. TikTok prohibits tobacco/vape, weapons, gambling. https://transparency.meta.com/policies/ad-standards/restricted-goods-services/drugs-pharmaceuticals/ , https://transparency.meta.com/policies/ad-standards/deceptive-content/prohibited-financial-products-and-services/ , https://ads.tiktok.com/help/article/tiktok-ads-policy-dangerous-products-or-services
- TikTok alcohol: ads prohibited in Europe and the Middle East, including alcohol-free drinks in Europe; in the US they may not target people under the legal drinking age. Several restricted-goods pages changed in late 2026, so re-check: https://ads.tiktok.com/resources/help/article/tiktok-ad-policy-change-log-2026

---

## 3. Benchmarks

| Metric | Figure | Source and quality |
|---|---|---|
| Hook rate, Meta (3 s plays / impressions) | 25.44% average, no industry above 29% | Billo, 88,329 sales video ads over 1,000 impressions, Jan-Jun 2026. Best dataset found. https://billo.app/creative-insider/data-insights/hook-rate-benchmarks-h1-2026/ |
| Strong Meta creative | 30-40% hook, 25%+ hold, 1.5%+ CTR (ecommerce) | Motion blog, target not a median. https://motionapp.com/blog/key-creative-performance-metrics |
| Hold rate, Meta (ThruPlays / 3 s plays) | under 15% weak, ~25% good, 35%+ elite | Practitioner table. No dataset found; definitions differ. https://taylorsicard.com/blog/meta-ads-creative-benchmarks-2026 |
| Hook rate, TikTok (2 s views / impressions) | **Sources conflict:** 30-35% strong, 40%+ elite (Tikadtools, citing a Tuff Growth average of 30.7%) vs 50-60% good, 65%+ excellent (Growth-onomics, one vendor's rule of thumb) | https://tikadtools.com/blog/tiktok-ads-hooks/ , https://growth-onomics.com/ultimate-tiktok-ads-metrics-guide/ |
| 6 s view rate, TikTok (6 s views / impressions) | 15%+ target | https://www.stackmatix.com/blog/tiktok-ads-for-app-installs |
| Shorts viewed vs swiped away | 70-79% working, 80%+ strong | Creator-reported, not YouTube. https://1of10.com/blog/youtube-shorts-analytics/ |
| Winners | ~5% of creatives reach 10x the account's median spend; ~4% in small accounts, ~9% in the largest | Motion, 578,750 creatives, 6,015 accounts, $1.29B, Sep 2025 - Jan 2026. https://motionapp.com/library/research/creative-benchmarks-2026/winners-are-rare |
| Face to camera | +14% 2 s view-through, +5% 6 s | TikTok/VidMob, 1,678 ads, 2023, via a secondary summary. https://clouted.com/blog/tiktok-hook-performance-statistics |
| Several scenes vs one person in one continuous shot | +38% conversion | TikTok's own analysis, older. https://ads.tiktok.com/business/en-US/blog/creative-that-drives-conversions |
| Key message or product in the first 3 s | 63% of the highest-CTR auction ads | TikTok, older. https://ads.tiktok.com/business/library/Auction_Ads_Creative_Tips.pdf |
| On-screen text pace | 5-10 words a second | TikTok best practices. https://ads.tiktok.com/resources/help/article/creative-best-practices |
| Shot length | 1.2 s average in cinematic ads (17.9 s, 15.2 shots) | Academic corpus, 2026; says nothing about sales. https://arxiv.org/pdf/2608.24329 |

### Hook tactics by hit rate (Motion 2026, Meta)
Newness 11.37%, sale announcement 11.35%, price anchor 10.89%, urgency 9.73%, offer only 9.29%, FOMO 9.20%, confession 8.74%, exclusivity 8.44%, curiosity 7.77%, bold claim 7.19%, shocking statement 7.12%, warning 7.07%, contrarian 7.01%, direct address 6.65%, authority 6.40%.
https://motionapp.com/library/research/creative-benchmarks-2026/top-hook-tactics
**Read with care:** the window covers Black Friday, so promotional hooks are flattered. Hit rate means spend, not ROAS.
Formats: unboxing 9.8% (only 2% of creative), offer-first banner 8.6%, founder 8.6%, demo 8.1%, testimonial 6.5%; text-only is the best asset type at 11.6%. https://motionapp.com/library/research/creative-benchmarks-2026/top-visual-formats

Billo's creator ads (Jul-Dec 2025): authentic moment, audience call-out and humour made up over half of top performers; list, comparison, FOMO and "secret" hooks were almost absent. https://billo.app/creative-insider/inspiration-ideas/hook-examples/
The two disagree on promos and lists. Different populations: all Meta ads vs creator video.

### Worn-out phrases (used for the banned list)
"this changed my life", "I was skeptical but", "you need to try this", "obsessed", "game changer", "can't live without". https://pixis.ai/blog/ugc-in-2026-whats-working-whats-stale-and-how-to-refresh-your-hook-library/

---

## 4. Words per second (checked)

- Voiceover trade: 75 words in 30 s at a normal pace, 85 fast, 65 slow = **2.2 to 2.8 words a second**. https://www.voices.com/blog/ , Spotify asks for 55-70 words in 30 s: https://ads.spotify.com/en-US/creating-audio-ads
- Real conversation is faster than the usual "150 wpm": **196 wpm (3.3 a second)** on average, 111 to 291 between conversations. Yuan, Liberman and Cieri 2006, UPenn. https://www.ldc.upenn.edu/sites/default/files/interspeech2006-towards-integrated-understanding.pdf
- No study found that measures TikTok or creator speech in words per minute.
- Used in the tool: 2.5 a second for narration, 3 for a creator talking to camera, 3.3 as the ceiling.

## 5. Clip length

- TikTok, 8.0M brand videos Jan-Jun 2026: engagement peaks at 15-30 s (6.00%), median views peak at 120-180 s. https://www.socialinsider.io/blog/how-long-are-tiktok-videos/
- Reels, 9.77M, Jan-Jun 2026: median views peak at 45-60 s (10,374), fall to 4,428 past 180 s. https://www.socialinsider.io/blog/instagram-reels-length/
- Reels, 2.7M, Jan-Aug 2026: 90 s to 3 min reached slightly more (single digits); 180 s+ reached 49.3% fewer. https://buffer.com/resources/instagram-reels-length/
- TikTok viral tier: median 41 s vs 50 s overall; 80.2% use captions. Story-setup openers were among the weakest, outcome-first the strongest. Vendor data. https://www.opus.pro/blog/anatomy-of-a-viral-tiktok-2026
- Shorts: completion drops sharply past 45 s (Metricool, 799,718 videos). https://metricool.com/youtube-shorts-algorithm/
- Repurposed long-form: 20-45 s sweet spot (vidIQ). https://vidiq.com/blog/post/Clip-youtube-videos-long-to-short/

## 6. Sound

- -14 LUFS integrated, -1 dBTP is the common target for social; no platform page confirms it, and OpusClip says TikTok/Instagram mixes run louder (-12 to -10). https://www.forasoft.com/learn/audio-for-video/articles-audio/lufs-targets-per-platform-2026
- "80% of Reels are watched with sound" is widely repeated; no Meta page found for it. Not used as a fact.
- No source found for how far to duck music under a voice. The 18-20 dB in the playbook is mixing practice, not a cited figure.

## 7. Not verified

- Live pages: none could be opened (see top).
- TikTok and Google safe-zone pixels: from third parties who measured or transcribed the official files.
- Meta's shared 9:16 safe zone (March 2026): no Meta page found.
- Hold-rate benchmark: no dataset with a published method.
- "Made in USA" rule: known from the FTC's 16 CFR 323, but the search returned nothing to quote.
