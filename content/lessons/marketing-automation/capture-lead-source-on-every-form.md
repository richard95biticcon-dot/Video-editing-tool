---
id: "marketing-automation/capture-lead-source-on-every-form"
title: "Capture Source and Context on Every Form So No Lead Arrives Blind"
track: "marketing-automation"
module: 2
order: 4
level: "beginner"
summary: "Set up your forms and CRM fields so every new record shows where the lead came from, what they asked for and what they told you."
objectives:
  - "Design first-source and latest-source fields so the original source is never overwritten"
  - "Add a self-reported source question that captures what link tracking cannot see"
  - "Write a short naming convention that keeps source values consistent across campaigns"
builds_on:
  - "Established practice: UTM campaign parameters, a convention inherited from Urchin, passed into hidden form fields"
tags: ["crm", "lead-source", "utm-parameters", "forms", "self-reported-attribution"]
updated: "2026-12"
---

## The Core Idea

A lead that shows up as a name and an email forces whoever follows up to start from zero. The same lead with three more facts attached (how they found you, what they asked for, what they said) can be routed, answered and later counted. Those facts are only available at the moment the form is submitted, so the form and the CRM fields behind it have to be designed to keep them.

## The Baseline

**UTM parameters** are short labels added to the end of a link, such as `utm_source`, `utm_medium` and `utm_campaign`. The name comes from Urchin, the web analytics product Google bought and built into Google Analytics. When someone clicks a tagged link, the labels travel in the page address, and analytics tools read them to report which campaign sent the visit.

The standard next step is to pass those labels into the CRM. You add **hidden fields** to your forms (fields the visitor never sees), and a small script copies the UTM values into them. On submission the values are saved on the new record. It remains the right foundation.

## The Upgrade

Tagging guides usually stop at "add hidden fields". Three problems appear only on the CRM side.

### Problem 1: The second visit erases the first

Someone finds you through a podcast interview, then returns two weeks later by clicking a retargeting ad (an ad shown to people who have already visited your site) and fills in another form. With a single source field, the record now says "paid social" and the podcast vanishes. Keep two sets of fields:

| Field set | Rule | Answers |
| --- | --- | --- |
| **First source** (source, medium, campaign) | Written once, only when empty, then locked | What first brought this person in? |
| **Latest source** (source, medium, campaign) | Overwritten on every submission | What prompted them to act this time? |

"Locked" means your form or automation is set to update the field only when it is blank, and regular users cannot edit it.

### Problem 2: Tracking cannot see most of how people hear about you

A friend's recommendation, a podcast, a screenshot in a group chat, a link opened in an app that strips the labels: none of these carry a UTM. Privacy features and consent choices remove more. So ask. Add one optional free-text question to your main forms:

```
How did you hear about us?
```

Use free text, not a dropdown. Dropdowns invite people to pick whatever is listed first, and they hide answers you did not think of. Store the raw answer in a **Self-reported source** field, and once a month sort the answers into a small picklist field, meaning one with a fixed list of options (for example: referral, podcast, search, social, event, other).

Self-reported answers and tracked sources will often disagree. Keep both.

### Problem 3: Inconsistent values make the fields useless

`Facebook`, `facebook` and `fb` are three sources to a filter. Adopt a convention and write it down:

```
All lowercase, hyphens instead of spaces, no personal data.
source   = the specific place:   google, linkedin, newsletter, partner-acme
medium   = one of a fixed list:  cpc, paid-social, email, organic-social, referral, qr
campaign = yyyy-mm_offer_audience:  2026-11_free-audit_dentists
No UTMs present: write "none-captured". Never leave it blank.
```

Here `cpc` (cost per click) is the usual label for paid search ads.

### The context fields

Alongside source, every submission should store **Conversion point** (which form or page, set as a fixed hidden value per form), **Request type** (a short picklist: quote, demo, question, download) and **Message** (their own words). These three tell the person replying what to say.

## How to Apply It

1. **Create the CRM fields:** first source, medium and campaign; latest source, medium and campaign; self-reported source (text); self-reported category (picklist); conversion point; request type.
2. **Add matching hidden fields to every form** and a visible optional "How did you hear about us?" question.
3. **Keep the labels alive between pages.** Visitors rarely submit on the page they land on, so the script must store the UTM values for the visit and fill the hidden fields later. Many form tools offer this as a setting. Storing data in a browser can require consent depending on the country, so check what applies to you.
4. **Set the write rules:** first-source fields update only if empty; latest-source fields always update.
5. **Publish the naming convention** and keep a shared sheet of approved source and medium values. Build every campaign link from it.
6. **Test with three submissions:** a fully tagged link, an untagged visit, and a repeat submission by the same email with different tags. Check each field on the resulting record.

## Worked Example

*Hypothetical business; details are illustrative.* Kestrel Physio runs three physiotherapy clinics. Booking requests arrive as name, phone and "please call me". The front desk cannot tell a runner with a knee injury from an employer asking about staff assessments, and the owner cannot say which of her marketing efforts produce bookings.

She adds the fields and rebuilds the forms. A request from a new patient now reads:

```
First source:        google / cpc / 2026-10_knee-pain_runners
Latest source:       newsletter / email / 2026-12_winter-training-tips
Self-reported:       "my running club coach told me to see you"
Conversion point:    booking-form-northside
Request type:        new patient assessment
Message:             "Left knee, hurts after 5k, race in eight weeks"
```

The front desk calls back with the right clinician and urgency in mind. Each field tells a different part of the story: a search ad made the first introduction, a newsletter prompted the booking, and a coach's recommendation is what the patient remembers. With a single overwritable field, only the newsletter would have survived.

In her first monthly sort of self-reported answers, running clubs and coaches come up repeatedly, a channel no tracked link had ever shown. What to conclude from that pattern belongs to the analytics track; the point here is that the data now exists to be read.

## Common Mistakes

- **One source field that gets overwritten.** Split it into first and latest, and lock the first.
- **Making the self-reported question a required dropdown.** Keep it optional and free text; categorize afterwards.
- **Leaving source blank when no labels arrive.** Write an explicit "none-captured" so you can count the gap.
- **Putting names or emails in UTM values.** Links get shared and logged. Never place personal data in them.
- **Tagging links between pages of your own site.** That overwrites the real source with your own. Tag only links that bring people in from outside.

## Action Step

Submit your own main form from a link ending in `?utm_source=test&utm_medium=email&utm_campaign=2026-12_check`. Open the record it creates and list which of these arrived: source, medium, campaign, conversion point, request type, message. Each missing item is a field or hidden input to add this week.

## Quiz

### Q1. A contact first arrived from a partner's webinar in March and submits a second form in June after clicking a search ad. What should the record show afterwards?
- [ ] Both first and latest source updated to the search ad
- [x] First source still the partner webinar; latest source the search ad
- [ ] First source the search ad; latest source the partner webinar
- [ ] Both fields cleared, because the sources conflict

**Why:** First source is written once and locked so the original introduction survives; latest source is overwritten to show what prompted the newest action.

### Q2. A record's tracked source says "google / cpc", but the self-reported answer says "a colleague recommended you". What should you do with the two values?
- [ ] Delete the self-reported answer, since tracked data is objective
- [ ] Overwrite the tracked source with "referral"
- [ ] Ask the contact to confirm which one is correct
- [x] Keep both, since each records a real part of the story

**Why:** The colleague created the interest and the ad was the final click. The fields are designed to hold both because tracking alone misses word of mouth.

### Q3. Forty percent of new records have an empty first-source field. Which fix addresses the most likely causes?
- [x] Store the labels for the whole visit so they reach the form, and write "none-captured" when none exist
- [ ] Make first source a required field that sales reps fill in by hand
- [ ] Remove the first-source fields and rely on latest source
- [ ] Add UTM labels to the internal links on your own site

**Why:** Blanks usually come from labels lost between the landing page and the form, or visits that never had any. Persisting them fixes the first and an explicit default makes the second countable.
