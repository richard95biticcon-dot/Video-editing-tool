---
id: "marketing-ai/on-brand-ai-images-lock-distinctive-assets"
title: "On-Brand AI Images: Lock Your Distinctive Assets and Generate Only the Rest"
track: "marketing-ai"
module: 5
order: 3
level: "intermediate"
summary: "Write a visual prompt sheet that keeps brand assets out of the generator, steers the rest with references, and rejects images that fail a five-point check."
objectives:
  - "Separate your visual identity into a locked layer applied in design tools and a variable layer you generate"
  - "Write a reusable visual prompt sheet with reference images and exclusions"
  - "Reject generated images using a checklist that covers generic look, distortion, misleading depiction and usage rights"
builds_on:
  - "Jenni Romaniuk — Building Distinctive Brand Assets: recognition through consistent non-name cues built by repetition"
tags: ["ai-images", "distinctive-assets", "brand-consistency", "visual-prompting", "creative-production"]
updated: "2026-12"
---

## The Core Idea

An image generator tends to draw something a little different every time, and recognition depends on showing the same thing every time. Resolve the conflict by splitting your visuals in two: the parts that make you recognizable are never generated, and the parts that can change are generated inside tight guidance.

## The Baseline

Jenni Romaniuk, of the Ehrenberg-Bass Institute, makes the case in *Building Distinctive Brand Assets* that buyers identify a brand through cues other than its name: a colour, a character, a shape, a typeface, a sound, a style of imagery. These cues work as shortcuts. A buyer glancing at a shelf or a feed for a second can tell whose message it is without reading anything.

Two properties make an asset valuable in her framework. **Fame**: how many category buyers link the asset to your brand. **Uniqueness**: whether they link it to you alone and not to competitors. Both are built the same slow way, by using the asset consistently and prominently over years. Changing or loosely redrawing an asset throws away links that took a long time to form.

## The Upgrade

Image models tend to work against that consistency in two ways. They **reinterpret**: ask for your mascot or logo and you often get a near miss, with a different shade, a redrawn shape, lettering that almost spells your name. And they **drift to a house look**: glossy lighting, over-smooth surfaces, a familiar stock-like composition that many viewers read as machine-made and that belongs to no brand in particular. Use raw output and you spend your media budget building recognition for a generic style.

The tool is a one-page **visual prompt sheet** with three parts.

### Part 1: the locked layer (never generated)

Logo, exact palette values, typography, mascot or character, pack shots of the real product, and any signature graphic device such as a frame or stripe. These are added afterwards in a design tool from master files. The model is told to leave space for them, not to draw them.

### Part 2: the variable layer (generated, with guidance)

Scene, subject, composition, props. Guidance comes from three to five reference images of your own approved work plus a fixed style block.

```text
VISUAL PROMPT SHEET v1 (owner: ____, dated: ____)

Style block (paste into every prompt):
  Medium: ____ (e.g. natural-light photograph, flat illustration)
  Light and colour mood: ____
  Composition: ____; leave clear space at ____ for logo and text
  Subjects: ____ (who and what appears, and what never does)
References: attach refs 1-5 from the approved folder
Exclude: any text or lettering, logos, our mascot, our packaging,
  other brands, real people's likenesses
Scene for this image: ____
```

### Part 3: the rejection checklist

An image is rejected if any answer is yes.

| Check | Reject when |
| --- | --- |
| Generic look | With the locked layer hidden, it could belong to any competitor |
| Distortion | Hands, faces, text, product shapes or reflections are wrong at full size |
| Misleading depiction | It shows the product, its size, its results or its use in a way that is not true |
| Locked-layer breach | The model drew anything resembling a logo, mascot, pack or brand lettering |
| Usage rights | Your tool's terms do not cover this commercial use, or the image imitates a named artist, a real person or another brand's property |

The rights check is educational, not legal advice. Terms differ between tools, and the law on generated images differs by country and is still developing, so check the terms for the tool and plan you actually use.

## How to Apply It

1. **List your distinctive assets** and mark each one locked. If you are unsure whether something is an asset, lock it.
2. **Collect master files** for every locked item in one folder that designers use.
3. **Choose three to five reference images** from your own past work that best represent the look you want repeated.
4. **Write the style block and exclusions** in the sheet. Keep it to one page and put a name and date on it.
5. **Generate the variable layer only**, attaching the references and pasting the style block each time.
6. **Run the rejection checklist** at full size. A failed image is rejected. Regenerate it; retouch only when one small flaw can be removed cleanly, then run the checklist again.
7. **Composite the locked layer** in your design tool, then view the final next to three recent brand images to confirm it looks like a sibling.

## Worked Example

*Hypothetical business; details are illustrative.* Kettle and Fern sells loose-leaf tea online. Its recognizable assets are a deep teal, a hand-drawn fern frame around every image, a serif wordmark, and its square kraft tins.

The owner first prompts a model for a cosy tea scene with her tin in it. The results show a round tin, a teal that leans green, and a label reading something close to the brand name. The scene itself is the amber-lit mug on a blanket that every tea seller posts.

She writes the sheet. Locked: wordmark, teal, fern frame, tin photographs. Style block: overhead natural-light photograph, cool morning light, pale wood or stone surface, one hand allowed, clear space bottom right. Exclusions: text, packaging, logos. References: four of her best existing photos.

For an autumn blend she generates only the scene: an overhead of a stone counter with pears, a brass strainer and an empty space bottom right. Of twelve images, seven fail the generic check, two have a distorted strainer, three pass. She photographs the real tin in matching light, places it in the clear space, and adds the fern frame and wordmark from master files.

One appealing image showed tea brewed to a vivid red that this blend does not produce. It failed the misleading-depiction check and was dropped.

## Common Mistakes

- **Asking the model to draw the logo or pack.** It is likely to approximate them. Leave space and composite the real files.
- **Describing the brand in adjectives.** Words like warm and premium steer toward the generic look. Use reference images and concrete style terms.
- **Judging at thumbnail size.** Distortions hide when the image is small. Check at full size before approving.
- **Generating the product itself.** A rendered product that differs from what ships is a false picture of what the buyer receives. Use real product photography.
- **Letting each team member prompt their own way.** One sheet, one owner, one reference folder, or the feed splinters into several styles.

## Action Step

Open a blank page and write two lists: every visual element that makes your brand recognizable (locked) and everything that changes from image to image (variable). Then fill in the style block and the exclusions line of the sheet for one upcoming post.

## Quiz

### Q1. A generated image is attractive, but the model has drawn a small leaf emblem that resembles your logo. What should you do?
- [ ] Keep it, since it reinforces the brand
- [ ] Ask the model to make the emblem closer to the real logo
- [ ] Crop the image so the emblem is partly hidden
- [x] Reject it; the real logo is added from the master file

**Why:** Logos are in the locked layer. A near-miss version weakens the consistent cue that recognition depends on.

### Q2. With your logo and frame hidden, a generated image looks like something any competitor could post. What does that tell you?
- [x] The variable layer is generic and needs stronger references
- [ ] The image is fine, because the locked layer will carry the branding
- [ ] The model you are using is too old
- [ ] You should add more adjectives about the brand personality to the prompt

**Why:** Style of imagery is itself a recognizable cue. If the scene is interchangeable, you are relying on the logo alone and paying to promote a generic look.

### Q3. A skincare brand generates a before-and-after image of clearer skin to illustrate its cream. Which check does it fail first?
- [ ] Generic look
- [x] Misleading depiction
- [ ] Locked-layer breach
- [ ] Distortion

**Why:** A generated result presents an outcome that no real customer had. Depictions of results must be true, so they come from real, documented cases.
