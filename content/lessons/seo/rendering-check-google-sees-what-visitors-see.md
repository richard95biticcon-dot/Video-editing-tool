---
id: "seo/rendering-check-google-sees-what-visitors-see"
title: "Make Sure Google Sees What Your Visitors See: Rendering and Mobile Checks"
track: "seo"
module: 5
order: 2
level: "intermediate"
summary: "Run a four-check test, with no developer needed, that shows whether search engines and AI crawlers can read your key content and follow your links."
objectives:
  - "Compare the HTML Google rendered with the page a visitor sees and find what is missing"
  - "Identify navigation, click-to-load content and mobile gaps that hide pages or text from crawlers"
  - "Brief a developer on which content must be present in the initial HTML and why"
builds_on:
  - "Google Search Central — JavaScript SEO basics: crawl, render, then index"
  - "Google Search Central — mobile-first indexing: the mobile version is the one evaluated"
tags: ["technical-seo", "javascript-seo", "rendering", "mobile-first-indexing", "ai-crawlers"]
updated: "2026-12"
---

## The Core Idea

A page can look complete in your browser and be half empty to a crawler. Your browser runs every script, waits for you to click, and shows the desktop layout; a crawler may do none of that. If the words and links that matter are not in what the crawler receives, they cannot rank, and no amount of copy editing fixes it.

## The Baseline

Google's documentation on JavaScript and search describes three steps. Googlebot **crawls** a URL and receives the initial HTML. The page then goes to a **rendering** step, where a headless version of Chrome runs the JavaScript and produces the final HTML. Google **indexes** what comes out. Rendering makes script-built pages indexable, but with conditions the documentation spells out: Googlebot does not click buttons, type or scroll the way a person does, and it discovers pages through anchor elements that carry a real URL in an href attribute.

The second baseline idea is **mobile-first indexing**: Google crawls and evaluates the smartphone version of a page. Content that exists only on the desktop layout is, for indexing purposes, not on the page.

## The Upgrade

The documentation is written for developers. Here it is as a test a marketer can run alone on any page, and then an update on why the stakes have risen.

### The four checks

| Check | How to run it | Pass when |
| --- | --- | --- |
| **1. Rendered match** | In Search Console's URL Inspection, run the live test and open the rendered HTML and screenshot. Search the HTML for three exact phrases: one from the main heading, one from the middle of the body, one from near the bottom. | All three phrases are found and the screenshot is not blank or stuck on a loader |
| **2. Real links** | In your browser, right-click a navigation item and look for the option to open it in a new tab. Then search the rendered HTML for the destination's URL. | The option exists and the URL appears inside an href |
| **3. No waiting for a person** | List anything that appears only after a click, a typed entry or a scroll: tabs, load-more buttons, accordions, review carousels. Search the rendered HTML for a phrase from each. | The text is already in the HTML. Hidden-but-present is fine; fetched-on-click is not |
| **4. Mobile parity** | Open the page on a phone, or your browser's device mode, and compare with desktop section by section: copy, headings, internal links, structured data. | Nothing of substance is missing on mobile |

A phrase search beats eyeballing, because you are checking the text, not the look.

### The update: assume some readers never run your scripts

Google renders JavaScript. Independent analyses of server logs have observed that several AI crawlers fetch pages without executing it; this may change, and behaviour differs between crawlers. The cautious design rule follows either way: **content you need to be found for belongs in the initial HTML**, the response the server sends before any script runs.

So add a fifth, stricter test for your most important pages. Open the page's source view (the raw response, not the inspector's live view) and search for the same three phrases. If they are missing there but present in the rendered HTML, Google can probably read the page and a script-blind crawler cannot. The brief to a developer is one sentence: serve these templates with server-side rendering or prerendering so the main copy and links arrive in the first response.

## How to Apply It

1. **Pick one URL per template**, not every page: home, a product or service page, a category or hub, an article.
2. **Choose three phrases per URL** before you test, so you are not tempted to search for whatever happens to be there.
3. **Run checks 1 to 4** and record pass or fail in a grid, with the missing phrase or link noted for each fail.
4. **Run the source-view test** on the templates that earn revenue.
5. **Write each fail as a brief**: template, what is missing, where it was checked, and the pass condition. Developers fix what they can verify.
6. **Retest after release**, and again after any redesign, framework change or new consent or personalisation tool.

## Worked Example

*Hypothetical business; details are illustrative.* Clearstub sells payroll software to veterinary clinics. Its marketing site is a single-page application. The marketer tests four templates.

| Template | 1 Rendered | 2 Links | 3 No waiting | 4 Mobile | Source view |
| --- | --- | --- | --- | --- | --- |
| Home | Pass | Fail | Pass | Pass | Fail |
| Pricing | Pass | Fail | Fail | Pass | Fail |
| Industry page | Pass | Fail | Pass | Fail | Fail |
| Blog article | Pass | Pass | Pass | Pass | Pass |

Five of sixteen cells in the four checks fail, plus three of four source views. What the fails mean:

- **Links (three templates).** The "Solutions" menu is built from clickable elements with no href. There is no open-in-new-tab option, and the 14 industry pages it leads to have no crawlable link from the main navigation. Brief: rebuild the menu with anchor elements.
- **Pricing, check 3.** The plan comparison table is fetched only when someone presses "Compare plans". The phrase "locum pay reports" is on screen after a click and nowhere in the rendered HTML. Brief: include the table in the page and collapse it visually.
- **Industry page, check 4.** A customer story of about 600 words was removed from the mobile layout to shorten it. Brief: keep it on mobile behind an expandable section.
- **Source view.** The initial HTML is an empty container plus scripts on every template except the blog, which runs on a separate server-rendered system. Brief: prerender the three marketing templates.

Four briefs, each with a phrase to search for as the acceptance test.

## Common Mistakes

- **Judging by the browser.** Your browser is the most forgiving reader your page will ever have. Test the rendered HTML and the source.
- **Assuming rendered means read.** Google can render JavaScript; that does not cover content that needs a click, or crawlers that skip scripts.
- **Flagging every accordion.** Collapsed content that is already in the HTML is readable. Only content fetched after an interaction is the problem.
- **Testing desktop only.** The mobile version is the one that counts. Shortening mobile pages by deleting sections deletes them from the index.
- **Testing once.** Rendering faults arrive with releases. Tie the retest to your deploy calendar.

## Action Step

Take your highest-value page. Write down three phrases from it, run the live test in URL Inspection, and search the rendered HTML for each. Then search the page source for the same three. Record six results: found or missing. Any "missing" is the first line of a developer brief.

## Quiz

### Q1. A phrase from your service description is found in the rendered HTML in URL Inspection but not in the page's source view. What is the most accurate reading?
- [ ] Google cannot index the description
- [ ] The page is fine everywhere, because rendering solved it
- [x] Google can likely read it, but crawlers that do not run JavaScript will not, so it should move into the initial HTML
- [ ] The description is duplicate content

**Why:** Rendered HTML reflects what Google sees after running scripts. The source view shows what a script-blind crawler gets, which is why critical content belongs in the first response.

### Q2. Your product reviews load when a shopper presses "Show reviews". The reviews do not appear in the rendered HTML. What should the brief ask for?
- [ ] Remove the reviews from the page altogether, since any hidden content is penalised
- [x] Include the reviews in the HTML and collapse them visually
- [ ] Make the button larger so the crawler notices it
- [ ] Add the reviews to the desktop layout only

**Why:** Googlebot does not press buttons, so fetched-on-click content is invisible. Content present in the HTML but collapsed remains readable.

### Q3. Right-clicking a main menu item offers no option to open it in a new tab, and the pages it leads to get little search traffic. What is the likely link between those facts?
- [x] The menu items are not real links with an href, so crawlers lack a path to those pages
- [ ] The pages are blocked in robots.txt
- [ ] The menu has too many items
- [ ] The pages need longer copy

**Why:** A missing new-tab option suggests a script-driven element without an href. Crawlers discover pages through anchor elements with URLs, so these pages are poorly linked.
