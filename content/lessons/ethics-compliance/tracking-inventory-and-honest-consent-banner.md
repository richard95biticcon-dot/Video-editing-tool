---
id: "ethics-compliance/tracking-inventory-and-honest-consent-banner"
title: "Know Every Tag on Your Site: The Tracking Inventory and an Honest Consent Banner"
track: "ethics-compliance"
module: 5
order: 5
level: "intermediate"
summary: "Build an inventory of every tag and pixel on your site, apply a five-rule banner standard, and verify with a quarterly test that choices are respected."
objectives:
  - "Build a tracking inventory that records purpose, data sent, vendor, consent category and owner for every tag"
  - "Apply a five-rule standard to a consent banner so accepting and rejecting are equally easy"
  - "Run a quarterly test that checks tags wait for consent and browser opt-out signals are honoured"
builds_on:
  - "Established practice under EU cookie rules (the ePrivacy Directive with GDPR-standard consent): non-essential tracking needs consent first"
  - "Established practice under US state privacy laws such as California's CCPA: people can opt out of the sale or sharing of their data"
tags: ["tracking", "consent-banner", "cookies", "privacy", "global-privacy-control", "site-audit"]
updated: "2026-12"
---

## The Core Idea

Your consent banner makes a promise on your behalf: choose, and we will respect it. Whether that promise is kept depends on code most marketers have never looked at. If a tag fires before the visitor chooses, or keeps firing after they say no, the banner is a false statement on every page of your site. You cannot keep the promise without knowing every tracker you run.

## The Baseline

Two broad models shape practice, and the details vary by country and change often. This is educational, not legal advice.

**The consent model.** Under EU rules, storing information on a visitor's device or reading it back generally requires their consent first, unless it is strictly necessary for a service they asked for. The consent has to meet the GDPR standard covered in *Consent That Counts*. In practice that means analytics and advertising tags wait until the visitor says yes. Several European regulators have also said that refusing should be as easy as accepting.

**The opt-out model.** US state laws such as California's CCPA mostly let tracking run by default but give people a right to opt out of the sale or sharing of their personal information. California also treats a browser-level opt-out signal, such as **Global Privacy Control** (GPC), as a valid request. GPC is a setting that tells each site the visitor does not want their data sold or shared.

## The Upgrade

Most sites have the banner. The gap is between what the banner says and what the site does, and it comes from two things nobody owns: a list of what is installed, and a test of whether it behaves. The inventory, standard and test below are my working method for closing that gap.

### 1. The tracking inventory

One row per tag, pixel, embedded widget or script that contacts another company:

| Column | What goes in it |
| --- | --- |
| Tag | Name, and where it loads from (tag manager, theme, plugin, hard-coded) |
| Purpose | The decision or function it supports, in one line |
| Data sent | Page address, device identifiers, email, purchase value, form contents |
| Vendor | The company receiving it |
| Category | Necessary, functional, analytics or advertising |
| Owner | A named person who can say why it is there |

Fill it from what the site actually does, not from memory. Load your pages with the browser's network panel open and note every outside domain contacted. Any row without an owner or a current purpose is removed.

### 2. The five-rule banner standard

1. **Equal choices.** Accept and reject sit on the same layer, with the same size and visual weight.
2. **Tags wait.** In consent markets, nothing outside the necessary category fires before a choice, and nothing fires after a no.
3. **Plain categories, off by default.** Each category is described in a sentence a visitor would understand, and optional ones start switched off.
4. **Signals count.** A browser opt-out signal is treated as an opt-out of advertising sharing without the visitor having to click anything.
5. **Minds can change.** A link on every page reopens the choices, and a no is remembered instead of being asked again on each visit.

### 3. The quarterly test

Use a fresh private browser window with the network panel open, and compare what you see with the inventory:

```text
Pass 1  Load the home page, touch nothing.
        Expect: necessary tags only.
Pass 2  Click reject, visit three pages including checkout.
        Expect: still necessary tags only.
Pass 3  New window. Click accept.
        Expect: exactly the tags in the inventory, no strangers.
Pass 4  New window with the opt-out signal switched on.
        Expect: no advertising tags sharing data.
```

Record the date, the result of each pass and who ran it. Run it again after any site redesign, new plugin or new agency.

## How to Apply It

1. **Scan the site** on its key pages: home, product or service, form, checkout, confirmation. List every outside domain contacted.
2. **Build the inventory** and chase an owner for every row.
3. **Remove ownerless and purposeless tags** from the tag manager and from the site code.
4. **Categorise what remains** and map each category to the banner's switches.
5. **Check the banner** against the five rules and fix the layout and wording.
6. **Configure tags to wait** for the matching consent, and to respect the opt-out signal.
7. **Run the four-pass test**, fix failures, and book the next one for three months out.

## Worked Example

*Hypothetical business; numbers are illustrative.* Wrenfield Garden Centres runs three garden centres with one online shop. The marketing manager believes it has nine tags. The scan finds fourteen.

| Category | Count | Examples |
| --- | --- | --- |
| Necessary | 3 | Shopping basket session, payment fraud check, the consent tool |
| Functional | 3 | Chat widget, map embed, video embed |
| Analytics | 2 | Site analytics, a session-recording tool |
| Advertising | 6 | Ad platform pixels, an affiliate tag, an old agency pixel |

That adds up to fourteen. The five nobody knew about are a pixel from an agency dismissed two years ago, a social pixel from a finished campaign, a retargeting script for an ad platform it no longer uses, the session-recording tool left over from a free trial, and the affiliate tag. The recorder is the worst of them: it has been capturing activity on the checkout form.

The affiliate programme is still live, so that tag gets an owner. The other four are removed, leaving ten.

The first test is uncomfortable. On Pass 1, eight of the original fourteen fired before any choice, when only the three necessary ones should have. The banner offered a large "Accept all" button and a small "Manage settings" link, with reject two screens deep.

After the fixes, the banner shows "Accept" and "Reject" as matching buttons. Pass 1 and Pass 2 show only the three necessary tags. Pass 3 shows all ten. Pass 4 shows the advertising tags held back. Fewer visitors now appear in the ad platforms' reports, and Wrenfield notes that in its reporting instead of working around it.

## Common Mistakes

- **Trusting the consent tool's dashboard.** It reports what it was configured to do. Tags hard-coded into the theme bypass it. Look at the network panel.
- **Calling analytics "necessary".** Necessary means the site cannot deliver what the visitor asked for without it. Reports for your team do not qualify.
- **Styling reject as a faint text link.** A choice designed to be missed is not a real choice. Match the buttons.
- **Treating the inventory as a one-off.** Every plugin, agency and campaign adds rows. Make the inventory a step in each launch.

## Action Step

Open your home page in a private window with the browser's network panel showing. Before touching the banner, write down every outside domain the page contacts. Next to each, write the person who owns it. Any domain with no owner is your first removal candidate.

## Quiz

### Q1. Your consent tool's dashboard says advertising tags are blocked until consent. In a fresh browser, an ad pixel request appears before you click anything. What is the most likely explanation and response?
- [ ] The network panel is wrong, so trust the dashboard
- [ ] The pixel is necessary, so recategorise it
- [x] The pixel is loaded outside the consent tool's control, so find where it is installed and make it wait or remove it
- [ ] The visitor must have consented on an earlier visit

**Why:** A fresh browser has no stored choice, and the network panel shows what actually happened. Tags hard-coded into a theme or plugin commonly bypass the consent tool.

### Q2. A colleague wants the banner to show a bright "Accept all" button and a grey "More options" link that leads to a reject switch. Which rule does this break?
- [x] Equal choices: reject must be on the same layer with the same visual weight
- [ ] Signals count
- [ ] Minds can change
- [ ] None, because rejecting is still possible

**Why:** Possible is not the same as equally easy. Hiding reject behind an extra step and weaker styling steers the choice, and several European regulators have criticised exactly this pattern.

### Q3. During the inventory you find a heat-map script. Nobody on the team can say who installed it or who reads its reports. What should happen?
- [ ] Keep it in the analytics category in case someone needs it
- [ ] Move it to the necessary category so it is not blocked
- [ ] Leave it until the next quarterly test
- [x] Remove it, since a tag with no owner and no current purpose is sending visitor data for nothing

**Why:** The inventory rule is that every tag needs an owner and a purpose. An unowned script collects data with no benefit to anyone and adds risk, so it goes.
